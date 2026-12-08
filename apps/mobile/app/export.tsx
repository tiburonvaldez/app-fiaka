import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Spinner } from '@/src/components/ui/Spinner';
import { TransactionsService } from '@/src/services/transactions.service';
import { ExportService, EXPORT_COLUMNS, type ExportColumn, type ExportFormat, type ExportRow } from '@/src/services/export.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { usePlan } from '@/src/hooks/usePlan';
import { FontFamily, Typography } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { BackLabel } from '@/src/components/ui/BackLabel';

// Mismo lenguaje visual que el formulario de movimientos (Editorial Mercury):
// títulos en mayúscula chiquitos, líneas finas, chips de esquina casi recta y
// la opción elegida llena de color. Sin sombras ni brillos.

type TypeFilter = 'todos' | 'ingreso' | 'egreso';
type Action = 'share' | 'save';

function pad(n: number) {
  return String(n).padStart(2, '0');
}
function ymd(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

type Range = { from: string; to: string; file: string; periodo: string };

const DATE_RANGES: { label: string; description: string; getRange: () => Range }[] = [
  {
    label: 'Este mes',
    description: 'Del 1 al último día de este mes',
    getRange: () => {
      const now = new Date();
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return {
        from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`,
        to: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${lastDay}`,
        file: `${MONTHS[now.getMonth()]!.toLowerCase()}-${now.getFullYear()}`,
        periodo: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
      };
    },
  },
  {
    label: '3 meses',
    description: 'Este mes y los dos anteriores',
    getRange: () => {
      const now = new Date();
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return {
        from: ymd(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
        to: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${lastDay}`,
        file: '3-meses',
        periodo: 'Últimos 3 meses',
      };
    },
  },
  {
    label: 'Este año',
    description: 'De enero a hoy',
    getRange: () => {
      const now = new Date();
      return { from: `${now.getFullYear()}-01-01`, to: ymd(now), file: String(now.getFullYear()), periodo: `Año ${now.getFullYear()}` };
    },
  },
  {
    label: 'Todo',
    description: 'Todos tus movimientos desde el primero',
    getRange: () => ({ from: '2020-01-01', to: ymd(new Date()), file: 'historial-completo', periodo: 'Todo el historial' }),
  },
];

const FORMAT_OPTIONS: { value: ExportFormat; label: string; description: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { value: 'pdf', label: 'PDF', description: 'Resumen con totales y tabla, ideal para leer o mandar.', icon: 'document-text-outline' },
  { value: 'xlsx', label: 'Excel', description: 'Planilla con formato para hacer cuentas en Excel o Google Sheets.', icon: 'grid-outline' },
];

const TYPE_OPTIONS: { value: TypeFilter; label: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'ingreso', label: 'Ingresos', icon: 'arrow-up' },
  { value: 'egreso', label: 'Egresos', icon: 'arrow-down' },
];

const DEFAULT_COLUMNS: ExportColumn[] = ['fecha', 'tipo', 'monto', 'categoria', 'descripcion', 'metodo'];
const COLUMNS_KEY = 'fiaka_export_columns';

export default function ExportScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();
  const { user } = useAuthStore();
  const { historyFrom } = usePlan();

  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [selectedRange, setSelectedRange] = useState(0);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');
  const [columns, setColumns] = useState<ExportColumn[]>(DEFAULT_COLUMNS);
  const [busy, setBusy] = useState<Action | null>(null);

  // Se acuerda de las columnas que elegiste la última vez.
  useEffect(() => {
    AsyncStorage.getItem(COLUMNS_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = (JSON.parse(raw) as string[]).filter((k): k is ExportColumn => EXPORT_COLUMNS.some((c) => c.key === k));
        if (saved.length > 0) setColumns(saved);
      })
      .catch(() => {});
  }, []);

  function toggleColumn(key: ExportColumn) {
    haptics.light();
    setColumns((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      AsyncStorage.setItem(COLUMNS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }

  function setAll(all: boolean) {
    haptics.light();
    const next = all ? EXPORT_COLUMNS.map((c) => c.key) : [];
    setColumns(next);
    AsyncStorage.setItem(COLUMNS_KEY, JSON.stringify(next)).catch(() => {});
  }

  async function handleExport(action: Action) {
    if (!user || busy) return;
    if (columns.length === 0) {
      notifyError('Elegí al menos un dato para exportar');
      return;
    }
    setBusy(action);
    try {
      const range = DATE_RANGES[selectedRange]!.getRange();
      // Gratis: solo los últimos 3 meses (lo anterior sigue guardado).
      const desde = historyFrom();
      const from = desde && desde > range.from ? desde : range.from;
      const data = await TransactionsService.getPersonal(user.id, { from, to: range.to });
      const rows = (typeFilter === 'todos' ? data : data.filter((t) => t.tipo === typeFilter)) as unknown as ExportRow[];

      if (rows.length === 0) {
        notifyError('No hay movimientos en el período elegido');
        return;
      }

      const typeLabel = typeFilter === 'todos' ? 'movimientos' : typeFilter === 'ingreso' ? 'ingresos' : 'egresos';
      const filename = `fiaka-${typeLabel}-${range.file.replace(/\s+/g, '-')}.${format}`;
      const meta = {
        periodo: range.periodo,
        titulo: typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1),
        nombre: [user.nombre, user.apellido].filter(Boolean).join(' '),
      };

      if (Platform.OS === 'web') {
        await ExportService.exportWeb(rows, columns, format, filename, meta);
        return;
      }

      const uri = await ExportService.build(rows, columns, format, filename, meta);
      if (action === 'share') {
        await ExportService.share(uri, format);
      } else {
        const result = await ExportService.save(uri, format, filename);
        if (result === 'saved') {
          haptics.success();
          notifySuccess(Platform.OS === 'android' ? `Guardado en Descargas/Fiaka` : 'Listo');
        }
      }
    } catch {
      notifyError('No se pudo exportar. Probá de nuevo.');
    } finally {
      setBusy(null);
    }
  }

  const s = styles(colors);
  const allSelected = columns.length === EXPORT_COLUMNS.length;
  const disabled = busy !== null || columns.length === 0;

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <BackLabel />
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Exportar datos</Text>
        <View style={s.backBtn} />
      </View>
      <View style={[s.hairline, { backgroundColor: colors.border }]} />

      <ScrollView contentContainerStyle={[s.content, { paddingBottom: 120 + insets.bottom }]}>
        <Text style={[s.intro, { color: colors.textSecondary }]}>
          Armá un resumen de tus movimientos para guardarlo o mandárselo a alguien.
        </Text>

        {/* ── Formato ── */}
        <View style={s.section}>
          <Text style={[s.label, { color: colors.textTertiary }]}>FORMATO</Text>
          <View style={s.chips}>
            {FORMAT_OPTIONS.map((f) => {
              const on = format === f.value;
              return (
                <Pressable
                  key={f.value}
                  onPress={() => { haptics.light(); setFormat(f.value); }}
                  style={({ pressed }) => [s.chip, s.chipRow, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.surface }, pressed && { opacity: 0.8 }]}
                >
                  <Ionicons name={f.icon} size={14} color={on ? colors.background : colors.textSecondary} />
                  <Text style={[s.chipLabel, { color: on ? colors.background : colors.textSecondary }]}>{f.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.note, { color: colors.textTertiary }]}>{FORMAT_OPTIONS.find((f) => f.value === format)!.description}</Text>
        </View>
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Período ── */}
        <View style={s.section}>
          <Text style={[s.label, { color: colors.textTertiary }]}>PERÍODO</Text>
          <View style={s.chips}>
            {DATE_RANGES.map((r, i) => {
              const on = selectedRange === i;
              return (
                <Pressable
                  key={r.label}
                  onPress={() => { haptics.light(); setSelectedRange(i); }}
                  style={({ pressed }) => [s.chip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.surface }, pressed && { opacity: 0.8 }]}
                >
                  <Text style={[s.chipLabel, { color: on ? colors.background : colors.textSecondary }]}>{r.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.note, { color: colors.textTertiary }]}>{DATE_RANGES[selectedRange]!.description}</Text>
        </View>
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Tipo ── */}
        <View style={s.section}>
          <Text style={[s.label, { color: colors.textTertiary }]}>MOVIMIENTOS</Text>
          <View style={s.chips}>
            {TYPE_OPTIONS.map((opt) => {
              const on = typeFilter === opt.value;
              const accent = opt.value === 'ingreso' ? colors.income : opt.value === 'egreso' ? colors.expense : colors.primary;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => { haptics.light(); setTypeFilter(opt.value); }}
                  style={({ pressed }) => [s.chip, s.chipRow, { borderColor: on ? accent : colors.border, backgroundColor: on ? accent : colors.surface }, pressed && { opacity: 0.8 }]}
                >
                  {opt.icon ? <Ionicons name={opt.icon} size={13} color={on ? colors.background : colors.textSecondary} /> : null}
                  <Text style={[s.chipLabel, { color: on ? colors.background : colors.textSecondary }]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Columnas (checklist) ── */}
        <View style={s.section}>
          <View style={s.labelRow}>
            <Text style={[s.label, { color: colors.textTertiary }]}>DATOS EN LA TABLA · {columns.length}/{EXPORT_COLUMNS.length}</Text>
            <Pressable onPress={() => setAll(!allSelected)} hitSlop={8}>
              <Text style={[s.link, { color: colors.primary }]}>{allSelected ? 'Ninguno' : 'Todos'}</Text>
            </Pressable>
          </View>

          <View style={[s.checklist, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            {EXPORT_COLUMNS.map((c, i) => {
              const on = columns.includes(c.key);
              return (
                <Pressable
                  key={c.key}
                  onPress={() => toggleColumn(c.key)}
                  style={({ pressed }) => [
                    s.checkRow,
                    i < EXPORT_COLUMNS.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: colors.border },
                    pressed && { backgroundColor: colors.background },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={c.label}
                >
                  <View style={[s.box, { borderColor: on ? colors.primary : colors.textTertiary, backgroundColor: on ? colors.primary : 'transparent' }]}>
                    {on ? <Ionicons name="checkmark" size={14} color={colors.background} /> : null}
                  </View>
                  <Text style={[s.checkLabel, { color: on ? colors.textPrimary : colors.textSecondary }]}>{c.label}</Text>
                  <Text style={[s.example, { color: colors.textTertiary }]}>{c.example}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[s.note, { color: colors.textTertiary }]}>Las columnas salen en este orden.</Text>
        </View>
      </ScrollView>

      <View style={[s.footer, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: 16 + insets.bottom }]}>
        <View style={s.btnPair}>
          <Pressable
            style={({ pressed }) => [s.exportBtn, s.secondaryBtn, { borderColor: colors.primary }, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
            onPress={() => handleExport('save')}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityLabel="Guardar en el celular"
          >
            <View style={s.btnRow}>
              {busy === 'save' ? <Spinner color={colors.primary} /> : <Ionicons name="download-outline" size={18} color={colors.primary} />}
              <Text style={[s.exportLabel, { color: colors.primary }]}>Guardar</Text>
            </View>
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.exportBtn, { backgroundColor: colors.primary, borderColor: colors.primary }, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
            onPress={() => handleExport('share')}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityLabel="Enviar a alguien"
          >
            <View style={s.btnRow}>
              {busy === 'share' ? <Spinner color={colors.background} /> : <Ionicons name="paper-plane-outline" size={18} color={colors.background} />}
              <Text style={[s.exportLabel, { color: colors.background }]}>Enviar</Text>
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14 },
    backBtn: { width: 90 },
    hairline: { height: 0.5 },
    content: { paddingTop: 8 },
    intro: { fontSize: 14, fontFamily: FontFamily.regular, lineHeight: 20, paddingHorizontal: 20, paddingVertical: 12 },
    section: { paddingHorizontal: 20, paddingVertical: 16, gap: 10 },
    label: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    link: { fontSize: 13, fontFamily: FontFamily.semiBold },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 4, borderWidth: 0.5 },
    chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    chipLabel: { fontSize: 13, fontFamily: FontFamily.medium },
    note: { fontSize: 12, fontFamily: FontFamily.regular, lineHeight: 17 },
    checklist: { borderWidth: 0.5, borderRadius: 4, overflow: 'hidden' },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
    box: { width: 20, height: 20, borderRadius: 3, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
    checkLabel: { flex: 1, fontSize: 15, fontFamily: FontFamily.medium },
    example: { fontSize: 12, fontFamily: FontFamily.regular },
    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 0.5 },
    btnPair: { flexDirection: 'row', gap: 10 },
    exportBtn: { flex: 1, paddingVertical: 16, borderRadius: 4, borderWidth: 1, alignItems: 'center' },
    secondaryBtn: { backgroundColor: 'transparent' },
    btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    exportLabel: { fontSize: 16, fontFamily: FontFamily.semiBold },
  });

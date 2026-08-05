import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TransactionsService } from '@/src/services/transactions.service';
import { ExportService } from '@/src/services/export.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

type DateRangeOption = {
  label: string;
  description: string;
  getRange: () => { from: string; to: string; label: string };
};

type TypeFilter = 'todos' | 'ingreso' | 'egreso';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function formatDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DATE_RANGES: DateRangeOption[] = [
  {
    label: 'Este mes',
    description: 'Transacciones del mes actual',
    getRange: () => {
      const now = new Date();
      const from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${lastDay}`;
      return { from, to, label: `${now.toLocaleString('es-AR', { month: 'long', year: 'numeric' })}` };
    },
  },
  {
    label: 'Últimos 3 meses',
    description: 'Trimestre completo',
    getRange: () => {
      const now = new Date();
      const from3 = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return {
        from: formatDate(from3),
        to: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${lastDay}`,
        label: '3 meses',
      };
    },
  },
  {
    label: 'Este año',
    description: `Enero a hoy`,
    getRange: () => {
      const now = new Date();
      return {
        from: `${now.getFullYear()}-01-01`,
        to: formatDate(now),
        label: String(now.getFullYear()),
      };
    },
  },
  {
    label: 'Todo el historial',
    description: 'Desde la primera transacción',
    getRange: () => ({
      from: '2020-01-01',
      to: formatDate(new Date()),
      label: 'historial-completo',
    }),
  },
];

const TYPE_OPTIONS: { value: TypeFilter; label: string; emoji: string }[] = [
  { value: 'todos', label: 'Ingresos y egresos', emoji: '↕️' },
  { value: 'ingreso', label: 'Solo ingresos', emoji: '💰' },
  { value: 'egreso', label: 'Solo egresos', emoji: '💸' },
];

export default function ExportScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();

  const [selectedRange, setSelectedRange] = useState(0);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');
  const [isExporting, setIsExporting] = useState(false);

  async function handleExport() {
    if (!user) return;
    setIsExporting(true);

    try {
      const range = DATE_RANGES[selectedRange]!.getRange();
      const data = await TransactionsService.getPersonal(user.id, {
        from: range.from,
        to: range.to,
      });

      const filtered = typeFilter === 'todos'
        ? data
        : data.filter((t) => t.tipo === typeFilter);

      if (filtered.length === 0) {
        notifyError('No hay transacciones en el rango seleccionado');
        return;
      }

      const typeLabel = typeFilter === 'todos' ? 'todas' : typeFilter === 'ingreso' ? 'ingresos' : 'egresos';
      const filename = `fiaka-${typeLabel}-${range.label.replace(/\s+/g, '-')}.csv`;

      await ExportService.shareCSV(filtered as Parameters<typeof ExportService.shareCSV>[0], filename);
    } catch {
      notifyError('No se pudo exportar las transacciones');
    } finally {
      setIsExporting(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={[s.header, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: insets.top + 48 }]}>
        <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Volver">
          <Text style={{ color: colors.primary, fontSize: 16 }}>← Volver</Text>
        </Pressable>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Exportar datos</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={s.content}>
        {/* Info */}
        <View style={[s.infoBox, { backgroundColor: colors.primaryLight }]}>
          <Text style={[Typography.bodySmall, { color: colors.primary }]}>
            📄 Los datos se exportan en formato CSV, compatible con Excel, Google Sheets y cualquier hoja de cálculo
          </Text>
        </View>

        {/* Rango de fechas */}
        <View style={s.section}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Período</Text>
          <View style={{ gap: Spacing[2] }}>
            {DATE_RANGES.map((range, index) => {
              const isSelected = selectedRange === index;
              return (
                <Pressable
                  key={range.label}
                  style={[
                    s.optionCard,
                    {
                      backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedRange(index)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: isSelected ? colors.primary : colors.textPrimary }]}>
                      {range.label}
                    </Text>
                    <Text style={[Typography.caption, { color: isSelected ? colors.primary : colors.textTertiary }]}>
                      {range.description}
                    </Text>
                  </View>
                  {isSelected && (
                    <Text style={{ color: colors.primary, fontSize: 18 }}>✓</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Tipo */}
        <View style={s.section}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Tipo</Text>
          <View style={[s.typeRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {TYPE_OPTIONS.map((opt) => {
              const isSelected = typeFilter === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  style={[
                    s.typeBtn,
                    isSelected && { backgroundColor: colors.primary },
                  ]}
                  onPress={() => setTypeFilter(opt.value)}
                >
                  <Text style={{ fontSize: 14 }}>{opt.emoji}</Text>
                  <Text style={[Typography.caption, { color: isSelected ? '#fff' : colors.textSecondary }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Columnas incluidas */}
        <View style={s.section}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Columnas incluidas</Text>
          <View style={[s.columnsCard, { backgroundColor: colors.surface }]}>
            {['Fecha', 'Tipo', 'Monto', 'Moneda', 'Descripción', 'Categoría', 'Recurrente', 'Compartido'].map((col, i, arr) => (
              <View
                key={col}
                style={[
                  s.columnRow,
                  i < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                ]}
              >
                <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>✓</Text>
                <Text style={[Typography.bodySmall, { color: colors.textPrimary }]}>{col}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Botón exportar fijo abajo */}
      <View style={[s.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <Pressable
          style={[s.exportBtn, { backgroundColor: colors.primary }, isExporting && { opacity: 0.7 }]}
          onPress={handleExport}
          disabled={isExporting}
        >
          {isExporting ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
              <Spinner color="#fff" />
              <Text style={[Typography.headingSmall, { color: '#fff' }]}>Generando CSV...</Text>
            </View>
          ) : (
            <Text style={[Typography.headingSmall, { color: '#fff' }]}>Exportar CSV</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[3],
      borderBottomWidth: 1,
    },
    backBtn: { padding: Spacing[1] },

    content: { padding: Spacing[4], gap: Spacing[5], paddingBottom: 120 },

    infoBox: { padding: Spacing[3], borderRadius: BorderRadius.md },

    section: { gap: Spacing[3] },

    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[4],
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      gap: Spacing[3],
      ...Shadow.sm,
    },

    typeRow: {
      flexDirection: 'row',
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      overflow: 'hidden',
    },
    typeBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing[3],
      gap: 4,
    },

    columnsCard: {
      borderRadius: BorderRadius.lg,
      overflow: 'hidden',
      ...Shadow.sm,
    },
    columnRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[3],
      gap: Spacing[3],
    },

    footer: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      padding: Spacing[4],
      paddingBottom: Spacing[6],
      borderTopWidth: 1,
    },
    exportBtn: {
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      alignItems: 'center',
      ...Shadow.md,
    },
  });


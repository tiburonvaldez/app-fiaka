import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CreateGoalSchema, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { IconPicker } from '@/src/components/ui/IconPicker';
import { ColorPicker, COLOR_LIST } from '@/src/components/ui/ColorPicker';
import { GoalService, type GoalRow } from '@/src/services/goal.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Toast } from '@/src/components/ui/Toast';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intDigits = rawInt.replace(/\D/g, '');
  const intFormatted = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

function parseAmount(formatted: string): number | null {
  const digits = formatted.replace(/\./g, '').replace(',', '.');
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Como parseAmount pero acepta 0 (vaciar lo ahorrado); vacío = no tocar. */
function parseSaved(formatted: string): number | null {
  if (!formatted.trim()) return null;
  const n = Number(formatted.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

type Props = {
  visible: boolean;
  editingGoal: GoalRow | null;
  currency: string;
  householdId: string | null;
  userId: string | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

export function GoalModal({ visible, editingGoal, currency, householdId, userId, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const [nombre, setNombre] = useState('');
  const [montoObjetivo, setMontoObjetivo] = useState('');
  // "¿Cuánto tenés ya ahorrado?" — como "¿Cuánto tenés hoy?" en las cuentas.
  // Solo objetivos personales: adjust_savings no ajusta los del hogar.
  const [yaAhorrado, setYaAhorrado] = useState('');
  const showSaved = !householdId && !editingGoal?.household_id;
  const [icono, setIcono] = useState('flag-outline');
  const [color, setColor] = useState(COLOR_LIST[9] ?? '#3b82f6');
  const [mes, setMes] = useState<number | null>(null);
  const [anio, setAnio] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear + i);

  useEffect(() => {
    if (!visible) return;
    if (editingGoal) {
      setNombre(editingGoal.nombre);
      setMontoObjetivo(formatAmountInput(String(editingGoal.monto_objetivo).replace('.', ',')));
      setYaAhorrado(formatAmountInput(String(editingGoal.ahorrado).replace('.', ',')) || '0');
      setIcono(editingGoal.icono);
      setColor(editingGoal.color);
      if (editingGoal.fecha_objetivo) {
        const [y, m] = editingGoal.fecha_objetivo.split('-').map(Number);
        setAnio(y ?? null);
        setMes(m ? m - 1 : null);
      } else {
        setMes(null);
        setAnio(null);
      }
    } else {
      setNombre('');
      setMontoObjetivo('');
      setYaAhorrado('');
      setIcono('flag-outline');
      setColor(COLOR_LIST[9] ?? '#3b82f6');
      setMes(null);
      setAnio(null);
    }
  }, [visible, editingGoal]);

  async function handleSave() {
    const monto = parseAmount(montoObjetivo);
    const fechaObjetivo = mes !== null && anio !== null
      ? `${anio}-${String(mes + 1).padStart(2, '0')}-01`
      : null;

    const input = {
      nombre: nombre.trim(),
      color,
      icono,
      monto_objetivo: monto ?? 0,
      fecha_objetivo: fechaObjetivo,
      household_id: householdId,
      user_id: householdId ? null : userId,
    };

    const result = CreateGoalSchema.safeParse(input);
    if (!result.success) {
      notifyError(result.error.errors[0]?.message ?? 'Revisá los datos del objetivo');
      return;
    }

    const saved = showSaved ? parseSaved(yaAhorrado) : null;
    if (showSaved && yaAhorrado.trim() && saved === null) {
      notifyError('Revisá cuánto tenés ya ahorrado');
      return;
    }

    setIsSaving(true);
    try {
      if (editingGoal) {
        await GoalService.update(editingGoal.id, {
          nombre: input.nombre,
          color: input.color,
          icono: input.icono,
          monto_objetivo: input.monto_objetivo,
          fecha_objetivo: input.fecha_objetivo,
        });
        // Si cambió, la diferencia queda como ajuste en el historial (no es gasto).
        if (saved !== null && saved !== editingGoal.ahorrado) await GoalService.adjust(editingGoal.id, saved);
      } else {
        const id = await GoalService.create(result.data);
        if (saved) await GoalService.adjust(id, saved);
      }
      await onSaved();
      onClose();
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo guardar el objetivo');
    } finally {
      setIsSaving(false);
    }
  }

  const s = styles(colors);
  const previewColor = color;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardPaddingView style={s.overlay}>
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          {/* Cabecera fija — Crear/Guardar siempre alcanzable sin scrollear hasta el final */}
          <View style={[s.header, { borderBottomColor: colors.border }]}>
            <Pressable onPress={onClose} hitSlop={8} style={{ width: 90 }}>
              <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Text style={[Typography.label, { color: colors.textPrimary }]}>
              {editingGoal ? 'Editar objetivo' : 'Nuevo objetivo'}
            </Text>
            <Pressable
              onPress={handleSave}
              disabled={!nombre.trim() || !parseAmount(montoObjetivo) || isSaving}
              hitSlop={8}
              style={{ width: 90, alignItems: 'flex-end' }}
            >
              {isSaving ? (
                <Spinner color={colors.primary} />
              ) : (
                <Text
                  style={[
                    Typography.label,
                    { color: colors.primary },
                    (!nombre.trim() || !parseAmount(montoObjetivo)) && { opacity: 0.4 },
                  ]}
                >
                  {editingGoal ? 'Guardar' : 'Crear'}
                </Text>
              )}
            </Pressable>
          </View>

          <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary, marginBottom: Spacing[4] }]}>
              Ahorrá para algo concreto — se carga como un egreso más, elegido dentro de la categoría Ahorro
            </Text>

            {/* Preview */}
            <View style={[s.preview, { backgroundColor: previewColor + '18', borderColor: previewColor }]}>
              <View style={[s.previewBubble, { backgroundColor: previewColor + '30' }]}>
                <Ionicons name={resolveCategoryIcon(icono)} size={28} color={iconContrastColor(previewColor)} />
              </View>
              <Text style={[Typography.headingSmall, { color: previewColor }]} numberOfLines={1}>
                {nombre.trim() || 'Nombre del objetivo'}
              </Text>
            </View>

            {/* Nombre */}
            <Text style={[s.overline, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>Nombre</Text>
            <TextInput
              style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
              placeholder="Ej: Viaje a Bariloche"
              placeholderTextColor={colors.textTertiary}
              value={nombre}
              onChangeText={setNombre}
              maxLength={100}
              onBlur={() => {}}
            />

            {/* Monto objetivo */}
            <Text style={[s.overline, { color: colors.textTertiary, marginTop: Spacing[5], marginBottom: Spacing[2] }]}>
              Monto a juntar ({currency})
            </Text>
            <TextInput
              style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              value={montoObjetivo}
              onChangeText={(t) => setMontoObjetivo(formatAmountInput(t))}
              keyboardType="decimal-pad"
              onBlur={() => {}}
            />

            {showSaved && (
              <>
                <Text style={[s.overline, { color: colors.textTertiary, marginTop: Spacing[5], marginBottom: Spacing[2] }]}>
                  ¿Cuánto tenés ya ahorrado? (opcional)
                </Text>
                <TextInput
                  style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                  placeholder="0"
                  placeholderTextColor={colors.textTertiary}
                  value={yaAhorrado}
                  onChangeText={(t) => setYaAhorrado(formatAmountInput(t))}
                  keyboardType="decimal-pad"
                  onBlur={() => {}}
                />
                <Text style={[Typography.caption, { color: colors.textTertiary, marginTop: Spacing[1] }]}>
                  Lo que ya tenías guardado para esto. No cuenta como gasto.
                </Text>
              </>
            )}

            {/* Fecha objetivo (opcional) */}
            <Text style={[s.overline, { color: colors.textTertiary, marginTop: Spacing[5], marginBottom: Spacing[2] }]}>
              Fecha límite (opcional)
            </Text>
            <View style={s.dateRow}>
              {MONTHS.map((label, i) => (
                <Pressable
                  key={label}
                  style={[
                    s.dateChip,
                    { borderColor: mes === i ? colors.primary : colors.border, backgroundColor: mes === i ? colors.primaryLight : colors.background },
                  ]}
                  onPress={() => setMes(mes === i ? null : i)}
                >
                  <Text style={[Typography.caption, { color: mes === i ? colors.primary : colors.textSecondary }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={[s.dateRow, { marginTop: Spacing[2] }]}>
              {years.map((y) => (
                <Pressable
                  key={y}
                  style={[
                    s.yearChip,
                    { borderColor: anio === y ? colors.primary : colors.border, backgroundColor: anio === y ? colors.primaryLight : colors.background },
                  ]}
                  onPress={() => setAnio(anio === y ? null : y)}
                >
                  <Text style={[Typography.caption, { color: anio === y ? colors.primary : colors.textSecondary }]}>{y}</Text>
                </Pressable>
              ))}
            </View>

            {/* Ícono */}
            <Text style={[s.overline, { color: colors.textTertiary, marginTop: Spacing[5], marginBottom: Spacing[2] }]}>Ícono</Text>
            <IconPicker selected={icono} onSelect={setIcono} />

            {/* Color */}
            <Text style={[s.overline, { color: colors.textTertiary, marginTop: Spacing[5], marginBottom: Spacing[2] }]}>Color</Text>
            <ColorPicker selected={color} onSelect={setColor} />
            <View style={{ height: Spacing[6] }} />
          </ScrollView>
        </View>
      </KeyboardPaddingView>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    overline: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2, textTransform: 'uppercase' },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    card: {
      borderTopLeftRadius: BorderRadius['2xl'],
      borderTopRightRadius: BorderRadius['2xl'],
      maxHeight: '88%',
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing[5],
      paddingVertical: Spacing[4],
      borderBottomWidth: 1,
    },
    scroll: {
      paddingHorizontal: Spacing[5],
      paddingTop: Spacing[4],
    },
    preview: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      borderWidth: 1,
      borderRadius: 4,
      padding: Spacing[3],
      marginBottom: Spacing[4],
    },
    previewBubble: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    input: {
      borderWidth: 1,
      borderRadius: 4,
      padding: Spacing[4],
      ...Typography.bodyLarge,
    },
    dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    dateChip: {
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: 4,
      borderWidth: 1,
    },
    yearChip: {
      flexBasis: '31%',
      flexGrow: 1,
      paddingVertical: Spacing[2],
      borderRadius: 4,
      borderWidth: 1,
      alignItems: 'center',
    },
  });

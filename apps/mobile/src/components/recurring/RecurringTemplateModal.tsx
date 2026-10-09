import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Modal, ScrollView, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CreateRecurringTemplateSchema, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';
import type { Category } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { RecurringService, type RecurringTemplateRow } from '@/src/services/recurring.service';
import { CategoryService } from '@/src/services/category.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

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

type Props = {
  visible: boolean;
  editingTemplate: RecurringTemplateRow | null;
  currency: string;
  householdId: string | null;
  userId: string | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

export function RecurringTemplateModal({ visible, editingTemplate, currency, householdId, userId, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>('egreso');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [frecuencia, setFrecuencia] = useState<'mensual' | 'anual'>('mensual');
  const [diaDelMes, setDiaDelMes] = useState('1');
  const [mesDelAnio, setMesDelAnio] = useState<number | null>(null);
  const [montoVariable, setMontoVariable] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    CategoryService.getForUser(userId ?? '', tipo)
      .then(setCategories)
      .catch(() => notifyError('No se pudieron cargar las categorías'));
  }, [visible, tipo, userId]);

  useEffect(() => {
    if (!visible) return;
    if (editingTemplate) {
      setTipo(editingTemplate.tipo);
      setMonto(formatAmountInput(String(editingTemplate.monto).replace('.', ',')));
      setDescripcion(editingTemplate.descripcion ?? '');
      setCategoriaId(editingTemplate.categoria_id);
      setFrecuencia(editingTemplate.frecuencia);
      setDiaDelMes(String(editingTemplate.dia_del_mes));
      setMesDelAnio(editingTemplate.mes_del_anio);
      setMontoVariable(editingTemplate.monto_variable);
    } else {
      setTipo('egreso');
      setMonto('');
      setDescripcion('');
      setCategoriaId(null);
      setFrecuencia('mensual');
      setDiaDelMes('1');
      setMesDelAnio(null);
      setMontoVariable(false);
    }
  }, [visible, editingTemplate]);

  const montoNum = parseAmount(monto);
  const diaNum = Number(diaDelMes);
  const isValid = !!montoNum && !!categoriaId && diaNum >= 1 && diaNum <= 31 && (frecuencia === 'mensual' || !!mesDelAnio);

  async function handleSave() {
    if (!isValid || !montoNum || !categoriaId) return;

    const input = {
      household_id: householdId,
      user_id: householdId ? null : userId,
      tipo,
      monto: montoNum,
      categoria_id: categoriaId,
      descripcion: descripcion.trim() || null,
      frecuencia,
      dia_del_mes: diaNum,
      mes_del_anio: frecuencia === 'anual' ? mesDelAnio : null,
      monto_variable: montoVariable,
    };

    const result = CreateRecurringTemplateSchema.safeParse(input);
    if (!result.success) {
      notifyError(result.error.errors[0]?.message ?? 'Revisá los datos de la plantilla');
      return;
    }

    setIsSaving(true);
    try {
      if (editingTemplate) {
        await RecurringService.updateTemplate(editingTemplate.id, {
          tipo: input.tipo,
          monto: input.monto,
          categoria_id: input.categoria_id,
          descripcion: input.descripcion,
          frecuencia: input.frecuencia,
          dia_del_mes: input.dia_del_mes,
          mes_del_anio: input.mes_del_anio,
          monto_variable: input.monto_variable,
        });
      } else {
        await RecurringService.createTemplate(result.data);
      }
      await onSaved();
      onClose();
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo guardar la plantilla');
    } finally {
      setIsSaving(false);
    }
  }

  const s = styles(colors);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          <View style={[s.header, { borderBottomColor: colors.border }]}>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Text style={[Typography.label, { color: colors.textPrimary }]}>
              {editingTemplate ? 'Editar recurrente' : 'Nueva recurrente'}
            </Text>
            <Pressable onPress={handleSave} disabled={!isValid || isSaving} hitSlop={8}>
              {isSaving ? (
                <Spinner color={colors.primary} />
              ) : (
                <Text style={[Typography.label, { color: colors.primary }, !isValid && { opacity: 0.4 }]}>
                  {editingTemplate ? 'Guardar' : 'Crear'}
                </Text>
              )}
            </Pressable>
          </View>

          <ScrollView style={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Tipo */}
            <View style={s.typeRow}>
              <Pressable
                style={[s.typeBtn, { borderColor: colors.border }, tipo === 'egreso' && { backgroundColor: colors.expenseLight, borderColor: colors.expense }]}
                onPress={() => { setTipo('egreso'); setCategoriaId(null); }}
              >
                <Text style={[Typography.label, { color: tipo === 'egreso' ? colors.expense : colors.textSecondary }]}>Egreso</Text>
              </Pressable>
              <Pressable
                style={[s.typeBtn, { borderColor: colors.border }, tipo === 'ingreso' && { backgroundColor: colors.incomeLight, borderColor: colors.income }]}
                onPress={() => { setTipo('ingreso'); setCategoriaId(null); }}
              >
                <Text style={[Typography.label, { color: tipo === 'ingreso' ? colors.income : colors.textSecondary }]}>Ingreso</Text>
              </Pressable>
            </View>

            {/* Descripción */}
            <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>Descripción</Text>
            <TextInput
              style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
              placeholder="Ej: Netflix, Alquiler"
              placeholderTextColor={colors.textTertiary}
              value={descripcion}
              onChangeText={setDescripcion}
              maxLength={100}
              onBlur={() => {}}
            />

            {/* Monto */}
            <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>
              {montoVariable ? `Monto estimado (${currency})` : `Monto (${currency})`}
            </Text>
            <TextInput
              style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              value={monto}
              onChangeText={(t) => setMonto(formatAmountInput(t))}
              keyboardType="decimal-pad"
              onBlur={() => {}}
            />

            {/* Monto variable */}
            <View style={s.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.bodySmall, { color: colors.textPrimary }]}>El monto varía cada mes</Text>
                <Text style={[Typography.caption, { color: colors.textTertiary }]}>Como luz o gas — cada mes confirmás el monto real, y te sugerimos el último que confirmaste</Text>
              </View>
              <Switch value={montoVariable} onValueChange={setMontoVariable} trackColor={{ true: colors.primary }} />
            </View>

            {/* Categoría */}
            <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>Categoría</Text>
            <View style={s.catGrid}>
              {categories.map((item) => {
                const isSelected = categoriaId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[s.catChip, { backgroundColor: isSelected ? colors.primaryLight : colors.surface, borderColor: isSelected ? colors.primary : colors.border }]}
                    onPress={() => setCategoriaId(item.id)}
                  >
                    <Ionicons name={resolveCategoryIcon(item.icono)} size={14} color={isSelected ? colors.primary : iconContrastColor(item.color)} />
                    <Text style={[Typography.label, { color: isSelected ? colors.primary : colors.textSecondary }]}>{item.nombre}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Frecuencia */}
            <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>Frecuencia</Text>
            <View style={s.typeRow}>
              <Pressable
                style={[s.typeBtn, { borderColor: frecuencia === 'mensual' ? colors.primary : colors.border, backgroundColor: frecuencia === 'mensual' ? colors.primaryLight : colors.background }]}
                onPress={() => setFrecuencia('mensual')}
              >
                <Text style={[Typography.label, { color: frecuencia === 'mensual' ? colors.primary : colors.textSecondary }]}>Mensual</Text>
              </Pressable>
              <Pressable
                style={[s.typeBtn, { borderColor: frecuencia === 'anual' ? colors.primary : colors.border, backgroundColor: frecuencia === 'anual' ? colors.primaryLight : colors.background }]}
                onPress={() => setFrecuencia('anual')}
              >
                <Text style={[Typography.label, { color: frecuencia === 'anual' ? colors.primary : colors.textSecondary }]}>Anual</Text>
              </Pressable>
            </View>

            {/* Mes (solo anual) */}
            {frecuencia === 'anual' && (
              <>
                <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>Mes</Text>
                <View style={s.dateRow}>
                  {MONTHS.map((label, i) => (
                    <Pressable
                      key={label}
                      style={[s.dateChip, { borderColor: mesDelAnio === i + 1 ? colors.primary : colors.border, backgroundColor: mesDelAnio === i + 1 ? colors.primaryLight : colors.background }]}
                      onPress={() => setMesDelAnio(i + 1)}
                    >
                      <Text style={[Typography.caption, { color: mesDelAnio === i + 1 ? colors.primary : colors.textSecondary }]}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            {/* Día del mes */}
            <Text style={[Typography.label, { color: colors.textSecondary, marginTop: Spacing[4], marginBottom: Spacing[2] }]}>Día del mes</Text>
            <TextInput
              style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background, width: 90 }]}
              placeholder="1"
              placeholderTextColor={colors.textTertiary}
              value={diaDelMes}
              onChangeText={(t) => setDiaDelMes(t.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              onBlur={() => {}}
            />
            <View style={{ height: Spacing[6] }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    card: {
      borderTopLeftRadius: BorderRadius['2xl'],
      borderTopRightRadius: BorderRadius['2xl'],
      maxHeight: '90%',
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
    input: {
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      ...Typography.bodyLarge,
    },
    typeRow: { flexDirection: 'row', gap: Spacing[3] },
    typeBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: Spacing[3],
      borderRadius: BorderRadius.md,
      borderWidth: 1,
    },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      marginTop: Spacing[4],
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    catChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[1],
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
      borderWidth: 1,
    },
    dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    dateChip: {
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
      borderWidth: 1,
    },
  });

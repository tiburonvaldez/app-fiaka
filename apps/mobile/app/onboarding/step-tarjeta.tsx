import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Spinner } from '@/src/components/ui/Spinner';
import { useAuthStore } from '@/src/stores/auth.store';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { BANKS, CARD_BRANDS, bankById, type CardBrand } from '@/src/constants/banks';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

type Props = { onNext: () => void; onBack: () => void };

function parseDay(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

/**
 * "¿Usás tarjeta de crédito?" — alta corta de UNA tarjeta para que las cuotas
 * caigan en el mes del vencimiento desde el primer gasto. Límite y alerta se
 * completan después en Métodos de pago (la alerta arranca en 80%, como allá).
 */
export default function OnboardingStepTarjeta({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [uses, setUses] = useState<boolean | null>(null);
  const [banco, setBanco] = useState<string | null>(null);
  const [marca, setMarca] = useState<CardBrand | null>(null);
  const [alias, setAlias] = useState('');
  const [cierre, setCierre] = useState('');
  const [vence, setVence] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function handleContinue() {
    if (!uses) { onNext(); return; }
    if (!banco) { notifyError('Elegí el banco de la tarjeta'); return; }
    if (!alias.trim()) { notifyError('Ponele un nombre, ej. "Visa sueldo"'); return; }
    const diaCierre = parseDay(cierre);
    const diaVence = parseDay(vence);
    if (!diaCierre) { notifyError('El día de cierre debe estar entre 1 y 31'); return; }
    if (!diaVence) { notifyError('El día de vencimiento debe estar entre 1 y 31'); return; }
    if (!user) return;

    setIsSaving(true);
    try {
      // Volver desde el paso siguiente desmonta este y borra el estado: sin esto
      // la misma tarjeta se cargaría dos veces.
      const existing = await PaymentMethodService.getForUser(user.id);
      if (existing.some((m) => m.tipo === 'credito' && m.nombre.trim().toLowerCase() === alias.trim().toLowerCase())) {
        onNext();
        return;
      }
      await PaymentMethodService.create({
        nombre: alias.trim(),
        tipo: 'credito',
        banco,
        marca: marca ?? 'otra',
        dia_cierre: diaCierre,
        dia_vencimiento: diaVence,
        alerta_porcentaje: 80,
        color: bankById(banco)?.color ?? null,
      }, user.id);
      onNext();
    } catch {
      notifyError('No se pudo guardar la tarjeta. Podés sumarla después en Métodos de pago.');
    } finally {
      setIsSaving(false);
    }
  }

  const s = styles(colors);
  const chip = (selected: boolean) => [
    s.chip,
    { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryLight : colors.surface },
  ];

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: Spacing[4] }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Ionicons name="card-outline" size={48} color={colors.primary} style={s.icon} />
        <Text style={s.title}>¿Usás tarjeta de crédito?</Text>
        <Text style={s.subtitle}>Así cada cuota cae en el mes en que la pagás, no en el que compraste.</Text>

        <View style={s.choiceRow}>
          {([true, false] as const).map((v) => {
            const selected = uses === v;
            return (
              <Pressable
                key={String(v)}
                onPress={() => setUses(v)}
                style={[s.choice, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.surface }]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[s.choiceText, { color: selected ? '#FFFFFF' : colors.textPrimary }]}>
                  {v ? 'Sí, agregar una' : 'No, por ahora'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {uses && (
          <View style={[s.form, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={s.label}>Banco</Text>
            <View style={s.chips}>
              {BANKS.map((b) => (
                <Pressable key={b.id} onPress={() => setBanco(b.id)} style={chip(banco === b.id)} accessibilityRole="radio" accessibilityState={{ selected: banco === b.id }}>
                  <View style={[s.dot, { backgroundColor: b.color }]} />
                  <Text style={[Typography.bodySmall, { color: colors.textPrimary }]}>{b.nombre}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={s.label}>Marca</Text>
            <View style={s.chips}>
              {CARD_BRANDS.map((m) => (
                <Pressable key={m.id} onPress={() => setMarca(m.id)} style={chip(marca === m.id)} accessibilityRole="radio" accessibilityState={{ selected: marca === m.id }}>
                  <Text style={[Typography.bodySmall, { color: colors.textPrimary }]}>{m.nombre}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={s.label}>Nombre</Text>
            <TextInput
              style={s.input}
              value={alias}
              onChangeText={setAlias}
              placeholder="Ej: Visa sueldo"
              placeholderTextColor={colors.textTertiary}
              onBlur={() => {}}
            />

            <View style={s.daysRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Día de cierre</Text>
                <TextInput
                  style={[s.input, s.mono]}
                  value={cierre}
                  onChangeText={(t) => setCierre(t.replace(/\D/g, '').slice(0, 2))}
                  placeholder="25"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="number-pad"
                  onBlur={() => {}}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Día de vencimiento</Text>
                <TextInput
                  style={[s.input, s.mono]}
                  value={vence}
                  onChangeText={(t) => setVence(t.replace(/\D/g, '').slice(0, 2))}
                  placeholder="10"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="number-pad"
                  onBlur={() => {}}
                />
              </View>
            </View>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>Límite y alertas los completás después.</Text>
          </View>
        )}
      </ScrollView>

      <View style={s.actions}>
        <Pressable style={[s.button, uses === null && { opacity: 0.5 }]} onPress={handleContinue} disabled={isSaving || uses === null}>
          {isSaving ? <Spinner color="#fff" /> : <Text style={s.buttonText}>Continuar</Text>}
        </Pressable>
        <Pressable style={s.backButton} onPress={onBack}>
          <Text style={[Typography.bodyMedium, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6] },
    icon: { alignSelf: 'center', marginTop: Spacing[6], marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    choiceRow: { flexDirection: 'row', gap: Spacing[3] },
    choice: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    choiceText: { fontFamily: FontFamily.semiBold, fontSize: 15 },
    form: { marginTop: Spacing[4], borderWidth: 1, borderRadius: 18, padding: Spacing[4], gap: Spacing[2] },
    label: { ...Typography.label, color: colors.textSecondary, marginTop: Spacing[2] },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      backgroundColor: colors.background,
      paddingHorizontal: Spacing[3],
      paddingVertical: 12,
      fontSize: 16,
      color: colors.textPrimary,
    },
    mono: { fontFamily: FontFamily.mono },
    daysRow: { flexDirection: 'row', gap: Spacing[3] },
    actions: { gap: Spacing[2], paddingTop: Spacing[4] },
    button: { backgroundColor: colors.primary, borderRadius: BorderRadius.md, padding: Spacing[4], alignItems: 'center' },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { alignItems: 'center', padding: Spacing[2] },
  });

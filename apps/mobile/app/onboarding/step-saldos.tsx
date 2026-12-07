import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { PaymentMethod } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { useAuthStore } from '@/src/stores/auth.store';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

type Props = { onNext: () => void; onBack: () => void };
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ICON_BY_TIPO: Record<string, IconName> = {
  efectivo: 'cash-outline',
  debito: 'card-outline',
  transferencia: 'business-outline',
  billetera_virtual: 'phone-portrait-outline',
  credito: 'card-outline',
  otro: 'wallet-outline',
};

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intFormatted = rawInt.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

function parseAmount(formatted: string): number {
  const n = Number(formatted.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/**
 * "¿Cuánto tenés hoy?" — carga el saldo inicial de cada método de pago, que
 * es la base de los saldos de las pestañas de Inicio. Todo es opcional: lo que
 * quede vacío arranca en $0 y se puede ajustar después desde Inicio.
 * Las tarjetas de crédito no se piden acá (no tienen saldo, tienen deuda).
 */
export default function OnboardingStepSaldos({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  // Sin saldos el Total de Inicio arranca en $0: se avisa antes de seguir.
  const [warnEmpty, setWarnEmpty] = useState(false);

  useEffect(() => {
    if (!user) return;
    PaymentMethodService.getForUser(user.id)
      .then((pms) => setMethods(pms.filter((m) => m.tipo !== 'credito')))
      .catch(() => setMethods([]))
      .finally(() => setIsLoading(false));
  }, [user]);

  async function handleSave() {
    const toSave = methods.filter((m) => parseAmount(amounts[m.id] ?? '') !== 0);
    if (toSave.length === 0) { setWarnEmpty(true); return; }

    setIsSaving(true);
    try {
      await Promise.all(
        toSave.map((m) => PaymentMethodService.update(m.id, { saldo_inicial: parseAmount(amounts[m.id] ?? '') })),
      );
      onNext();
    } catch {
      notifyError('No se pudieron guardar los saldos. Podés cargarlos después desde Inicio.');
    } finally {
      setIsSaving(false);
    }
  }

  const s = styles(colors);

  return (
    <View style={s.container}>
      <Ionicons name="wallet-outline" size={48} color={colors.primary} style={s.icon} />
      <Text style={s.title}>¿Cuánto tenés hoy?</Text>
      <Text style={s.subtitle}>
        Así Fiaka arranca con tus saldos reales. Si no sabés el número exacto, poné uno aproximado:
        lo podés ajustar cuando quieras.
      </Text>

      {isLoading ? (
        <View style={s.loading}><Spinner color={colors.primary} /></View>
      ) : (
        <ScrollView style={s.list} contentContainerStyle={{ gap: Spacing[3] }} keyboardShouldPersistTaps="handled">
          {methods.map((m) => (
            <View key={m.id} style={[s.row, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <View style={[s.rowIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name={ICON_BY_TIPO[m.tipo] ?? 'wallet-outline'} size={18} color={colors.primary} />
              </View>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                {m.nombre}
              </Text>
              <View style={[s.inputWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={{ color: colors.textSecondary }}>$</Text>
                <TextInput
                  style={[s.input, { color: colors.textPrimary }]}
                  value={amounts[m.id] ?? ''}
                  onChangeText={(t) => setAmounts((prev) => ({ ...prev, [m.id]: formatAmountInput(t) }))}
                  placeholder="0"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="decimal-pad"
                  onBlur={() => {}}
                />
              </View>
            </View>
          ))}
          <Text style={[Typography.bodySmall, { color: colors.textTertiary, textAlign: 'center' }]}>
            Otras cuentas o billeteras las sumás después en Métodos de pago. La tarjeta de crédito va en el paso siguiente.
          </Text>
        </ScrollView>
      )}

      {warnEmpty && (
        <View style={[s.warn, { backgroundColor: colors.warningLight, borderColor: colors.warning }]} accessibilityRole="alert">
          <Text style={[Typography.bodySmall, { color: colors.warning }]}>
            Si lo dejás vacío, tus cuentas arrancan en $0 y el Total de Inicio no va a coincidir con tu plata real.
          </Text>
          <Pressable onPress={onNext} hitSlop={8} accessibilityRole="button">
            <Text style={[Typography.label, { color: colors.warning }]}>Seguir sin cargar</Text>
          </Pressable>
        </View>
      )}

      <View style={s.actions}>
        <Pressable style={s.button} onPress={handleSave} disabled={isSaving || isLoading}>
          {isSaving ? <Spinner color="#fff" /> : <Text style={s.buttonText}>Continuar</Text>}
        </Pressable>
        {!warnEmpty && (
          <Pressable style={s.backButton} onPress={() => setWarnEmpty(true)}>
            <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Lo cargo después</Text>
          </Pressable>
        )}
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
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { flex: 1 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      borderWidth: 1,
      borderRadius: 14,
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[3],
    },
    rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: Spacing[2],
      paddingVertical: 6,
      minWidth: 120,
    },
    input: { flex: 1, fontSize: 16, padding: 0, textAlign: 'right' },
    actions: { gap: Spacing[2], paddingTop: Spacing[4] },
    warn: { marginTop: Spacing[3], gap: Spacing[2], borderWidth: 1, borderRadius: 14, padding: Spacing[4] },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { alignItems: 'center', padding: Spacing[2] },
  });

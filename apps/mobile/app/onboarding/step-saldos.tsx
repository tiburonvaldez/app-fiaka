import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import type { PaymentMethod } from '@fiaka/shared';

import { EntryButton, EntryScreen, SheetFooter, entryStyles, rise } from '@/src/components/entry/EntryUI';
import { Spinner } from '@/src/components/ui/Spinner';
import { useAuthStore } from '@/src/stores/auth.store';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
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

  const total = methods.reduce((sum, m) => sum + parseAmount(amounts[m.id] ?? ''), 0);

  return (
    <EntryScreen
      step={2}
      onBack={onBack}
      title="¿Cuánto tenés hoy?"
      topExtra={
        <View style={s.totalBox}>
          <Text style={[s.totalLabel, { color: colors.onBrandMuted }]}>Tu total arranca en</Text>
          <Text style={[s.total, entryStyles.num, { color: colors.onBrand }]} accessibilityLiveRegion="polite">
            $ {formatAmountInput(String(Math.round(total)))}
          </Text>
        </View>
      }
    >
      <Animated.Text entering={rise(0)} style={[s.intro, { color: colors.textSecondary }]}>
        Un número aproximado alcanza. Lo ajustás cuando quieras.
      </Animated.Text>

      {isLoading ? (
        <View style={s.loading}><Spinner color={colors.primary} /></View>
      ) : (
        <Animated.View entering={rise(1)} style={[entryStyles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {methods.map((m, i) => (
            <AmountRow
              key={m.id}
              icon={ICON_BY_TIPO[m.tipo] ?? 'wallet-outline'}
              name={m.nombre}
              value={amounts[m.id] ?? ''}
              onChange={(t) => setAmounts((prev) => ({ ...prev, [m.id]: formatAmountInput(t) }))}
              first={i === 0}
            />
          ))}
          <Text style={[s.groupHint, { color: colors.textSecondary, borderTopColor: colors.border }]}>
            Otras cuentas o billeteras las sumás después.
          </Text>
        </Animated.View>
      )}

      {warnEmpty && (
        <Animated.View entering={rise()} style={[s.warn, { backgroundColor: colors.warningLight, borderColor: colors.warning }]} accessibilityRole="alert">
          <Text style={[s.warnText, { color: colors.warning }]}>
            Si lo dejás vacío, tus cuentas arrancan en $ 0 y el total no va a coincidir con tu plata real.
          </Text>
          <Pressable onPress={onNext} hitSlop={8} accessibilityRole="button" style={s.warnAction}>
            <Text style={[s.warnLink, { color: colors.warning }]}>Seguir sin cargar</Text>
          </Pressable>
        </Animated.View>
      )}

      <SheetFooter>
        <EntryButton label="Continuar" onPress={handleSave} loading={isSaving} disabled={isLoading} />
        {!warnEmpty && <EntryButton variant="quiet" label="Lo cargo después" onPress={() => setWarnEmpty(true)} />}
      </SheetFooter>
    </EntryScreen>
  );
}

function AmountRow({ icon, name, value, onChange, first }: { icon: IconName; name: string; value: string; onChange: (t: string) => void; first: boolean }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.row, !first && { borderTopWidth: 1, borderTopColor: colors.border }, focused && { backgroundColor: colors.primaryLight }]}>
      <View style={[s.rowIcon, { backgroundColor: colors.primaryLight }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <Text style={[s.rowName, { color: colors.textPrimary }]} numberOfLines={1}>{name}</Text>
      <Text style={[s.currency, { color: colors.textSecondary }]}>$</Text>
      <TextInput
        style={[s.amount, entryStyles.num, { color: colors.textPrimary }]}
        value={value}
        onChangeText={onChange}
        placeholder="0"
        placeholderTextColor={colors.textTertiary}
        keyboardType="decimal-pad"
        accessibilityLabel={name}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  totalBox: { marginTop: 20 },
  totalLabel: { fontFamily: FontFamily.regular, fontSize: 15 },
  total: { marginTop: 2, fontFamily: FontFamily.bold, fontSize: 44, lineHeight: 50, letterSpacing: -1.3 },
  intro: { marginBottom: 16, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 22 },
  loading: { paddingVertical: 32, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowName: { flex: 1, fontFamily: FontFamily.medium, fontSize: 16 },
  currency: { fontFamily: FontFamily.semiBold, fontSize: 20 },
  amount: { minWidth: 96, maxWidth: 150, padding: 0, textAlign: 'right', fontFamily: FontFamily.semiBold, fontSize: 20 },
  groupHint: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, fontFamily: FontFamily.regular, fontSize: 13 },
  warn: { marginTop: 16, gap: 8, borderWidth: 1, borderRadius: 16, padding: 16 },
  warnText: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  warnAction: { alignSelf: 'flex-start' },
  warnLink: { fontFamily: FontFamily.semiBold, fontSize: 14 },
});

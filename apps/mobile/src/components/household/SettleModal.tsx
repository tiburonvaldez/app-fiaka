import { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, StyleSheet } from 'react-native';

import { formatCurrency } from '@fiaka/shared';

import { AccountsService, type AccountBalance } from '@/src/services/accounts.service';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { Spinner } from '@/src/components/ui/Spinner';
import { Toast } from '@/src/components/ui/Toast';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { notifyError } from '@/src/utils/notify';

// "Saldar" en Hogar: un pago entre dos miembros que mueve plata de verdad.
// Quien lo carga elige su cuenta (de dónde sale o dónde entra) y, si es un
// pago nuevo, el monto (precargado con lo que falta, se puede pagar una parte).
// En modo "complete" el otro miembro solo elige su cuenta.

export type SettleRequest = {
  mode: 'new' | 'complete';
  /** Desde el punto de vista de quien mira: true = vos pagás / pagaste. */
  iPaid: boolean;
  otherName: string;
  /** Lo que falta (nuevo) o lo que se pagó (completar). */
  amount: number;
};

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intFormatted = rawInt.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  return `${intFormatted},${raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2)}`;
}

function numberToInput(n: number): string {
  const [int, dec] = n.toFixed(2).split('.');
  const intFmt = (int ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec && dec !== '00' ? `${intFmt},${dec}` : intFmt;
}

export function SettleModal({
  request,
  onClose,
  onConfirm,
}: {
  request: SettleRequest | null;
  onClose: () => void;
  onConfirm: (monto: number, paymentMethodId: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [monto, setMonto] = useState('');
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!request) return;
    setMonto(numberToInput(request.amount));
    AccountsService.getBalances()
      .then((all) => {
        const usable = all.filter((a) => a.tipo !== 'credito');
        setAccounts(usable);
        setAccountId((prev) => (prev && usable.some((a) => a.payment_method_id === prev) ? prev : usable[0]?.payment_method_id ?? null));
      })
      .catch(() => notifyError('No se pudieron cargar tus cuentas'));
  }, [request]);

  if (!request) return null;
  const { mode, iPaid, otherName, amount } = request;
  const money = (n: number) => formatCurrency(n, 'ARS');

  const title = mode === 'new'
    ? (iPaid ? `Le pagás a ${otherName}` : `${otherName} te paga`)
    : (iPaid ? `Le pagaste ${money(amount)} a ${otherName}` : `${otherName} te pagó ${money(amount)}`);
  const accountLabel = iPaid ? '¿DE QUÉ CUENTA SALE?' : '¿EN QUÉ CUENTA ENTRA?';

  async function handleSave() {
    const value = mode === 'new' ? Number(monto.replace(/\./g, '').replace(',', '.')) : amount;
    if (!Number.isFinite(value) || value <= 0) { notifyError('Ingresá cuánto se pagó'); return; }
    if (value > amount + 0.005) { notifyError(`Falta ${money(amount)} para quedar parejos`); return; }
    if (!accountId) { notifyError('Elegí una cuenta'); return; }
    setIsSaving(true);
    try {
      await onConfirm(value, accountId);
      onClose();
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo guardar el pago');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardPaddingView style={[s.overlay, { backgroundColor: colors.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={[s.sheet, { backgroundColor: colors.surface }]}>
          <View style={[s.grabber, { backgroundColor: colors.border }]} />
          <Text style={[s.title, { color: colors.textPrimary }]}>{title}</Text>

          {mode === 'new' && (
            <View style={{ gap: 6 }}>
              <Text style={[s.label, { color: colors.textSecondary }]}>MONTO</Text>
              <View style={[s.amountWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={[s.currency, { color: colors.textTertiary }]}>$</Text>
                <TextInput
                  value={monto}
                  onChangeText={(t) => setMonto(formatAmountInput(t))}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  style={[s.amountInput, { color: colors.textPrimary }]}
                  onBlur={() => {}}
                />
              </View>
              <Text style={[s.hint, { color: colors.textSecondary }]}>
                Para quedar mitad y mitad faltan {money(amount)}. Podés pagar una parte.
              </Text>
            </View>
          )}

          <View style={{ gap: 8 }}>
            <Text style={[s.label, { color: colors.textSecondary }]}>{accountLabel}</Text>
            <View style={s.chips}>
              {accounts.map((a) => {
                const on = a.payment_method_id === accountId;
                return (
                  <Pressable
                    key={a.payment_method_id}
                    onPress={() => setAccountId(a.payment_method_id)}
                    style={[s.chip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryLight : colors.surface }]}
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[s.chipName, { color: on ? colors.primary : colors.textPrimary }]}>{a.nombre}</Text>
                    <Text style={[s.chipSaldo, { color: colors.textSecondary }]}>{money(a.saldo ?? 0)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Text style={[s.hint, { color: colors.textSecondary }]}>
            No es gasto ni ingreso: solo mueve la plata entre ustedes.
            {mode === 'new' ? ` ${otherName} elige después ${iPaid ? 'en qué cuenta le entró' : 'de qué cuenta salió'}.` : ''}
          </Text>

          <View style={s.actions}>
            <Pressable onPress={onClose} style={s.cancel}>
              <Text style={[s.cancelLabel, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={handleSave} disabled={isSaving} style={({ pressed }) => [s.save, { backgroundColor: colors.primary }, (pressed || isSaving) && { opacity: 0.85 }]}>
              {isSaving ? <Spinner color="#FFFFFF" /> : <Text style={s.saveLabel}>{mode === 'new' ? 'Saldar' : 'Listo'}</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardPaddingView>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, gap: 18 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  title: { fontSize: 20, fontFamily: FontFamily.bold, letterSpacing: -0.3 },
  label: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
  amountWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 56 },
  currency: { fontSize: 20, fontFamily: FontFamily.semiBold },
  amountInput: { flex: 1, fontSize: 24, fontFamily: FontFamily.bold, padding: 0 },
  hint: { fontSize: 13, lineHeight: 18, fontFamily: FontFamily.regular },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 9, gap: 2 },
  chipName: { fontSize: 14, fontFamily: FontFamily.semiBold },
  chipSaldo: { fontSize: 12, fontFamily: FontFamily.regular },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cancel: { paddingHorizontal: 16, paddingVertical: 14 },
  cancelLabel: { fontSize: 15, fontFamily: FontFamily.medium },
  save: { flex: 1, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  saveLabel: { color: '#FFFFFF', fontSize: 16, fontFamily: FontFamily.semiBold },
});

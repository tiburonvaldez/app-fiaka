import { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, StyleSheet } from 'react-native';

import { formatCurrency } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { AccountsService } from '@/src/services/accounts.service';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Toast } from '@/src/components/ui/Toast';

function formatAmountInput(raw: string): string {
  const negative = raw.trim().startsWith('-');
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intFormatted = rawInt.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = negative ? '-' : '';
  if (commaIndex === -1) return sign + intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${sign}${intFormatted},${decDigits}`;
}

function numberToInput(n: number): string {
  const [int, dec] = Math.abs(n).toFixed(2).split('.');
  const intFmt = (int ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}${dec && dec !== '00' ? `${intFmt},${dec}` : intFmt}`;
}

function parseAmount(formatted: string): number | null {
  if (!formatted.replace('-', '').trim()) return null;
  const n = Number(formatted.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * "Ajustar saldo": el usuario dice cuánto tiene de verdad en una cuenta y
 * Fiaka registra la diferencia como un ajuste con fecha de hoy: no es ingreso
 * ni egreso, pero queda en el historial de la cuenta.
 */
export function AdjustBalanceModal({
  account,
  onClose,
  onSaved,
}: {
  account: { id: string; nombre: string; saldo: number } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const [value, setValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (account) setValue(numberToInput(account.saldo));
  }, [account?.id]);

  async function handleSave() {
    if (!account) return;
    const real = parseAmount(value);
    if (real === null) {
      notifyError('Ingresá cuánto tenés hoy');
      return;
    }
    if (real === account.saldo) { onClose(); return; }

    setIsSaving(true);
    try {
      await AccountsService.adjustBalance(account.id, real);
      notifySuccess(`${account.nombre}: saldo ajustado a ${formatCurrency(real, 'ARS')}`);
      onSaved();
      onClose();
    } catch {
      notifyError('No se pudo ajustar el saldo');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal visible={!!account} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardPaddingView style={{ flex: 1, backgroundColor: colors.overlay }}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
          <Text style={[s.title, { color: colors.textPrimary }]}>¿Cuánto tenés hoy en {account?.nombre}?</Text>
          <Text style={[s.body, { color: colors.textSecondary }]}>
            Fiaka calcula {formatCurrency(account?.saldo ?? 0, 'ARS')}. Si no coincide, poné el número real y
            corregimos la diferencia. Queda como "Ajuste de saldo" en el historial de la cuenta: no cuenta como ingreso ni gasto.
          </Text>
          <View style={[s.inputWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <Text style={[s.currency, { color: colors.textTertiary }]}>$</Text>
            <TextInput
              style={[s.input, { color: colors.textPrimary }]}
              value={value}
              onChangeText={(t) => setValue(formatAmountInput(t))}
              keyboardType="numbers-and-punctuation"
              autoFocus
              selectTextOnFocus
              onBlur={() => {}}
            />
          </View>
          <View style={s.actions}>
            <Pressable onPress={onClose} style={s.secondary}>
              <Text style={[s.secondaryLabel, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={handleSave} disabled={isSaving} style={[s.primary, { backgroundColor: colors.primary }]}>
              {isSaving ? <Spinner color="#fff" /> : <Text style={s.primaryLabel}>Guardar</Text>}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
      </KeyboardPaddingView>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  sheet: { borderRadius: 22, padding: 22, gap: 14 },
  title: { fontSize: 19, fontFamily: FontFamily.bold, letterSpacing: -0.3 },
  body: { fontSize: 13.5, fontFamily: FontFamily.regular, lineHeight: 19 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  currency: { fontSize: 20, fontFamily: FontFamily.semiBold },
  input: { flex: 1, fontSize: 24, fontFamily: FontFamily.bold, padding: 0 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 4 },
  secondary: { paddingHorizontal: 12, paddingVertical: 10 },
  secondaryLabel: { fontSize: 15, fontFamily: FontFamily.medium },
  primary: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12, minWidth: 100, alignItems: 'center' },
  primaryLabel: { color: '#FFFFFF', fontSize: 15, fontFamily: FontFamily.semiBold },
});

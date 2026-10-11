import { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, ScrollView, StyleSheet } from 'react-native';

import { formatCurrency, parseYMD } from '@fiaka/shared';

import { Spinner } from '@/src/components/ui/Spinner';
import { AccountsService, type AccountBalance } from '@/src/services/accounts.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Toast } from '@/src/components/ui/Toast';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intFormatted = rawInt.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

function numberToInput(n: number): string {
  const [int, dec] = n.toFixed(2).split('.');
  const intFmt = (int ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec && dec !== '00' ? `${intFmt},${dec}` : intFmt;
}

function parseAmount(formatted: string): number {
  const n = Number(formatted.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/**
 * "Marcar resumen como pagado". No suma gasto (las compras y cuotas ya se
 * contaron): baja la deuda de la tarjeta y descuenta la plata de la cuenta con
 * la que se pagó. Por detrás se guarda como un movimiento entre cuentas propias.
 */
export function PayCardModal({
  card,
  sources,
  onClose,
  onPaid,
}: {
  card: AccountBalance | null;
  sources: AccountBalance[];
  onClose: () => void;
  onPaid: () => void;
}) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [monto, setMonto] = useState('');
  const [fromId, setFromId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!card) return;
    setMonto(card.a_pagar_proximo ? numberToInput(card.a_pagar_proximo) : '');
    // El resumen se paga casi siempre desde una cuenta bancaria.
    const banco = sources.find((a) => a.tipo === 'debito' || a.tipo === 'transferencia') ?? sources[0];
    setFromId(banco?.payment_method_id ?? null);
  }, [card?.payment_method_id]);

  async function handleSave() {
    if (!card || !user) return;
    const montoNum = parseAmount(monto);
    if (montoNum <= 0) { notifyError('Ingresá cuánto pagaste'); return; }
    if (!fromId) { notifyError('Elegí con qué cuenta lo pagaste'); return; }

    setIsSaving(true);
    try {
      await AccountsService.createTransfer(
        { from_payment_method_id: fromId, to_payment_method_id: card.payment_method_id, monto: montoNum, fecha: todayISO(), descripcion: 'Pago del resumen' },
        user.id,
      );
      notifySuccess(`Resumen de ${card.nombre} marcado como pagado`);
      onPaid();
      onClose();
    } catch {
      notifyError('No se pudo marcar como pagado');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal visible={!!card} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardPaddingView style={{ flex: 1, backgroundColor: colors.overlay }}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
          <Text style={[s.title, { color: colors.textPrimary }]}>Resumen de {card?.nombre}</Text>
          <Text style={[s.body, { color: colors.textSecondary }]}>
            {card?.proximo_vencimiento
              ? `Vence el ${parseYMD(card.proximo_vencimiento).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}. `
              : ''}
            Marcarlo como pagado no suma gasto: tus compras ya están contadas.
          </Text>

          <View style={[s.inputWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <Text style={[s.currency, { color: colors.textTertiary }]}>$</Text>
            <TextInput
              style={[s.input, { color: colors.textPrimary }]}
              value={monto}
              onChangeText={(t) => setMonto(formatAmountInput(t))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              onBlur={() => {}}
            />
          </View>

          <Text style={[s.label, { color: colors.textTertiary }]}>LO PAGASTE CON</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {sources.map((a) => {
              const active = a.payment_method_id === fromId;
              return (
                <Pressable
                  key={a.payment_method_id}
                  onPress={() => setFromId(a.payment_method_id)}
                  style={[s.chip, { borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : colors.surface }]}
                >
                  <Text style={[s.chipText, { color: active ? '#FFFFFF' : colors.textSecondary }]}>{a.nombre}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={s.actions}>
            <Pressable onPress={onClose} style={s.secondary}>
              <Text style={[s.secondaryLabel, { color: colors.textSecondary }]}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={handleSave} disabled={isSaving} style={[s.primary, { backgroundColor: colors.primary }]}>
              {isSaving ? <Spinner color="#fff" /> : <Text style={s.primaryLabel}>Marcar como pagado</Text>}
            </Pressable>
          </View>
          {card?.a_pagar_proximo ? (
            <Text style={[s.hint, { color: colors.textTertiary }]}>
              A pagar este resumen: {formatCurrency(card.a_pagar_proximo, 'ARS')}
            </Text>
          ) : null}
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
  label: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 0.8, marginBottom: -6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13.5, fontFamily: FontFamily.medium },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 4 },
  secondary: { paddingHorizontal: 12, paddingVertical: 10 },
  secondaryLabel: { fontSize: 15, fontFamily: FontFamily.medium },
  primary: { borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center' },
  primaryLabel: { color: '#FFFFFF', fontSize: 15, fontFamily: FontFamily.semiBold },
  hint: { fontSize: 12, fontFamily: FontFamily.regular, textAlign: 'right', marginTop: -6 },
});

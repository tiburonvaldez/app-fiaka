import { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency } from '@fiaka/shared';

import { AccountsService, type AccountBalance } from '@/src/services/accounts.service';
import { HouseholdService } from '@/src/services/household.service';
import { RecurringService } from '@/src/services/recurring.service';
import type { PendingItem } from '@/src/services/pending.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { DONUT_COLORS } from '@/src/components/ui/DonutChart';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Spinner } from '@/src/components/ui/Spinner';
import { Toast } from '@/src/components/ui/Toast';
import { haptic } from '@/src/utils/haptics';
import { notifyError, notifySuccess, notifySuccessAction } from '@/src/utils/notify';
import { handlePlanLimitError } from '@/src/utils/planLimit';

// Bloque de pendientes (prototipo aprobado el 2026-10-15): aparece centrado al
// abrir la app cuando hay algo nuevo, muestra un pendiente por vez y cada uno
// se resuelve ahí mismo o se deja para "Más tarde" (queda en la sección
// Pendientes del Inicio). La X deja todo para más tarde.

type Colors = ReturnType<typeof useTheme>['colors'];
type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Ícono y color de cada tipo de pendiente (los usan el bloque y la sección del Inicio). */
export function pendingVisual(kind: PendingItem['kind'], colors: Colors): { icon: IconName; color: string; bg: string } {
  if (kind === 'recurrent') return { icon: 'flash-outline', color: colors.warning, bg: colors.warningLight };
  if (kind === 'settlement') return { icon: 'swap-horizontal-outline', color: colors.primary, bg: colors.primaryLight };
  const color = (kind === 'card' ? DONUT_COLORS[4] : DONUT_COLORS[5]) ?? colors.primary;
  return { icon: kind === 'card' ? 'card-outline' : 'person-add-outline', color, bg: color + '1F' };
}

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

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function PendingDeck({
  items,
  onClose,
  onChanged,
}: {
  /** Los pendientes a mostrar, en orden; null = cerrado. */
  items: PendingItem[] | null;
  onClose: () => void;
  /** Se resolvió algo: recargar lo que dependa de eso (saldos, lista). */
  onChanged: () => void;
}) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<('done' | 'later')[]>([]);
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);

  const item = items?.[index] ?? null;
  const money = (n: number) => formatCurrency(n, 'ARS');

  useEffect(() => {
    if (!items) return;
    setIndex(0);
    setResults([]);
    AccountsService.getBalances()
      .then((all) => setAccounts(all.filter((a) => a.tipo !== 'credito')))
      .catch(() => setAccounts([]));
  }, [items]);

  useEffect(() => {
    if (!item) return;
    setAmountText(item.kind === 'recurrent' ? numberToInput(item.amount) : '');
    setAccountId((prev) => prev ?? accounts[0]?.payment_method_id ?? null);
  }, [item, accounts]);

  if (!items || !item) return null;
  const s = styles(colors);
  const visual = pendingVisual(item.kind, colors);
  const needsAccount = item.kind === 'settlement' || item.kind === 'card';

  function advance(result: 'done' | 'later') {
    if (!items) return;
    setResults((r) => { const next = [...r]; next[index] = result; return next; });
    if (index + 1 >= items.length) onClose();
    else setIndex(index + 1);
  }

  async function resolve(reject = false) {
    if (!item || !user) return;
    if (needsAccount && !accountId) { notifyError('Elegí una cuenta'); return; }
    setBusy(true);
    try {
      if (item.kind === 'recurrent') {
        const monto = item.variable ? Number(amountText.replace(/\./g, '').replace(',', '.')) : item.amount;
        if (!Number.isFinite(monto) || monto <= 0) { notifyError('Ingresá un monto válido'); return; }
        await RecurringService.confirmOccurrence(item.occurrence.id, monto);
        const occId = item.occurrence.id;
        notifySuccessAction(`${item.title} confirmado — ${money(monto)}`, 'Deshacer', async () => {
          try { await RecurringService.undoOccurrence(occId); onChanged(); } catch { notifyError('No se pudo deshacer'); }
        });
      } else if (item.kind === 'settlement') {
        await HouseholdService.completeSettlement(item.settlement.id, accountId!);
        notifySuccess('Listo, quedó en tu cuenta');
      } else if (item.kind === 'card') {
        await AccountsService.createTransfer(
          { from_payment_method_id: accountId!, to_payment_method_id: item.card.payment_method_id, monto: item.amount, fecha: todayISO(), descripcion: 'Pago del resumen' },
          user.id,
        );
        notifySuccess(`${item.card.nombre} pagada`);
      } else if (reject) {
        await HouseholdService.rejectMember(item.householdId, item.userId);
        notifySuccess(`Rechazaste a ${item.name}`);
      } else {
        await HouseholdService.approveMember(item.householdId, item.userId);
        notifySuccess(`${item.name} ya es parte del hogar`);
      }
      await haptic.success();
      onChanged();
      advance('done');
    } catch (e) {
      if (handlePlanLimitError(e)) return;
      notifyError(e instanceof Error ? e.message : 'No se pudo completar');
    } finally {
      setBusy(false);
    }
  }

  const primary = item.kind === 'recurrent' ? `Confirmar ${item.variable ? `$ ${amountText || '0'}` : money(item.amount)}`
    : item.kind === 'settlement' ? 'Listo'
    : item.kind === 'card' ? 'Ya la pagué'
    : 'Aceptar';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardPaddingView style={[s.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[s.card, { backgroundColor: colors.surface }]} accessibilityViewIsModal>
          <View style={s.top}>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={s.segments}>
                {items.map((p, i) => (
                  <View
                    key={p.key}
                    style={[s.segment, {
                      backgroundColor: results[i] === 'done' ? colors.primary
                        : results[i] === 'later' ? colors.warning
                        : i === index ? colors.textPrimary : colors.border,
                    }]}
                  />
                ))}
              </View>
              <Text style={[s.overline, { color: colors.textSecondary }]}>
                {items.length === 1 ? 'PENDIENTE' : `PENDIENTE ${index + 1} DE ${items.length}`}
              </Text>
            </View>
            <Pressable onPress={onClose} style={[s.close, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel="Cerrar: dejar todo para más tarde">
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={s.body}>
            <View style={[s.icon, { backgroundColor: visual.bg }]}>
              <Ionicons name={visual.icon} size={24} color={visual.color} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={[s.kindLabel, { color: visual.color }]}>{item.overline}</Text>
              <Text style={[s.title, { color: colors.textPrimary }]}>{item.title}</Text>
              <Text style={[s.sub, { color: colors.textSecondary }]}>{item.sub}</Text>
            </View>
          </View>

          {item.kind === 'recurrent' && item.variable && (
            <View style={{ gap: 6 }}>
              <Text style={[s.overline, { color: colors.textSecondary }]}>MONTO DE ESTE MES</Text>
              <View style={[s.amountWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={[s.currency, { color: colors.textTertiary }]}>$</Text>
                <TextInput
                  value={amountText}
                  onChangeText={(t) => setAmountText(formatAmountInput(t))}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  style={[s.amountInput, { color: colors.textPrimary }]}
                  onBlur={() => {}}
                />
              </View>
              <Text style={[s.hint, { color: colors.textSecondary }]}>Sugerido: lo que pagaste la última vez.</Text>
            </View>
          )}

          {item.kind === 'card' && (
            <View style={[s.amountBox, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[s.sub, { color: colors.textSecondary }]}>A pagar</Text>
              <Text style={[s.amountBig, { color: colors.textPrimary }]}>{money(item.amount)}</Text>
            </View>
          )}

          {needsAccount && (
            <View style={{ gap: 8 }}>
              <Text style={[s.overline, { color: colors.textSecondary }]}>
                {item.kind === 'settlement' && !item.iPaid ? '¿EN QUÉ CUENTA ENTRÓ?' : '¿DE QUÉ CUENTA SALIÓ?'}
              </Text>
              <View style={s.chips}>
                {accounts.map((a) => {
                  const on = a.payment_method_id === accountId;
                  return (
                    <Pressable
                      key={a.payment_method_id}
                      onPress={() => setAccountId(a.payment_method_id)}
                      style={[s.chip, on ? { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primaryLight } : { borderColor: colors.border, backgroundColor: colors.surface }]}
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[s.chipName, { color: on ? colors.primary : colors.textPrimary }]}>{a.nombre}</Text>
                      <Text style={[s.hint, { color: colors.textSecondary }]}>{money(a.saldo ?? 0)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          <View style={s.actions}>
            <Pressable onPress={() => advance('later')} disabled={busy} style={({ pressed }) => [s.later, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}>
              <Text style={[s.laterLabel, { color: colors.textPrimary }]}>Más tarde</Text>
            </Pressable>
            <Pressable onPress={() => resolve()} disabled={busy} style={({ pressed }) => [s.primary, { backgroundColor: colors.primary }, (pressed || busy) && { opacity: 0.85 }]}>
              {busy ? <Spinner color="#FFFFFF" /> : <Text style={s.primaryLabel} numberOfLines={1}>{primary}</Text>}
            </Pressable>
          </View>
          {item.kind === 'join' && (
            <Pressable onPress={() => resolve(true)} disabled={busy} style={s.reject} hitSlop={8}>
              <Text style={[s.rejectLabel, { color: colors.error }]}>Rechazar</Text>
            </Pressable>
          )}
        </View>
      </KeyboardPaddingView>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

const styles = (colors: Colors) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', paddingHorizontal: 16 },
    card: { borderRadius: 18, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, gap: 16 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    segments: { flexDirection: 'row', gap: 4 },
    segment: { flex: 1, height: 4, borderRadius: 2 },
    overline: { fontSize: 11.5, fontFamily: FontFamily.semiBold, letterSpacing: 1.1 },
    close: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    body: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
    icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    kindLabel: { fontSize: 11.5, fontFamily: FontFamily.semiBold, letterSpacing: 1.1 },
    title: { fontSize: 22, lineHeight: 27, fontFamily: FontFamily.bold, letterSpacing: -0.4 },
    sub: { fontSize: 14, lineHeight: 20, fontFamily: FontFamily.regular },
    hint: { fontSize: 12.5, fontFamily: FontFamily.regular },
    amountWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 54, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
    currency: { fontSize: 20, fontFamily: FontFamily.semiBold },
    amountInput: { flex: 1, fontSize: 24, fontFamily: FontFamily.bold, padding: 0 },
    amountBox: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
    amountBig: { fontSize: 24, fontFamily: FontFamily.bold },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { flexGrow: 1, minWidth: '45%', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
    chipName: { fontSize: 14.5, fontFamily: FontFamily.semiBold },
    actions: { flexDirection: 'row', gap: 10 },
    later: { flex: 1, height: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
    laterLabel: { fontSize: 15, fontFamily: FontFamily.medium },
    primary: { flex: 1.6, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
    primaryLabel: { color: '#FFFFFF', fontSize: 15.5, fontFamily: FontFamily.semiBold },
    reject: { alignSelf: 'center', marginTop: -6, padding: 6 },
    rejectLabel: { fontSize: 14, fontFamily: FontFamily.semiBold },
  });

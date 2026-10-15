import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Modal, TextInput, Share, Image } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  formatCurrency,
  parseYMD,
  resolveCategoryIcon,
  iconContrastColor,
  HOUSEHOLD_KINDS,
  type HouseholdKind,
} from '@fiaka/shared';

import { HouseholdService, type Settlement } from '@/src/services/household.service';
import { TransactionsService } from '@/src/services/transactions.service';
import { BudgetService, type BudgetRow } from '@/src/services/budget.service';
import { GoalService, type GoalRow } from '@/src/services/goal.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';
import { UserAvatar } from '@/src/components/ui/UserAvatar';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Spinner } from '@/src/components/ui/Spinner';
import { Toast } from '@/src/components/ui/Toast';
import { DONUT_COLORS } from '@/src/components/ui/DonutChart';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { haptic } from '@/src/utils/haptics';
import { pickSquarePhoto } from '@/src/utils/pickPhoto';
import { householdBalance, type HouseholdBalance } from '@/src/utils/householdBalance';
import { SettleModal, type SettleRequest } from './SettleModal';

// Hogar rediseñado (prototipo aprobado el 2026-10-15): un resumen del hogar
// con lo de TODOS los miembros, en tres pestañas (Resumen · Gastos ·
// Miembros), y el tipo editable (Hogar, Departamento, Casa…). El balance se
// calcula con los gastos del mes, mitad y mitad (utils/householdBalance).

/** Cómo se nombra cada tipo en los textos de la pantalla. */
const KIND: Record<HouseholdKind, { label: string; lower: string; de: string; en: string }> = {
  hogar: { label: 'Hogar', lower: 'hogar', de: 'del hogar', en: 'en el hogar' },
  departamento: { label: 'Departamento', lower: 'departamento', de: 'del departamento', en: 'en el departamento' },
  casa: { label: 'Casa', lower: 'casa', de: 'de la casa', en: 'en la casa' },
  pareja: { label: 'Pareja', lower: 'pareja', de: 'de la pareja', en: 'en pareja' },
  familia: { label: 'Familia', lower: 'familia', de: 'de la familia', en: 'en la familia' },
  amigos: { label: 'Amigos', lower: 'grupo', de: 'del grupo', en: 'en el grupo' },
};

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MAX_CATEGORIES = 5;

type Tab = 'resumen' | 'gastos' | 'miembros';
type Confirm = { type: 'reject' | 'remove' | 'leave' | 'regen' | 'undoSettle'; id: string; label: string };

type Member = {
  id: string;
  user_id: string;
  rol: 'admin' | 'miembro';
  estado: string;
  joined_at: string;
  users: { id: string; nombre: string; avatar_url: string | null; email: string } | null;
};
type PendingMember = { id: string; user_id: string; users: { nombre: string; email: string } | null };
type HouseholdTx = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  user_id: string;
  users: { nombre: string; avatar_url: string | null } | null;
  categories: { nombre: string; icono: string; color: string } | null;
};

const firstName = (n: string | null | undefined) => (n ?? 'Miembro').trim().split(' ')[0] ?? 'Miembro';

function monthRange(offset: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${new Date(y, m, 0).getDate()}`, name: MONTHS[m - 1] ?? '', year: y };
}

export function HouseholdOverview() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold: hh, setCurrentHousehold, setHouseholdContext } = useHouseholdStore();

  const [tab, setTab] = useState<Tab>('resumen');
  const [monthOffset, setMonthOffset] = useState(0);
  const [filter, setFilter] = useState<string>('todos');

  const [members, setMembers] = useState<Member[]>([]);
  const [pending, setPending] = useState<PendingMember[]>([]);
  const [txs, setTxs] = useState<HouseholdTx[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // "Saldar": pagos del mes y los que esperan que YO elija mi cuenta.
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [mySettlePending, setMySettlePending] = useState<Settlement[]>([]);
  const [settle, setSettle] = useState<(SettleRequest & { otherId: string; settlementId?: string }) | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editKind, setEditKind] = useState<HouseholdKind>('hogar');
  const [isSaving, setIsSaving] = useState(false);

  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  const isAdmin = hh?.admin_user_id === user?.id;
  const kind = KIND[hh?.tipo ?? 'hogar'] ?? KIND.hogar;
  const month = monthRange(monthOffset);
  const money = (n: number) => formatCurrency(n, 'ARS');

  useEffect(() => {
    let alive = true;
    const path = hh?.foto_path;
    if (!path) { setPhotoUrl(null); return; }
    HouseholdService.getPhotoUrl(path).then((url) => { if (alive) setPhotoUrl(url); });
    return () => { alive = false; };
  }, [hh?.foto_path]);

  const load = useCallback(async () => {
    if (!hh || !user) return;
    const { from, to } = monthRange(monthOffset);
    try {
      const [mem, tx, bud, gol, pend, sets, mine] = await Promise.all([
        HouseholdService.getMembers(hh.id),
        TransactionsService.getHousehold(hh.id, { from, to }),
        BudgetService.getForHousehold(hh.id).catch(() => [] as BudgetRow[]),
        GoalService.getForHousehold(hh.id).catch(() => [] as GoalRow[]),
        isAdmin ? HouseholdService.getPendingMembers(hh.id) : Promise.resolve([]),
        HouseholdService.getSettlements(hh.id, from, from),
        HouseholdService.getPendingSettlements(hh.id, user.id),
      ]);
      // Admin primero, después por antigüedad: así cada uno conserva su color.
      const accepted = (mem as Member[])
        .filter((m) => m.estado === 'aceptado')
        .sort((a, b) => (a.rol === b.rol ? a.joined_at.localeCompare(b.joined_at) : a.rol === 'admin' ? -1 : 1));
      setMembers(accepted);
      setTxs(tx as HouseholdTx[]);
      setBudgets(bud);
      setGoals(gol);
      setPending(pend as PendingMember[]);
      setSettlements(sets);
      setMySettlePending(mine);
    } catch {
      notifyError('No se pudieron cargar los datos');
    } finally {
      setIsLoading(false);
    }
  }, [hh, user, isAdmin, monthOffset]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // ── Cuentas del mes (gastos en pesos de todos los miembros) ──────────────
  const data = useMemo(() => {
    const gastos = txs.filter((t) => t.tipo === 'egreso' && t.moneda === 'ARS');
    const total = gastos.reduce((a, t) => a + Number(t.monto), 0);
    const n = Math.max(members.length, 1);

    const people = members.map((m, i) => {
      const own = gastos.filter((t) => t.user_id === m.user_id);
      const spent = own.reduce((a, t) => a + Number(t.monto), 0);
      return {
        ...m,
        name: firstName(m.users?.nombre),
        isMe: m.user_id === user?.id,
        color: DONUT_COLORS[i % DONUT_COLORS.length] ?? colors.primary,
        spent,
        count: own.length,
        pct: total > 0 ? Math.round((spent / total) * 100) : 0,
        // Lo que le pagó a otros menos lo que recibió con "Saldar" (no es gasto).
        settled: settlements.reduce((a, x) => a + (x.from_user_id === m.user_id ? x.monto : x.to_user_id === m.user_id ? -x.monto : 0), 0),
      };
    });

    const byCat = new Map<string, { label: string; color: string; amount: number }>();
    for (const t of gastos) {
      const label = t.categories?.nombre ?? 'Sin categoría';
      const prev = byCat.get(label) ?? { label, color: t.categories?.color ?? colors.textTertiary, amount: 0 };
      prev.amount += Number(t.monto);
      byCat.set(label, prev);
    }
    const sorted = [...byCat.values()].sort((a, b) => b.amount - a.amount);
    const cats = sorted.length > MAX_CATEGORIES
      ? [...sorted.slice(0, MAX_CATEGORIES - 1), {
          label: 'Otras',
          color: colors.textTertiary,
          amount: sorted.slice(MAX_CATEGORIES - 1).reduce((a, c) => a + c.amount, 0),
        }]
      : sorted;

    return { gastos, total, people, cats, each: (monto: number) => Number(monto) / n };
  }, [txs, members, settlements, user?.id, colors.primary, colors.textTertiary]);

  const colorOf = (userId: string) => data.people.find((p) => p.user_id === userId)?.color ?? colors.textTertiary;

  const balance = useMemo(
    () => householdBalance(data.people.map((p) => ({ id: p.user_id, name: p.name, isMe: p.isMe, spent: p.spent, settled: p.settled })), month.name, money),
    [data, month.name],
  );
  const nameOf = (userId: string) => data.people.find((p) => p.user_id === userId)?.name ?? 'Un miembro';

  if (!hh || !user) return null;
  const s = styles(colors);

  // ── Acciones ──────────────────────────────────────────────────────────────
  function openEdit() {
    if (!hh) return;
    setEditName(hh.nombre);
    setEditDesc(hh.descripcion ?? '');
    setEditKind(hh.tipo ?? 'hogar');
    setEditing(true);
  }

  async function saveEdit() {
    if (!hh) return;
    if (!editName.trim()) { notifyError('Poné un nombre'); return; }
    setIsSaving(true);
    try {
      const updated = await HouseholdService.update(hh.id, { nombre: editName, descripcion: editDesc || null, tipo: editKind });
      setCurrentHousehold({ ...hh, ...updated });
      setEditing(false);
      notifySuccess('Cambios guardados');
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudieron guardar los cambios');
    } finally {
      setIsSaving(false);
    }
  }

  async function changePhoto() {
    if (!hh) return;
    const picked = await pickSquarePhoto();
    if (!picked) return;
    try {
      const path = await HouseholdService.uploadPhoto(hh.id, picked.uri, picked.mimeType);
      setCurrentHousehold({ ...hh, foto_path: path });
      setPhotoUrl(picked.uri);
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo subir la foto');
    }
  }

  async function shareCode() {
    if (!hh) return;
    await Share.share({
      message: `Te invito a "${hh.nombre}" en Fiaka. Abrí la app, entrá a Hogar → "Unirme con código" y poné: ${hh.codigo_invitacion}`,
    });
  }

  function openSettle(debt: NonNullable<HouseholdBalance['debt']>) {
    if (!user) return;
    const iPaid = debt.fromId === user.id;
    setSettle({ mode: 'new', iPaid, amount: debt.amount, otherId: iPaid ? debt.toId : debt.fromId, otherName: iPaid ? debt.toName : debt.fromName });
  }

  async function confirmSettle(monto: number, paymentMethodId: string) {
    if (!hh || !settle) return;
    if (settle.mode === 'new') {
      await HouseholdService.settle({
        householdId: hh.id, otherUserId: settle.otherId, iPaid: settle.iPaid, monto, periodo: month.from, paymentMethodId,
      });
    } else {
      await HouseholdService.completeSettlement(settle.settlementId!, paymentMethodId);
    }
    await haptic.success();
    notifySuccess(settle.mode === 'new' ? 'Pago registrado' : 'Listo, quedó en tu cuenta');
    await load();
  }

  async function approve(userId: string) {
    if (!hh) return;
    try {
      await HouseholdService.approveMember(hh.id, userId);
      await haptic.success();
      await load();
    } catch {
      notifyError('No se pudo aceptar la solicitud');
    }
  }

  async function runConfirm() {
    if (!hh || !confirm) return;
    setIsConfirming(true);
    try {
      if (confirm.type === 'reject') await HouseholdService.rejectMember(hh.id, confirm.id);
      if (confirm.type === 'remove') await HouseholdService.removeMember(hh.id, confirm.id);
      if (confirm.type === 'regen') setCurrentHousehold(await HouseholdService.regenerateInviteCode(hh.id));
      if (confirm.type === 'undoSettle') await HouseholdService.undoSettlement(confirm.id);
      if (confirm.type === 'leave') {
        await HouseholdService.removeMember(hh.id, user!.id);
        setConfirm(null);
        setHouseholdContext(false);
        setCurrentHousehold(null);
        return;
      }
      setConfirm(null);
      await load();
    } catch {
      notifyError('No se pudo completar la acción');
    } finally {
      setIsConfirming(false);
    }
  }

  const visibles = filter === 'todos' ? data.gastos : data.gastos.filter((t) => t.user_id === filter);
  const visiblesTotal = visibles.reduce((a, t) => a + Number(t.monto), 0);
  const topBudget = monthOffset === 0 ? [...budgets].sort((a, b) => b.porcentaje - a.porcentaje)[0] : undefined;
  const topGoal = [...goals].sort((a, b) => b.porcentaje - a.porcentaje)[0];
  const since = parseYMD(hh.created_at.slice(0, 10));
  const names = data.people.map((p) => p.name);
  const namesLabel = names.length <= 2 ? names.join(' y ') : `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`;

  // ── Piezas ────────────────────────────────────────────────────────────────
  const txRow = (t: HouseholdTx, i: number) => {
    const color = t.categories?.color ?? colors.textTertiary;
    const who = data.people.find((p) => p.user_id === t.user_id);
    return (
      <Pressable
        key={t.id}
        onPress={() => router.push(`/transaction/${t.id}` as Parameters<typeof router.push>[0])}
        style={({ pressed }) => [s.txRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, pressed && { opacity: 0.6 }]}
      >
        <View style={[s.txIcon, { backgroundColor: color + '22' }]}>
          <Ionicons name={resolveCategoryIcon(t.categories?.icono ?? 'receipt-outline')} size={18} color={iconContrastColor(color)} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[s.txTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {t.descripcion || t.categories?.nombre || 'Gasto'}
          </Text>
          <View style={s.whoRow}>
            <View style={[s.whoDot, { backgroundColor: colorOf(t.user_id) }]} />
            <Text style={[s.small, { color: colors.textSecondary }]} numberOfLines={1}>
              {who?.isMe ? 'Pagaste vos' : `${who?.name ?? firstName(t.users?.nombre)} pagó`} · {parseYMD(t.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <Text style={[s.txAmount, { color: colors.textPrimary }]}>−{money(Number(t.monto))}</Text>
          {data.people.length > 1 && (
            <Text style={[s.small, { color: colors.textSecondary }]}>{money(data.each(t.monto))} c/u</Text>
          )}
        </View>
      </Pressable>
    );
  };

  const settleRow = (st: Settlement, i: number) => {
    const from = nameOf(st.from_user_id);
    const to = nameOf(st.to_user_id);
    const title = st.from_user_id === user.id ? `Le pagaste a ${to}` : st.to_user_id === user.id ? `${from} te pagó` : `${from} le pagó a ${to}`;
    // Quién todavía no eligió su cuenta (null = ya están las dos).
    const missingId = !st.from_payment_method_id ? st.from_user_id : !st.to_payment_method_id ? st.to_user_id : null;
    const status = !missingId ? 'no es gasto' : missingId === user.id ? 'falta que elijas tu cuenta' : `falta que ${nameOf(missingId)} elija su cuenta`;
    return (
      <Pressable
        key={st.id}
        onPress={() => setConfirm({ type: 'undoSettle', id: st.id, label: title })}
        style={({ pressed }) => [s.txRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }, pressed && { opacity: 0.6 }]}
        accessibilityHint="Tocá para deshacer el pago"
      >
        <View style={[s.txIcon, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="swap-horizontal-outline" size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[s.txTitle, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
          <Text style={[s.small, { color: colors.textSecondary }]} numberOfLines={1}>
            {parseYMD(st.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} · {status}
          </Text>
        </View>
        <Text style={[s.txAmount, { color: colors.primary }]}>{money(st.monto)}</Text>
      </Pressable>
    );
  };

  const visiblesSettle = filter === 'todos' ? settlements : settlements.filter((x) => x.from_user_id === filter || x.to_user_id === filter);

  const emptyGastos = (
    <View style={[s.card, { alignItems: 'center', gap: 8, paddingVertical: 28 }]}>
      <Ionicons name="receipt-outline" size={28} color={colors.textTertiary} />
      <Text style={[s.body, { color: colors.textSecondary, textAlign: 'center' }]}>
        Todavía no hay gastos {kind.de} en {month.name}.
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {/* Verde detrás de la barra de estado (el layout de tabs la reserva con padding). */}
      <View style={{ position: 'absolute', top: -insets.top - 40, left: 0, right: 0, height: insets.top + 41, backgroundColor: colors.brand }} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 }} overScrollMode="never">
        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <View style={[s.header, { backgroundColor: colors.brand }]}>
          <View style={s.headerTop}>
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={s.photo} />
            ) : (
              <View style={[s.photo, s.photoEmpty]}>
                <Ionicons name="home-outline" size={28} color="#FFFFFF" />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={s.kindLabel}>{kind.label.toUpperCase()}</Text>
              <Text style={s.hhName} numberOfLines={1}>{hh.nombre}</Text>
            </View>
            {isAdmin && (
              <Pressable onPress={openEdit} style={({ pressed }) => [s.editBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Editar">
                <Ionicons name="create-outline" size={22} color="#FFFFFF" />
              </Pressable>
            )}
          </View>

          <View style={s.membersRow}>
            <View style={{ flexDirection: 'row' }}>
              {data.people.slice(0, 3).map((p, i) => (
                <View key={p.id} style={[s.avatarRing, { borderColor: colors.brand, marginLeft: i === 0 ? 0 : -9 }]}>
                  <UserAvatar path={p.users?.avatar_url} name={p.name} size={28} radius={14} bg={p.color} letterColor="#FFFFFF" />
                </View>
              ))}
            </View>
            <Text style={s.membersText} numberOfLines={1}>
              {namesLabel} · desde {MONTHS[since.getMonth()]} {since.getFullYear()}
            </Text>
          </View>

          <View style={s.tabs} accessibilityRole="tablist">
            {(['resumen', 'gastos', 'miembros'] as const).map((t) => {
              const on = t === tab;
              return (
                <Pressable
                  key={t}
                  onPress={() => { if (!on) { haptic.light(); setTab(t); } }}
                  style={[s.tab, on && { backgroundColor: colors.background }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[s.tabLabel, { color: on ? colors.textPrimary : 'rgba(255,255,255,0.85)', fontFamily: on ? FontFamily.semiBold : FontFamily.medium }]}>
                    {t === 'resumen' ? 'Resumen' : t === 'gastos' ? 'Gastos' : 'Miembros'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {isLoading ? (
          <ScreenLoader />
        ) : (
          <View style={s.content}>
            {/* Pagos que esperan que elijas tu cuenta (los cargó el otro miembro). */}
            {mySettlePending.map((p) => {
              const iPaid = p.from_user_id === user.id;
              const other = nameOf(iPaid ? p.to_user_id : p.from_user_id);
              return (
                <View key={p.id} style={[s.balance, { backgroundColor: colors.warningLight }]}>
                  <View style={[s.balanceIcon, { backgroundColor: colors.surface }]}>
                    <Ionicons name="wallet-outline" size={20} color={colors.warning} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[s.bodyStrong, { color: colors.textPrimary }]}>
                      {iPaid ? `${other} marcó que le pagaste ${money(p.monto)}` : `${other} marcó que te pagó ${money(p.monto)}`}
                    </Text>
                    <Text style={[s.small, { color: colors.textSecondary }]}>{iPaid ? '¿De qué cuenta salió?' : '¿En qué cuenta entró?'}</Text>
                  </View>
                  <Pressable
                    onPress={() => setSettle({ mode: 'complete', iPaid, amount: p.monto, otherName: other, otherId: iPaid ? p.to_user_id : p.from_user_id, settlementId: p.id })}
                    style={({ pressed }) => [s.smallBtn, { borderColor: colors.warning, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={[s.smallBtnLabel, { color: colors.warning }]}>Elegir</Text>
                  </Pressable>
                </View>
              );
            })}

            {/* ── Resumen ─────────────────────────────────────────────── */}
            {tab === 'resumen' && (
              <>
                <View style={s.card}>
                  <Text style={[s.overline, { color: colors.textSecondary }]}>
                    GASTADO {kind.en.toUpperCase()} · {month.name.toUpperCase()}
                  </Text>
                  <View style={{ gap: 4 }}>
                    <Text style={[s.bigAmount, { color: colors.textPrimary }]}>{money(data.total)}</Text>
                    <Text style={[s.body, { color: colors.textSecondary }]}>
                      {data.gastos.length === 1 ? '1 gasto compartido' : `${data.gastos.length} gastos compartidos`}
                      {data.people.length > 1 ? ` entre ${data.people.length} personas` : ''}
                    </Text>
                  </View>
                  {data.total > 0 && data.people.length > 1 && (
                    <>
                      <View style={[s.divider, { backgroundColor: colors.border }]} />
                      <Text style={[s.cardTitle, { color: colors.textPrimary }]}>Quién puso cuánto</Text>
                      <View style={s.splitBar}>
                        {data.people.filter((p) => p.spent > 0).map((p) => (
                          <View key={p.id} style={{ flex: p.spent, backgroundColor: p.color }} />
                        ))}
                      </View>
                      <View style={{ gap: 10 }}>
                        {data.people.map((p) => (
                          <View key={p.id} style={s.legendRow}>
                            <View style={[s.square, { backgroundColor: p.color }]} />
                            <Text style={[s.body, { flex: 1, color: colors.textPrimary }]}>{p.name}{p.isMe ? ' (vos)' : ''}</Text>
                            <Text style={[s.bodyStrong, { color: colors.textPrimary }]}>{money(p.spent)}</Text>
                            <Text style={[s.pct, { color: colors.textSecondary }]}>{p.pct}%</Text>
                          </View>
                        ))}
                      </View>
                    </>
                  )}
                </View>

                {balance && (
                  <View style={[s.balance, { backgroundColor: colors.primaryLight }]}>
                    <View style={[s.balanceIcon, { backgroundColor: colors.surface }]}>
                      <Ionicons name="swap-horizontal-outline" size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[s.bodyStrong, { color: colors.textPrimary }]}>{balance.title}</Text>
                      <Text style={[s.small, { color: colors.textSecondary }]}>{balance.sub}</Text>
                    </View>
                    {balance.debt && (balance.debt.fromId === user.id || balance.debt.toId === user.id) && (
                      <Pressable
                        onPress={() => openSettle(balance.debt!)}
                        style={({ pressed }) => [s.smallBtn, { borderColor: colors.primary, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
                      >
                        <Text style={[s.smallBtnLabel, { color: colors.primary }]}>Saldar</Text>
                      </Pressable>
                    )}
                  </View>
                )}

                {data.cats.length > 0 && (
                  <View style={s.card}>
                    <View style={s.rowBetween}>
                      <Text style={[s.cardTitle, { color: colors.textPrimary }]}>En qué se fue</Text>
                      <Text style={[s.small, { color: colors.textSecondary }]}>{month.name[0]?.toUpperCase()}{month.name.slice(1)}</Text>
                    </View>
                    {data.cats.map((c) => {
                      const pct = data.total > 0 ? Math.round((c.amount / data.total) * 100) : 0;
                      return (
                        <View key={c.label} style={{ gap: 7 }}>
                          <View style={s.legendRow}>
                            <View style={[s.square, { backgroundColor: c.color }]} />
                            <Text style={[s.body, { flex: 1, color: colors.textPrimary }]} numberOfLines={1}>{c.label}</Text>
                            <Text style={[s.bodyStrong, { color: colors.textPrimary }]}>{money(c.amount)}</Text>
                            <Text style={[s.pct, { color: colors.textSecondary }]}>{pct}%</Text>
                          </View>
                          <View style={[s.track, { backgroundColor: colors.surfaceElevated }]}>
                            <View style={[s.fill, { width: `${pct}%`, backgroundColor: c.color }]} />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {(topBudget || topGoal) && (
                  <View style={s.miniRow}>
                    {topBudget && (
                      <Pressable onPress={() => router.push('/(tabs)/presupuestos' as Parameters<typeof router.push>[0])} style={[s.card, s.mini]}>
                        <Text style={[s.overline, { color: colors.textSecondary }]}>PRESUPUESTO</Text>
                        <Text style={[s.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>{topBudget.category.nombre}</Text>
                        <Text style={[s.miniPct, { color: topBudget.porcentaje >= 100 ? colors.error : topBudget.porcentaje >= 80 ? colors.warning : colors.primary }]}>
                          {Math.min(topBudget.porcentaje, 999)}%
                        </Text>
                        <View style={[s.track, { backgroundColor: colors.surfaceElevated }]}>
                          <View style={[s.fill, { width: `${Math.min(topBudget.porcentaje, 100)}%`, backgroundColor: topBudget.porcentaje >= 100 ? colors.error : topBudget.porcentaje >= 80 ? colors.warning : colors.primary }]} />
                        </View>
                        <Text style={[s.small, { color: colors.textSecondary }]} numberOfLines={1}>{money(topBudget.gastado)} de {money(topBudget.monto_limite)}</Text>
                      </Pressable>
                    )}
                    {topGoal && (
                      <Pressable onPress={() => router.push(`/savings/${topGoal.id}` as Parameters<typeof router.push>[0])} style={[s.card, s.mini]}>
                        <Text style={[s.overline, { color: colors.textSecondary }]}>OBJETIVO</Text>
                        <Text style={[s.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>{topGoal.nombre}</Text>
                        <Text style={[s.miniPct, { color: colors.primary }]}>{Math.min(topGoal.porcentaje, 100)}%</Text>
                        <View style={[s.track, { backgroundColor: colors.surfaceElevated }]}>
                          <View style={[s.fill, { width: `${Math.min(topGoal.porcentaje, 100)}%`, backgroundColor: colors.primary }]} />
                        </View>
                        <Text style={[s.small, { color: colors.textSecondary }]} numberOfLines={1}>{money(topGoal.ahorrado)} de {money(topGoal.monto_objetivo)}</Text>
                      </Pressable>
                    )}
                  </View>
                )}

                <View style={[s.rowBetween, { paddingHorizontal: 4 }]}>
                  <Text style={[s.cardTitle, { color: colors.textPrimary }]}>Últimos gastos</Text>
                  {data.gastos.length > 3 && (
                    <Pressable onPress={() => setTab('gastos')} hitSlop={10}>
                      <Text style={[s.link, { color: colors.primary }]}>Ver todos</Text>
                    </Pressable>
                  )}
                </View>
                {data.gastos.length === 0 ? emptyGastos : (
                  <View style={[s.card, s.listCard]}>{data.gastos.slice(0, 3).map(txRow)}</View>
                )}
              </>
            )}

            {/* ── Gastos ──────────────────────────────────────────────── */}
            {tab === 'gastos' && (
              <>
                <View style={s.monthRow}>
                  <Pressable onPress={() => setMonthOffset((o) => o - 1)} style={[s.squareBtn, { borderColor: colors.border, backgroundColor: colors.surface }]} accessibilityLabel="Mes anterior">
                    <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
                  </Pressable>
                  <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
                    <Text style={[s.cardTitle, { color: colors.textPrimary }]}>{month.name[0]?.toUpperCase()}{month.name.slice(1)} {month.year}</Text>
                    <Text style={[s.small, { color: colors.textSecondary }]}>
                      {visibles.length === 1 ? '1 gasto' : `${visibles.length} gastos`} · {money(visiblesTotal)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setMonthOffset((o) => Math.min(0, o + 1))}
                    disabled={monthOffset === 0}
                    style={[s.squareBtn, { borderColor: colors.border, backgroundColor: colors.surface }, monthOffset === 0 && { opacity: 0.35 }]}
                    accessibilityLabel="Mes siguiente"
                  >
                    <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
                  </Pressable>
                </View>

                {data.people.length > 1 && (
                  <View style={s.chips}>
                    {[{ key: 'todos', label: `Todos · ${data.gastos.length}` }, ...data.people.map((p) => ({ key: p.user_id, label: `${p.isMe ? 'Vos' : p.name} · ${p.count}` }))].map((f) => {
                      const on = f.key === filter;
                      return (
                        <Pressable
                          key={f.key}
                          onPress={() => setFilter(f.key)}
                          style={[s.chip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primaryLight : colors.surface }]}
                          accessibilityState={{ selected: on }}
                        >
                          <Text style={[s.chipLabel, { color: on ? colors.primary : colors.textSecondary }]}>{f.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {visibles.length === 0 ? emptyGastos : <View style={[s.card, s.listCard]}>{visibles.map(txRow)}</View>}

                {visiblesSettle.length > 0 && (
                  <>
                    <Text style={[s.overline, { color: colors.textSecondary, paddingHorizontal: 4 }]}>PAGOS ENTRE USTEDES</Text>
                    <View style={[s.card, s.listCard]}>{visiblesSettle.map(settleRow)}</View>
                  </>
                )}

                <Pressable
                  onPress={() => router.push('/transaction/new?compartida=true' as Parameters<typeof router.push>[0])}
                  style={({ pressed }) => [s.primaryBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
                >
                  <Ionicons name="add" size={20} color="#FFFFFF" />
                  <Text style={s.primaryLabel}>Agregar gasto compartido</Text>
                </Pressable>
              </>
            )}

            {/* ── Miembros ────────────────────────────────────────────── */}
            {tab === 'miembros' && (
              <>
                {data.people.map((p) => (
                  <View key={p.id} style={s.card}>
                    <View style={s.memberTop}>
                      <UserAvatar path={p.users?.avatar_url} name={p.name} size={52} radius={26} bg={p.color} letterColor="#FFFFFF" />
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <Text style={[s.memberName, { color: colors.textPrimary }]} numberOfLines={1}>{p.users?.nombre ?? p.name}</Text>
                          <View style={[s.badge, { backgroundColor: p.rol === 'admin' ? colors.primaryLight : colors.surfaceElevated }]}>
                            <Text style={[s.badgeText, { color: p.rol === 'admin' ? colors.primary : colors.textSecondary }]}>
                              {p.rol === 'admin' ? 'Admin' : 'Miembro'}{p.isMe ? ' · vos' : ''}
                            </Text>
                          </View>
                        </View>
                        <Text style={[s.small, { color: colors.textSecondary }]}>
                          {p.rol === 'admin' ? 'Lo creó' : 'Se unió'} el {parseYMD(p.joined_at.slice(0, 10)).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}
                        </Text>
                      </View>
                      {isAdmin && !p.isMe && (
                        <Pressable onPress={() => setConfirm({ type: 'remove', id: p.user_id, label: p.name })} hitSlop={10}>
                          <Text style={[s.link, { color: colors.error }]}>Quitar</Text>
                        </Pressable>
                      )}
                    </View>
                    <View style={[s.stats, { borderTopColor: colors.border }]}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[s.small, { color: colors.textSecondary }]}>Puso en {month.name}</Text>
                        <Text style={[s.statValue, { color: colors.textPrimary }]}>{money(p.spent)}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[s.small, { color: colors.textSecondary }]}>Gastos que cargó</Text>
                        <Text style={[s.statValue, { color: colors.textPrimary }]}>{p.count}</Text>
                      </View>
                    </View>
                  </View>
                ))}

                {isAdmin && pending.length > 0 && (
                  <View style={[s.card, { backgroundColor: colors.warningLight, borderColor: colors.warningLight }]}>
                    <Text style={[s.overline, { color: colors.warning }]}>QUIERE UNIRSE ({pending.length})</Text>
                    {pending.map((pm) => (
                      <View key={pm.id} style={s.memberTop}>
                        <UserAvatar path={null} name={pm.users?.nombre ?? '?'} size={40} radius={20} bg={colors.surface} letterColor={colors.warning} />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={[s.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>{pm.users?.nombre ?? 'Alguien'}</Text>
                          <Text style={[s.small, { color: colors.textSecondary }]} numberOfLines={1}>{pm.users?.email}</Text>
                        </View>
                        <Pressable onPress={() => approve(pm.user_id)} style={[s.roundBtn, { backgroundColor: colors.primary }]} accessibilityLabel={`Aceptar a ${pm.users?.nombre ?? 'la persona'}`}>
                          <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                        </Pressable>
                        <Pressable onPress={() => setConfirm({ type: 'reject', id: pm.user_id, label: pm.users?.nombre ?? '' })} style={[s.roundBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} accessibilityLabel={`Rechazar a ${pm.users?.nombre ?? 'la persona'}`}>
                          <Ionicons name="close" size={20} color={colors.error} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}

                <View style={s.card}>
                  <Text style={[s.overline, { color: colors.textSecondary }]}>INVITAR A ALGUIEN</Text>
                  <Text style={[s.code, { color: colors.textPrimary }]}>{hh.codigo_invitacion}</Text>
                  <Text style={[s.body, { color: colors.textSecondary }]}>
                    Pasale este código: lo pone en Hogar → “Unirme con código”{isAdmin ? ' y vos lo aceptás acá.' : ' y el admin lo acepta.'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Pressable onPress={shareCode} style={({ pressed }) => [s.primaryBtn, { flex: 1, height: 46, backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}>
                      <Ionicons name="share-outline" size={18} color="#FFFFFF" />
                      <Text style={s.primaryLabel}>Compartir</Text>
                    </Pressable>
                    {isAdmin && (
                      <Pressable onPress={() => setConfirm({ type: 'regen', id: hh.id, label: '' })} style={({ pressed }) => [s.outlineBtn, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}>
                        <Text style={[s.outlineLabel, { color: colors.textPrimary }]}>Nuevo código</Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                {!isAdmin && (
                  <Pressable onPress={() => setConfirm({ type: 'leave', id: user.id, label: '' })} style={{ alignSelf: 'center', padding: 10 }}>
                    <Text style={[s.link, { color: colors.error }]}>Salir {kind.de}</Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* ── Editar (solo admin) ──────────────────────────────────────── */}
      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <KeyboardPaddingView style={[s.overlay, { backgroundColor: colors.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={() => setEditing(false)} accessibilityLabel="Cerrar" />
          <ScrollView style={[s.sheet, { backgroundColor: colors.surface }]} contentContainerStyle={{ gap: 18, paddingBottom: 28 + insets.bottom }} keyboardShouldPersistTaps="handled">
            <View style={[s.grabber, { backgroundColor: colors.border }]} />
            <Text style={[s.sheetTitle, { color: colors.textPrimary }]}>Editar {KIND[editKind].lower}</Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {photoUrl ? (
                <Image source={{ uri: photoUrl }} style={s.editPhoto} />
              ) : (
                <View style={[s.editPhoto, { backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="camera-outline" size={26} color={colors.primary} />
                </View>
              )}
              <Pressable onPress={changePhoto} style={({ pressed }) => [s.outlineBtn, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}>
                <Text style={[s.outlineLabel, { color: colors.textPrimary }]}>{photoUrl ? 'Cambiar foto' : 'Agregar foto'}</Text>
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[s.overline, { color: colors.textSecondary }]}>NOMBRE</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                maxLength={100}
                style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                onBlur={() => {}}
              />
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[s.overline, { color: colors.textSecondary }]}>¿QUÉ ES?</Text>
              <View style={s.kindGrid}>
                {HOUSEHOLD_KINDS.map((k) => {
                  const on = k === editKind;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setEditKind(k)}
                      style={[s.kindBtn, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.surface }]}
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[s.kindText, { color: on ? '#FFFFFF' : colors.textPrimary }]}>{KIND[k].label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[s.small, { color: colors.textSecondary }]}>
                Así se va a nombrar acá: “Gastado {KIND[editKind].en}”, “Salir {KIND[editKind].de}”.
              </Text>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[s.overline, { color: colors.textSecondary }]}>DESCRIPCIÓN (OPCIONAL)</Text>
              <TextInput
                value={editDesc}
                onChangeText={setEditDesc}
                maxLength={280}
                placeholder="Ej: el depto de Palermo"
                placeholderTextColor={colors.textTertiary}
                style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                onBlur={() => {}}
              />
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable onPress={() => setEditing(false)} style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
                <Text style={[s.outlineLabel, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={saveEdit} disabled={isSaving} style={({ pressed }) => [s.primaryBtn, { flex: 1, backgroundColor: colors.primary }, (pressed || isSaving) && { opacity: 0.85 }]}>
                {isSaving ? <Spinner color="#FFFFFF" /> : <Text style={s.primaryLabel}>Guardar</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      <ConfirmDialog
        visible={!!confirm}
        title={
          confirm?.type === 'reject' ? 'Rechazar solicitud'
            : confirm?.type === 'remove' ? `Quitar a ${confirm.label}`
            : confirm?.type === 'regen' ? 'Nuevo código'
            : confirm?.type === 'undoSettle' ? 'Deshacer pago'
            : `Salir ${kind.de}`
        }
        message={
          confirm?.type === 'reject' ? `¿Rechazar a ${confirm.label || 'esta persona'}?`
            : confirm?.type === 'remove' ? `Deja de ver los gastos ${kind.de}. Sus gastos ya cargados quedan.`
            : confirm?.type === 'regen' ? 'El código actual deja de funcionar. Los que ya están adentro siguen igual.'
            : confirm?.type === 'undoSettle' ? `"${confirm.label}". La plata vuelve a las cuentas de los dos.`
            : `Dejás de ver los gastos ${kind.de}. Para volver, te tienen que invitar de nuevo.`
        }
        confirmLabel={confirm?.type === 'regen' ? 'Generar' : confirm?.type === 'leave' ? 'Salir' : confirm?.type === 'reject' ? 'Rechazar' : confirm?.type === 'undoSettle' ? 'Deshacer' : 'Quitar'}
        destructive={confirm?.type !== 'regen'}
        loading={isConfirming}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />

      <SettleModal request={settle} onClose={() => setSettle(null)} onConfirm={confirmSettle} />
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    // 48 arriba, como el resto de las pantallas de (tabs) (el layout ya suma la barra de estado).
    header: { paddingTop: Spacing[12], paddingHorizontal: 20, gap: 16 },
    headerTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    photo: { width: 60, height: 60, borderRadius: 18 },
    photoEmpty: { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)', alignItems: 'center', justifyContent: 'center' },
    kindLabel: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.4, color: 'rgba(255,255,255,0.8)' },
    hhName: { fontSize: 28, lineHeight: 33, fontFamily: FontFamily.bold, letterSpacing: -0.5, color: '#FFFFFF' },
    editBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
    membersRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatarRing: { borderWidth: 2, borderRadius: 16 },
    membersText: { flex: 1, fontSize: 13.5, fontFamily: FontFamily.regular, color: 'rgba(255,255,255,0.85)' },
    tabs: { flexDirection: 'row', gap: 4, marginHorizontal: -6 },
    tab: { flex: 1, height: 46, borderTopLeftRadius: 14, borderTopRightRadius: 14, alignItems: 'center', justifyContent: 'center' },
    tabLabel: { fontSize: 15 },

    content: { paddingHorizontal: 16, paddingTop: 20, gap: 16 },
    card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 20, gap: 14 },
    listCard: { paddingVertical: 4, paddingHorizontal: 16, gap: 0 },
    overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
    cardTitle: { fontSize: 16, fontFamily: FontFamily.semiBold },
    bigAmount: { fontSize: 38, lineHeight: 44, fontFamily: FontFamily.bold, letterSpacing: -1 },
    body: { fontSize: 14, lineHeight: 20, fontFamily: FontFamily.regular },
    bodyStrong: { fontSize: 15, lineHeight: 20, fontFamily: FontFamily.semiBold },
    small: { fontSize: 12.5, lineHeight: 17, fontFamily: FontFamily.regular },
    pct: { width: 42, textAlign: 'right', fontSize: 14, fontFamily: FontFamily.regular },
    link: { fontSize: 14, fontFamily: FontFamily.semiBold },
    divider: { height: 1 },
    splitBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    square: { width: 10, height: 10, borderRadius: 3 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    track: { height: 6, borderRadius: 3, overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3 },

    balance: { borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
    smallBtn: { height: 40, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    smallBtnLabel: { fontSize: 14, fontFamily: FontFamily.semiBold },
    balanceIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

    miniRow: { flexDirection: 'row', gap: 12 },
    mini: { flex: 1, padding: 16, gap: 8 },
    miniPct: { fontSize: 26, fontFamily: FontFamily.bold },

    txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    txIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    txTitle: { fontSize: 15, fontFamily: FontFamily.medium },
    txAmount: { fontSize: 15, fontFamily: FontFamily.semiBold },
    whoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    whoDot: { width: 8, height: 8, borderRadius: 4 },

    monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    squareBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 9 },
    chipLabel: { fontSize: 14, fontFamily: FontFamily.medium },

    primaryBtn: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryLabel: { color: '#FFFFFF', fontSize: 16, fontFamily: FontFamily.semiBold },
    outlineBtn: { height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    outlineLabel: { fontSize: 15, fontFamily: FontFamily.medium },

    memberTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    memberName: { fontSize: 17, fontFamily: FontFamily.semiBold, flexShrink: 1 },
    badge: { borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 11.5, fontFamily: FontFamily.semiBold },
    stats: { flexDirection: 'row', gap: 12, paddingTop: 14, borderTopWidth: 1 },
    statValue: { fontSize: 18, fontFamily: FontFamily.bold },
    roundBtn: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    code: { fontSize: 32, fontFamily: FontFamily.bold, letterSpacing: 7 },

    overlay: { flex: 1, justifyContent: 'flex-end' },
    sheet: { flexGrow: 0, maxHeight: '88%', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12 },
    grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
    sheetTitle: { fontSize: 20, fontFamily: FontFamily.bold, letterSpacing: -0.3 },
    editPhoto: { width: 64, height: 64, borderRadius: 18 },
    input: { height: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, fontFamily: FontFamily.regular },
    kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kindBtn: { width: '31.5%', height: 46, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    kindText: { fontSize: 14, fontFamily: FontFamily.medium },
  });

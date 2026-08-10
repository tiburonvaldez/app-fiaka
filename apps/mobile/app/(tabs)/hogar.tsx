import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  Share,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

import { formatCurrency, parseYMD } from '@fiaka/shared';
import type { Debt, Household } from '@fiaka/shared';

import { HouseholdService } from '@/src/services/household.service';
import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError, notifyInfo } from '@/src/utils/notify';

// Tipografía de esta pantalla, un escalón más grande que el resto de la
// app a pedido — HT en vez de tocar el token compartido, que se usa en
// ~20 pantallas más. BaseT es el alias para evitar la auto-referencia de
// HT.x = bump(HT.x) que rompería si leyéramos el token compartido por su
// nombre original acá abajo.
const BaseT = Typography;
function bump(t: { fontSize: number; lineHeight: number }, delta: number) {
  const fontSize = t.fontSize + delta;
  return { ...t, fontSize, lineHeight: (t.lineHeight / t.fontSize) * fontSize };
}
const HT = {
  headingLarge: bump(BaseT.headingLarge, 3),
  headingMedium: bump(BaseT.headingMedium, 3),
  headingSmall: bump(BaseT.headingSmall, 2),
  bodyMedium: bump(BaseT.bodyMedium, 2),
  bodySmall: bump(BaseT.bodySmall, 2),
  label: bump(BaseT.label, 2),
  caption: bump(BaseT.caption, 2),
  amountSmall: bump(BaseT.amountSmall, 3),
};

type Member = {
  id: string;
  user_id: string;
  rol: 'admin' | 'miembro';
  estado: string;
  users: { id: string; nombre: string; avatar_url: string | null; email: string } | null;
};

type PendingMember = {
  id: string;
  user_id: string;
  users: { nombre: string; email: string } | null;
};

type HouseholdTx = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  fecha: string;
  users: { nombre: string } | null;
};

type DebtWithUsers = Debt & {
  deudor: { nombre: string };
  acreedor: { nombre: string };
};

export default function HogarScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold, setCurrentHousehold } = useHouseholdStore();

  const [members, setMembers] = useState<Member[]>([]);
  const [debts, setDebts] = useState<DebtWithUsers[]>([]);
  const [householdTxs, setHouseholdTxs] = useState<HouseholdTx[]>([]);
  const [pendingMembers, setPendingMembers] = useState<PendingMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Join modal
  const [showJoin, setShowJoin] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  // Confirm dialog (reject / remove member)
  const [confirmAction, setConfirmAction] = useState<{ type: 'reject' | 'remove'; id: string; label: string } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);

  const isAdmin = currentHousehold?.admin_user_id === user?.id;

  const loadData = useCallback(async () => {
    if (!currentHousehold) {
      setIsLoading(false);
      return;
    }
    try {
      const promises: Promise<unknown>[] = [
        HouseholdService.getMembers(currentHousehold.id),
        HouseholdService.getDebts(currentHousehold.id),
        TransactionsService.getHousehold(currentHousehold.id, {}),
      ];
      if (isAdmin) promises.push(HouseholdService.getPendingMembers(currentHousehold.id));

      const [membersData, debtsData, txsData, pendingData] = await Promise.all(promises);
      setMembers((membersData as Member[]).filter((m) => m.estado === 'aceptado'));
      setDebts(debtsData as DebtWithUsers[]);
      setHouseholdTxs(txsData as HouseholdTx[]);
      if (pendingData) setPendingMembers(pendingData as PendingMember[]);
    } catch {
      notifyError('No se pudieron cargar los datos del hogar');
    } finally {
      setIsLoading(false);
    }
  }, [currentHousehold, isAdmin]);

  useEffect(() => {
    setIsLoading(true);
    loadData();
  }, [loadData]);

  async function handleCreate() {
    if (!createName.trim() || !user) return;
    setIsCreating(true);
    try {
      const household = await HouseholdService.create({ nombre: createName.trim() }, user.id);
      setCurrentHousehold(household as Household);
      setShowCreate(false);
      setCreateName('');
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo crear el hogar');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleJoin() {
    if (!joinCode.trim() || !user) return;
    setIsJoining(true);
    try {
      await HouseholdService.joinByCode(joinCode.trim().toUpperCase(), user.id);
      setShowJoin(false);
      setJoinCode('');
      notifyInfo('Solicitud enviada — el admin del hogar debe aprobarte antes de que puedas acceder');
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'Código inválido');
    } finally {
      setIsJoining(false);
    }
  }

  async function handleShareCode() {
    if (!currentHousehold) return;
    await Share.share({
      message: `Unite a mi hogar "${currentHousehold.nombre}" en Fiaka con el código: ${currentHousehold.codigo_invitacion}`,
    });
  }

  async function handleApprove(userId: string) {
    if (!currentHousehold) return;
    try {
      await HouseholdService.approveMember(currentHousehold.id, userId);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await loadData();
    } catch {
      notifyError('No se pudo aprobar el miembro');
    }
  }

  function handleReject(userId: string) {
    setConfirmAction({ type: 'reject', id: userId, label: '' });
  }

  function handleRemoveMember(memberId: string, memberName: string) {
    setConfirmAction({ type: 'remove', id: memberId, label: memberName });
  }

  async function runConfirmAction() {
    if (!currentHousehold || !confirmAction) return;
    setIsConfirmLoading(true);
    try {
      if (confirmAction.type === 'reject') {
        await HouseholdService.rejectMember(currentHousehold.id, confirmAction.id);
      } else {
        await HouseholdService.removeMember(currentHousehold.id, confirmAction.id);
      }
      await loadData();
      setConfirmAction(null);
    } catch {
      notifyError(confirmAction.type === 'reject' ? 'No se pudo rechazar al miembro' : 'No se pudo expulsar al miembro');
    } finally {
      setIsConfirmLoading(false);
    }
  }

  async function handleMarkDebtPaid(debtId: string) {
    try {
      await HouseholdService.markDebtPaid(debtId);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await loadData();
    } catch {
      notifyError('No se pudo marcar la deuda como saldada');
    }
  }

  const s = styles(colors);

  // ── Sin hogar ──────────────────────────────────────────────
  if (!currentHousehold) {
    return (
      <View style={s.container}>
        <View style={s.emptyState}>
          <Ionicons name="home-outline" size={56} color={colors.textTertiary} />
          <Text style={[HT.headingLarge, { color: colors.textPrimary, textAlign: 'center' }]}>
            Sin hogar todavía
          </Text>
          <Text style={[HT.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
            Creá un hogar o unite con el código de invitación de alguien
          </Text>
          <View style={s.emptyActions}>
            <Pressable
              style={[s.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={() => setShowCreate(true)}
            >
              <Text style={[HT.headingSmall, { color: '#fff' }]}>+ Crear hogar</Text>
            </Pressable>
            <Pressable
              style={[s.emptyBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}
              onPress={() => setShowJoin(true)}
            >
              <Text style={[HT.headingSmall, { color: colors.textPrimary }]}>Unirme con código</Text>
            </Pressable>
          </View>
        </View>

        {/* Modal crear */}
        <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
              <Text style={[HT.headingMedium, { color: colors.textPrimary, marginBottom: Spacing[4] }]}>
                Crear hogar
              </Text>
              <TextInput
                style={[s.modalInput, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                placeholder="Nombre del hogar (ej: Casa Rodríguez)"
                placeholderTextColor={colors.textTertiary}
                value={createName}
                onChangeText={setCreateName}
                autoFocus
            onBlur={() => {}}
              />
              <View style={s.modalActions}>
                <Pressable style={[s.modalBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={() => setShowCreate(false)}>
                  <Text style={[HT.label, { color: colors.textSecondary }]}>Cancelar</Text>
                </Pressable>
                <Pressable
                  style={[s.modalBtn, { backgroundColor: colors.primary }, (!createName.trim() || isCreating) && { opacity: 0.6 }]}
                  onPress={handleCreate}
                  disabled={!createName.trim() || isCreating}
                >
                  {isCreating
                    ? <Spinner color="#fff" />
                    : <Text style={[HT.label, { color: '#fff' }]}>Crear</Text>}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal unirse */}
        <Modal visible={showJoin} transparent animationType="slide" onRequestClose={() => setShowJoin(false)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
              <Text style={[HT.headingMedium, { color: colors.textPrimary, marginBottom: Spacing[2] }]}>
                Unirme con código
              </Text>
              <Text style={[HT.bodySmall, { color: colors.textSecondary, marginBottom: Spacing[4] }]}>
                Pedile el código de invitación al admin del hogar
              </Text>
              <TextInput
                style={[s.modalInput, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                placeholder="Código (ej: AB12CD)"
                placeholderTextColor={colors.textTertiary}
                value={joinCode}
                onChangeText={(t) => setJoinCode(t.toUpperCase())}
                autoCapitalize="characters"
                autoFocus
                onBlur={() => {}}
              />
              <View style={s.modalActions}>
                <Pressable style={[s.modalBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={() => setShowJoin(false)}>
                  <Text style={[HT.label, { color: colors.textSecondary }]}>Cancelar</Text>
                </Pressable>
                <Pressable
                  style={[s.modalBtn, { backgroundColor: colors.primary }, (!joinCode.trim() || isJoining) && { opacity: 0.6 }]}
                  onPress={handleJoin}
                  disabled={!joinCode.trim() || isJoining}
                >
                  {isJoining
                    ? <Spinner color="#fff" />
                    : <Text style={[HT.label, { color: '#fff' }]}>Enviar solicitud</Text>}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // ── Con hogar ──────────────────────────────────────────────
  if (isLoading) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Spinner color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
    >
      {/* Tarjeta del hogar */}
      <View style={[s.householdCard, { backgroundColor: colors.primary }]}>
        <Text style={[HT.caption, { color: 'rgba(255,255,255,0.75)' }]}>Mi hogar</Text>
        <Text style={[HT.headingLarge, { color: '#fff', marginTop: 2 }]}>
          {currentHousehold.nombre}
        </Text>
        <View style={s.codeRow}>
          <View>
            <Text style={[HT.caption, { color: 'rgba(255,255,255,0.6)' }]}>Código de invitación</Text>
            <Text style={[HT.headingSmall, { color: '#fff', letterSpacing: 2 }]}>
              {currentHousehold.codigo_invitacion}
            </Text>
          </View>
          <Pressable style={s.shareBtn} onPress={handleShareCode}>
            <Text style={[HT.label, { color: '#fff' }]}>Compartir</Text>
          </Pressable>
        </View>
      </View>

      {/* Solicitudes pendientes (solo admin) */}
      {isAdmin && pendingMembers.length > 0 && (
        <View style={s.section}>
          <Text style={[HT.headingSmall, { color: colors.textPrimary }]}>
            Solicitudes pendientes ({pendingMembers.length})
          </Text>
          {pendingMembers.map((pm) => (
            <View key={pm.id} style={[s.memberRow, { backgroundColor: colors.warningLight }]}>
              <View style={[s.avatar, { backgroundColor: colors.warning + '40' }]}>
                <Text style={[HT.headingSmall, { color: colors.warning }]}>
                  {(pm.users?.nombre ?? '?').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[HT.bodyMedium, { color: colors.textPrimary }]}>
                  {pm.users?.nombre ?? 'Desconocido'}
                </Text>
                <Text style={[HT.caption, { color: colors.textSecondary }]}>
                  {pm.users?.email}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: Spacing[2] }}>
                <Pressable
                  style={[s.actionBtn, { backgroundColor: colors.successLight }]}
                  onPress={() => handleApprove(pm.user_id)}
                >
                  <Ionicons name="checkmark" size={16} color={colors.success} />
                </Pressable>
                <Pressable
                  style={[s.actionBtn, { backgroundColor: colors.errorLight }]}
                  onPress={() => handleReject(pm.user_id)}
                >
                  <Ionicons name="close" size={16} color={colors.error} />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Miembros */}
      <View style={s.section}>
        <Text style={[HT.headingSmall, { color: colors.textPrimary }]}>
          Miembros ({members.length})
        </Text>
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          {members.map((member, i) => {
            const isMe = member.user_id === user?.id;
            const isAdminMember = member.rol === 'admin';
            const nombre = member.users?.nombre ?? 'Desconocido';
            const isLast = i === members.length - 1;
            return (
              <View
                key={member.id}
                style={[
                  s.memberCard,
                  !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border },
                ]}
              >
                <View style={[s.avatar, { backgroundColor: isAdminMember ? colors.primaryLight : colors.surfaceElevated }]}>
                  <Text style={[HT.headingSmall, { color: isAdminMember ? colors.primary : colors.textSecondary }]}>
                    {nombre.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing[2] }}>
                    <Text style={[HT.bodyMedium, { color: colors.textPrimary }]}>
                      {nombre}{isMe ? ' (vos)' : ''}
                    </Text>
                    {isAdminMember && (
                      <View style={[s.rolBadge, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[HT.caption, { color: colors.primary }]}>Admin</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[HT.caption, { color: colors.textTertiary }]}>
                    {member.users?.email}
                  </Text>
                </View>
                {isAdmin && !isMe && (
                  <Pressable onPress={() => handleRemoveMember(member.user_id, nombre)}>
                    <Text style={[HT.caption, { color: colors.error }]}>Expulsar</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Deudas */}
      {debts.length > 0 && (
        <View style={s.section}>
          <Text style={[HT.headingSmall, { color: colors.textPrimary }]}>
            Deudas entre miembros
          </Text>
          {debts.map((debt) => {
            const isInvolved = debt.deudor_user_id === user?.id || debt.acreedor_user_id === user?.id;
            return (
              <View key={debt.id} style={[s.debtCard, { backgroundColor: colors.surface }]}>
                <View style={s.debtInfo}>
                  <Text style={[HT.bodyMedium, { color: colors.textPrimary }]}>
                    <Text style={{ fontWeight: '700' }}>{debt.deudor.nombre}</Text>
                    {' le debe a '}
                    <Text style={{ fontWeight: '700' }}>{debt.acreedor.nombre}</Text>
                  </Text>
                  <Text style={[HT.amountSmall, { color: colors.expense }]}>
                    {formatCurrency(debt.monto, debt.moneda)}
                  </Text>
                </View>
                {isInvolved && (
                  <Pressable
                    style={[s.actionBtn, { backgroundColor: colors.successLight, paddingHorizontal: Spacing[3], flexDirection: 'row', gap: 4, width: 'auto' }]}
                    onPress={() => handleMarkDebtPaid(debt.id)}
                  >
                    <Ionicons name="checkmark" size={14} color={colors.success} />
                    <Text style={[HT.label, { color: colors.success }]}>Saldar</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Gastos del hogar */}
      <View style={s.section}>
        <View style={s.sectionHeader}>
          <Text style={[HT.headingSmall, { color: colors.textPrimary }]}>
            Gastos del hogar
          </Text>
          <Pressable
            onPress={() => router.push('/transaction/new?compartida=true' as Parameters<typeof router.push>[0])}
          >
            <Text style={[HT.label, { color: colors.primary }]}>+ Agregar</Text>
          </Pressable>
        </View>

        {householdTxs.length === 0 ? (
          <View style={[s.emptyInline, { backgroundColor: colors.surface }]}>
            <Ionicons name="list-outline" size={32} color={colors.textSecondary} />
            <Text style={[HT.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
              Sin gastos del hogar todavía
            </Text>
          </View>
        ) : (
          householdTxs.slice(0, 10).map((t) => (
            <Pressable
              key={t.id}
              style={[s.txRow, { backgroundColor: colors.surface }]}
              onPress={() => router.push(`/transaction/${t.id}` as Parameters<typeof router.push>[0])}
              activeOpacity={0.7}
            >
              <View style={[s.txIcon, { backgroundColor: t.tipo === 'ingreso' ? colors.incomeLight : colors.expenseLight }]}>
                <Ionicons name="home-outline" size={18} color={t.tipo === 'ingreso' ? colors.income : colors.expense} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[HT.bodyMedium, { color: colors.textPrimary }]} numberOfLines={1}>
                  {t.descripcion ?? 'Sin descripción'}
                </Text>
                <Text style={[HT.caption, { color: colors.textSecondary }]}>
                  {t.users?.nombre ?? 'Desconocido'} · {parseYMD(t.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                </Text>
              </View>
              <Text style={[HT.amountSmall, { color: t.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                {t.tipo === 'egreso' ? '-' : '+'}{formatCurrency(t.monto, t.moneda as Parameters<typeof formatCurrency>[1])}
              </Text>
            </Pressable>
          ))
        )}
      </View>

      <ConfirmDialog
        visible={!!confirmAction}
        title={confirmAction?.type === 'reject' ? 'Rechazar solicitud' : 'Expulsar miembro'}
        message={
          confirmAction?.type === 'reject'
            ? '¿Estás seguro?'
            : `¿Expulsar a ${confirmAction?.label} del hogar?`
        }
        confirmLabel={confirmAction?.type === 'reject' ? 'Rechazar' : 'Expulsar'}
        destructive
        loading={isConfirmLoading}
        onConfirm={runConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], paddingTop: Spacing[12], gap: Spacing[5], paddingBottom: 32 },

    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[4],
      padding: Spacing[6],
    },
    emptyActions: { width: '100%', gap: Spacing[3], marginTop: Spacing[2] },
    emptyBtn: {
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      alignItems: 'center',
    },

    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end',
    },
    modalCard: {
      borderTopLeftRadius: BorderRadius['2xl'],
      borderTopRightRadius: BorderRadius['2xl'],
      padding: Spacing[5],
      paddingBottom: Spacing[8],
      gap: Spacing[3],
    },
    modalInput: {
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      padding: Spacing[3],
      ...HT.bodyMedium,
    },
    modalActions: { flexDirection: 'row', gap: Spacing[3] },
    modalBtn: {
      flex: 1,
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },

    householdCard: {
      borderRadius: BorderRadius['2xl'],
      padding: Spacing[5],
      gap: Spacing[3],
      ...Shadow.lg,
    },
    codeRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      paddingTop: Spacing[2],
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.2)',
    },
    shareBtn: {
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
    },

    section: { gap: Spacing[3] },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },

    card: { borderRadius: BorderRadius.xl, overflow: 'hidden', ...Shadow.sm },
    memberCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[4],
      gap: Spacing[3],
    },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      ...Shadow.sm,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rolBadge: {
      paddingHorizontal: Spacing[2],
      paddingVertical: 2,
      borderRadius: BorderRadius.sm,
    },
    actionBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },

    debtCard: {
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      ...Shadow.sm,
    },
    debtInfo: { flex: 1, gap: Spacing[1] },

    emptyInline: {
      alignItems: 'center',
      padding: Spacing[5],
      borderRadius: BorderRadius.xl,
      gap: Spacing[2],
    },

    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[3],
      borderRadius: BorderRadius.lg,
      gap: Spacing[3],
      ...Shadow.sm,
    },
    txIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });


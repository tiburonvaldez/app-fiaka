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
  Image,
  Platform,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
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
import { UserAvatar } from '@/src/components/ui/UserAvatar';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { haptic } from '@/src/utils/haptics';
import { Toast } from '@/src/components/ui/Toast';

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
// 2026-10-06: se bajó un escalón ("muy grande"): de +2/+3 a +1 sobre la base.
const HT = {
  headingLarge: bump(BaseT.headingLarge, 1),
  headingMedium: bump(BaseT.headingMedium, 1),
  headingSmall: bump(BaseT.headingSmall, 1),
  bodyMedium: bump(BaseT.bodyMedium, 1),
  bodySmall: bump(BaseT.bodySmall, 1),
  label: bump(BaseT.label, 1),
  caption: bump(BaseT.caption, 1),
  amountSmall: bump(BaseT.amountSmall, 1),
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
  const [createDesc, setCreateDesc] = useState('');
  const [createPhoto, setCreatePhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Después de crear, el mismo modal pasa a "invitá a los tuyos".
  const [createdHousehold, setCreatedHousehold] = useState<Household | null>(null);

  // Foto del hogar (bucket privado → URL firmada)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  // Join modal
  const [showJoin, setShowJoin] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  // Confirm dialog (reject / remove member)
  const [confirmAction, setConfirmAction] = useState<{ type: 'reject' | 'remove'; id: string; label: string } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);

  const isAdmin = currentHousehold?.admin_user_id === user?.id;

  useEffect(() => {
    let cancelled = false;
    const path = currentHousehold?.foto_path;
    if (!path) { setPhotoUrl(null); return; }
    HouseholdService.getPhotoUrl(path).then((url) => { if (!cancelled) setPhotoUrl(url); });
    return () => { cancelled = true; };
  }, [currentHousehold?.foto_path]);

  async function pickPhoto(): Promise<{ uri: string; mimeType: string } | null> {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // Sin recorte en Android: ExpoCropImageActivity queda en blanco con edge-to-edge.
        allowsEditing: Platform.OS === 'ios',
        aspect: [1, 1],
        quality: 0.6,
      });
      if (result.canceled || !result.assets[0]) return null;
      const asset = result.assets[0];
      return { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' };
    } catch {
      notifyError('No se pudo abrir la galería');
      return null;
    }
  }

  // El admin puede cambiar la foto tocándola en la tarjeta del hogar.
  async function handleChangePhoto() {
    if (!currentHousehold || !isAdmin) return;
    const picked = await pickPhoto();
    if (!picked) return;
    try {
      const path = await HouseholdService.uploadPhoto(currentHousehold.id, picked.uri, picked.mimeType);
      setCurrentHousehold({ ...currentHousehold, foto_path: path });
      setPhotoUrl(picked.uri);
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo subir la foto');
    }
  }

  function inviteMessage(h: Pick<Household, 'nombre' | 'codigo_invitacion' | 'descripcion'>) {
    return `Te invito a mi hogar "${h.nombre}" en Fiaka${h.descripcion ? ` (${h.descripcion})` : ''}. ` +
      `Abrí la app, entrá a Hogar → "Unirme con código" y poné: ${h.codigo_invitacion}`;
  }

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
      let household = (await HouseholdService.create(
        { nombre: createName.trim(), descripcion: createDesc.trim() || null },
        user.id,
      )) as Household;
      if (createPhoto) {
        // Si la foto falla, el hogar ya está creado: se avisa y se sigue.
        try {
          const path = await HouseholdService.uploadPhoto(household.id, createPhoto.uri, createPhoto.mimeType);
          household = { ...household, foto_path: path };
        } catch (e) {
          notifyError(e instanceof Error ? e.message : 'El hogar se creó, pero no se pudo subir la foto');
        }
      }
      setCreatedHousehold(household);
      await haptic.success();
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo crear el hogar');
    } finally {
      setIsCreating(false);
    }
  }

  function closeCreate() {
    if (createdHousehold) setCurrentHousehold(createdHousehold);
    setShowCreate(false);
    setCreatedHousehold(null);
    setCreateName('');
    setCreateDesc('');
    setCreatePhoto(null);
  }

  async function handleShareInvite(h: Pick<Household, 'nombre' | 'codigo_invitacion' | 'descripcion'>) {
    await Share.share({ message: inviteMessage(h) });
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
    await Share.share({ message: inviteMessage(currentHousehold) });
  }

  async function handleApprove(userId: string) {
    if (!currentHousehold) return;
    try {
      await HouseholdService.approveMember(currentHousehold.id, userId);
      await haptic.success();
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
      await haptic.success();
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

        {/* Modal crear: foto + nombre + descripción → después, invitar */}
        <Modal visible={showCreate} transparent animationType="slide" onRequestClose={closeCreate}>
          <KeyboardPaddingView style={s.modalOverlay}>
            <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
              {createdHousehold ? (
                <>
                  <View style={s.createdHeader}>
                    {createPhoto ? (
                      <Image source={{ uri: createPhoto.uri }} style={s.photoLarge} />
                    ) : (
                      <View style={[s.photoLarge, s.photoPlaceholder, { backgroundColor: colors.primaryLight }]}>
                        <Ionicons name="home" size={30} color={colors.primary} />
                      </View>
                    )}
                    <Text style={[HT.headingMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
                      ¡Listo, creaste {createdHousehold.nombre}!
                    </Text>
                    <Text style={[HT.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                      Invitá a los que comparten gastos con vos. Cuando se unan con el código, los aprobás desde acá.
                    </Text>
                  </View>
                  <View style={[s.codeBox, { borderColor: colors.border, backgroundColor: colors.background }]}>
                    <Text style={[HT.caption, { color: colors.textTertiary }]}>Código de invitación</Text>
                    <Text style={[HT.headingMedium, { color: colors.textPrimary, letterSpacing: 4 }]}>
                      {createdHousehold.codigo_invitacion}
                    </Text>
                  </View>
                  <Pressable
                    style={[s.modalBtnFull, { backgroundColor: colors.primary }]}
                    onPress={() => handleShareInvite(createdHousehold)}
                  >
                    <Ionicons name="share-social-outline" size={18} color="#fff" />
                    <Text style={[HT.label, { color: '#fff' }]}>Enviar invitación</Text>
                  </Pressable>
                  <Pressable style={s.modalLinkBtn} onPress={closeCreate}>
                    <Text style={[HT.label, { color: colors.textSecondary }]}>Listo, después invito</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[HT.headingMedium, { color: colors.textPrimary, marginBottom: Spacing[2] }]}>
                    Crear hogar
                  </Text>

                  <Pressable
                    style={s.photoPicker}
                    onPress={async () => { const p = await pickPhoto(); if (p) setCreatePhoto(p); }}
                    accessibilityLabel="Elegir foto del hogar"
                  >
                    {createPhoto ? (
                      <Image source={{ uri: createPhoto.uri }} style={s.photoLarge} />
                    ) : (
                      <View style={[s.photoLarge, s.photoPlaceholder, { backgroundColor: colors.background, borderColor: colors.border }]}>
                        <Ionicons name="camera-outline" size={26} color={colors.textTertiary} />
                      </View>
                    )}
                    <Text style={[HT.caption, { color: colors.primary }]}>
                      {createPhoto ? 'Cambiar foto' : 'Agregar foto (opcional)'}
                    </Text>
                  </Pressable>

                  <TextInput
                    style={[s.modalInput, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                    placeholder="Nombre del hogar (ej: Casa Rodríguez)"
                    placeholderTextColor={colors.textTertiary}
                    value={createName}
                    onChangeText={setCreateName}
                    maxLength={100}
                    onBlur={() => {}}
                  />
                  <TextInput
                    style={[s.modalInput, s.modalInputMultiline, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                    placeholder="Descripción (opcional): quiénes son, qué comparten…"
                    placeholderTextColor={colors.textTertiary}
                    value={createDesc}
                    onChangeText={setCreateDesc}
                    multiline
                    maxLength={280}
                    onBlur={() => {}}
                  />
                  <View style={s.modalActions}>
                    <Pressable style={[s.modalBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={closeCreate}>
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
                </>
              )}
            </View>
          </KeyboardPaddingView>
          {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
          <Toast />
        </Modal>

        {/* Modal unirse */}
        <Modal visible={showJoin} transparent animationType="slide" onRequestClose={() => setShowJoin(false)}>
          <KeyboardPaddingView style={s.modalOverlay}>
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
          </KeyboardPaddingView>
          {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
          <Toast />
        </Modal>
      </View>
    );
  }

  // ── Con hogar ──────────────────────────────────────────────
  if (isLoading) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ScreenLoader />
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
        <View style={s.householdTop}>
          <Pressable onPress={handleChangePhoto} disabled={!isAdmin} accessibilityLabel="Foto del hogar">
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={s.photoSmall} />
            ) : (
              <View style={[s.photoSmall, s.photoPlaceholder, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                <Ionicons name={isAdmin ? 'camera-outline' : 'home'} size={22} color="#fff" />
              </View>
            )}
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[HT.caption, { color: 'rgba(255,255,255,0.75)' }]}>Mi hogar</Text>
            <Text style={[HT.headingLarge, { color: '#fff', marginTop: 2 }]} numberOfLines={2}>
              {currentHousehold.nombre}
            </Text>
          </View>
        </View>
        {currentHousehold.descripcion ? (
          <Text style={[HT.bodySmall, { color: 'rgba(255,255,255,0.85)' }]}>{currentHousehold.descripcion}</Text>
        ) : null}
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
                <UserAvatar
                  path={member.users?.avatar_url}
                  name={nombre}
                  size={40}
                  radius={20}
                  bg={isAdminMember ? colors.primaryLight : colors.surfaceElevated}
                  letterColor={isAdminMember ? colors.primary : colors.textSecondary}
                />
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
                {t.tipo === 'egreso' ? '−' : '+'}{formatCurrency(t.monto, t.moneda as Parameters<typeof formatCurrency>[1])}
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
    modalInputMultiline: { minHeight: 80, textAlignVertical: 'top' },
    modalBtnFull: {
      flexDirection: 'row',
      gap: Spacing[2],
      padding: Spacing[4],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalLinkBtn: { alignItems: 'center', padding: Spacing[2] },
    photoPicker: { alignItems: 'center', gap: Spacing[2], marginBottom: Spacing[2] },
    photoLarge: { width: 84, height: 84, borderRadius: 42 },
    photoSmall: { width: 52, height: 52, borderRadius: 26 },
    photoPlaceholder: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
    createdHeader: { alignItems: 'center', gap: Spacing[2] },
    codeBox: { borderWidth: 1, borderRadius: BorderRadius.lg, padding: Spacing[3], alignItems: 'center', gap: 2 },
    householdTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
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


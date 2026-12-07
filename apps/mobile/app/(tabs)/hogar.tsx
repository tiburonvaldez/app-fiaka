import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  Share,
  Image,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { Ionicons } from '@expo/vector-icons';

import type { Household } from '@fiaka/shared';

import { HouseholdService } from '@/src/services/household.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { openPlans, usePlan } from '@/src/hooks/usePlan';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError, notifyInfo } from '@/src/utils/notify';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { haptic } from '@/src/utils/haptics';
import { pickSquarePhoto } from '@/src/utils/pickPhoto';
import { Toast } from '@/src/components/ui/Toast';
import { HouseholdOverview } from '@/src/components/household/HouseholdOverview';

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

export default function HogarScreen() {
  const { colors } = useTheme();
  const { can } = usePlan();
  const { user } = useAuthStore();
  const { currentHousehold, setCurrentHousehold } = useHouseholdStore();

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createPhoto, setCreatePhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Después de crear, el mismo modal pasa a "invitá a los tuyos".
  const [createdHousehold, setCreatedHousehold] = useState<Household | null>(null);

  // Join modal
  const [showJoin, setShowJoin] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  function inviteMessage(h: Pick<Household, 'nombre' | 'codigo_invitacion' | 'descripcion'>) {
    return `Te invito a mi hogar "${h.nombre}" en Fiaka${h.descripcion ? ` (${h.descripcion})` : ''}. ` +
      `Abrí la app, entrá a Hogar → "Unirme con código" y poné: ${h.codigo_invitacion}`;
  }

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
              onPress={() => (can('hogar') ? setShowCreate(true) : openPlans({ motivo: 'hogar', pagina: 4 }))}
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
                    onPress={async () => { const p = await pickSquarePhoto(); if (p) setCreatePhoto(p); }}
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

  // ── Con hogar: resumen de todos los miembros (src/components/household) ──
  return <HouseholdOverview />;
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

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
    photoPlaceholder: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
    createdHeader: { alignItems: 'center', gap: Spacing[2] },
    codeBox: { borderWidth: 1, borderRadius: BorderRadius.lg, padding: Spacing[3], alignItems: 'center', gap: 2 },
    modalBtn: {
      flex: 1,
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },






  });


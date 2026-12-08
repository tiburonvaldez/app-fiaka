import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  Share,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Spinner } from '@/src/components/ui/Spinner';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { useRouter } from 'expo-router';

import { AuthService } from '@/src/services/auth.service';
import { useNotifications } from '@/src/hooks/useNotifications';
import { useBiometricToggle } from '@/src/hooks/useBiometricToggle';
import { UserAvatar } from '@/src/components/ui/UserAvatar';
import * as ImagePicker from 'expo-image-picker';
import { UserService } from '@/src/services/user.service';
import { AlertsService } from '@/src/services/alerts.service';
import { HouseholdService } from '@/src/services/household.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useTheme } from '@/src/hooks/useTheme';
import { openPlans, planLabel, usePlan } from '@/src/hooks/usePlan';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import type { Currency, User, NotificationsConfig } from '@fiaka/shared';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { AppSwitch } from '@/src/components/ui/AppSwitch';
import { Toast } from '@/src/components/ui/Toast';

/** Solo pesos por ahora (ver spec de cuentas en CLAUDE.md). */
const SHOW_CURRENCY_SETTING = false;

const CURRENCIES: Array<{ value: Currency; label: string; flag: string; symbol: string }> = [
  { value: 'ARS', label: 'Peso argentino',    flag: '🇦🇷', symbol: '$'   },
  { value: 'USD', label: 'Dólar',             flag: '🇺🇸', symbol: 'US$' },
  { value: 'BRL', label: 'Real brasileño',    flag: '🇧🇷', symbol: 'R$'  },
  { value: 'CLP', label: 'Peso chileno',      flag: '🇨🇱', symbol: 'CL$' },
  { value: 'COP', label: 'Peso colombiano',   flag: '🇨🇴', symbol: 'CO$' },
  { value: 'UYU', label: 'Peso uruguayo',     flag: '🇺🇾', symbol: '$U'  },
  { value: 'PEN', label: 'Sol peruano',       flag: '🇵🇪', symbol: 'S/'  },
  { value: 'GBP', label: 'Libra esterlina',   flag: '🇬🇧', symbol: '£'   },
];

type ThemeOption = 'system' | 'light' | 'dark';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const THEME_OPTIONS: { value: ThemeOption; label: string; icon: IconName; description: string }[] = [
  { value: 'system', label: 'Sistema', icon: 'settings-outline', description: 'Sigue la configuración del dispositivo' },
  { value: 'light', label: 'Claro', icon: 'sunny-outline', description: 'Siempre modo claro' },
  { value: 'dark', label: 'Oscuro', icon: 'moon-outline', description: 'Siempre modo oscuro' },
];

const NOTIFICATION_OPTIONS: {
  key: keyof NotificationsConfig;
  icon: IconName;
  label: string;
  description: string;
  /** Todavía no funciona (necesita el servidor de avisos): se muestra "Próximamente". */
  soon?: boolean;
}[] = [
  { key: 'recordatorio_diario', icon: 'alarm-outline', label: 'Recordatorio diario', description: 'A las 14 y a las 21, si todavía no cargaste nada ese día' },
  { key: 'egresos_recurrentes', icon: 'repeat-outline', label: 'Egresos recurrentes', description: 'El día que toca cada recurrente, a las 10' },
  { key: 'presupuesto_80', icon: 'flash-outline', label: 'Alerta al 80% del presupuesto', description: 'Cuando el gasto supera el 80% del límite' },
  { key: 'presupuesto_100', icon: 'warning-outline', label: 'Presupuesto superado', description: 'Cuando el gasto supera el límite mensual' },
  { key: 'gasto_compartido', icon: 'home-outline', label: 'Nuevo gasto compartido', description: 'Cuando un miembro del hogar registra un gasto', soon: true },
  { key: 'resumen_semanal', icon: 'stats-chart-outline', label: 'Informe semanal', description: 'Los lunes a las 8, si la semana tuvo movimientos' },
];

export default function PerfilScreen() {
  const { colors } = useTheme();
  const { plan } = usePlan();
  const router = useRouter();
  const { user, setUser } = useAuthStore();
  const { currentHousehold, setCurrentHousehold } = useHouseholdStore();
  const { colorScheme: savedScheme, setColorScheme } = useThemeStore();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const [showEditName, setShowEditName] = useState(false);
  const [editName, setEditName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  const [showCurrency, setShowCurrency] = useState(false);
  const [isSavingCurrency, setIsSavingCurrency] = useState(false);

  const [showPhoto, setShowPhoto] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const [showTheme, setShowTheme] = useState(false);
  const [pendingScheme, setPendingScheme] = useState(savedScheme);

  const [showNotif, setShowNotif] = useState(false);
  const { updateNotificationConfig } = useNotifications();


  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeleteStep1, setShowDeleteStep1] = useState(false);
  const [showDeleteStep2, setShowDeleteStep2] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const isAdmin = currentHousehold?.admin_user_id === user?.id;

  async function handleSaveName() {
    if (!editName.trim() || !user) return;
    setIsSavingName(true);
    try {
      const updated = await UserService.updateProfile(user.id, { nombre: editName.trim() });
      setUser(updated as User);
      setShowEditName(false);
    } catch {
      notifyError('No se pudo actualizar el nombre');
    } finally {
      setIsSavingName(false);
    }
  }

  async function handleSaveCurrency(currency: Currency) {
    if (!user) return;
    setIsSavingCurrency(true);
    try {
      const updated = await UserService.updateProfile(user.id, { moneda_preferida: currency });
      setUser(updated as User);
      setShowCurrency(false);
    } catch {
      notifyError('No se pudo actualizar la moneda');
    } finally {
      setIsSavingCurrency(false);
    }
  }

  const { toggle: handleToggleBiometrics } = useBiometricToggle();

  // ── Foto de perfil ──
  async function pickPhoto(source: 'library' | 'camera') {
    if (!user) return;
    setShowPhoto(false);
    try {
      const perm = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        notifyError(source === 'camera' ? 'Necesitamos permiso para usar la cámara' : 'Necesitamos permiso para ver tus fotos');
        return;
      }
      // Sin recorte en Android: la pantalla de recorte de expo-image-picker
      // (ExpoCropImageActivity) queda en blanco con edge-to-edge. El avatar
      // igual se muestra recortado al centro (resizeMode cover).
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: Platform.OS === 'ios',
        aspect: [1, 1],
        quality: 0.6,
      };
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setIsSavingPhoto(true);
      const updated = await UserService.uploadAvatar(user.id, asset.uri, asset.mimeType ?? 'image/jpeg');
      setUser(updated as User);
      notifySuccess('Foto de perfil actualizada');
    } catch (e) {
      notifyError(e instanceof Error && e.message.startsWith('La imagen') ? e.message : 'No se pudo subir la foto');
    } finally {
      setIsSavingPhoto(false);
    }
  }

  async function removePhoto() {
    if (!user) return;
    setShowPhoto(false);
    setIsSavingPhoto(true);
    try {
      const updated = await UserService.removeAvatar(user.id, user.avatar_url ?? null);
      setUser(updated as User);
    } catch {
      notifyError('No se pudo quitar la foto');
    } finally {
      setIsSavingPhoto(false);
    }
  }

  async function handleShareCode() {
    if (!currentHousehold) return;
    await Share.share({
      message: `Unite a mi hogar "${currentHousehold.nombre}" en Fiaka con el código: ${currentHousehold.codigo_invitacion}`,
    });
  }

  function handleRegenerateCode() {
    if (!currentHousehold) return;
    setShowRegenerateConfirm(true);
  }

  async function confirmRegenerateCode() {
    if (!currentHousehold) return;
    setIsRegenerating(true);
    try {
      const updated = await HouseholdService.regenerateInviteCode(currentHousehold.id);
      setCurrentHousehold(updated);
      setShowRegenerateConfirm(false);
    } catch {
      notifyError('No se pudo regenerar el código');
    } finally {
      setIsRegenerating(false);
    }
  }

  function handleLogout() {
    setShowLogoutConfirm(true);
  }

  async function confirmLogout() {
    setIsLoggingOut(true);
    try {
      await AuthService.signOut();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  }

  function handleDeleteAccount() {
    setShowDeleteStep1(true);
  }

  async function confirmDeleteAccount() {
    setIsDeletingAccount(true);
    try {
      await UserService.deleteAccount();
      setShowDeleteStep2(false);
      notifySuccess('Tu cuenta se eliminó');
    } catch {
      notifyError('No se pudo eliminar la cuenta');
    } finally {
      setIsDeletingAccount(false);
    }
  }

  const s = styles(colors);
  const currencyInfo = CURRENCIES.find((c) => c.value === user?.moneda_preferida);
  const currencyDisplay = currencyInfo ? `${currencyInfo.flag} ${currencyInfo.value}` : (user?.moneda_preferida ?? 'ARS');

  return (
    <>
      <ScrollView style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Tarjeta de perfil */}
        <View style={[s.profileCard, { backgroundColor: colors.primary }]}>
          <Pressable
            style={({ pressed }) => [s.avatarWrap, pressed && { opacity: 0.85 }]}
            onPress={() => setShowPhoto(true)}
            disabled={isSavingPhoto}
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto de perfil"
          >
            <UserAvatar path={user?.avatar_url} name={user?.nombre} size={84} radius={42} bg="rgba(255,255,255,0.25)" letterColor="#FFFFFF" />
            <View style={[s.cameraBadge, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
              {isSavingPhoto ? <Spinner size={14} color={colors.primary} /> : <Ionicons name="camera" size={14} color={colors.primary} />}
            </View>
          </Pressable>
          <Text style={[Typography.headingLarge, { color: '#fff', marginTop: Spacing[3] }]}>
            {user?.nombre}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 }}>
            {user?.email}
          </Text>
          {currentHousehold && (
            <View style={[s.householdBadge, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
              <Ionicons name="home-outline" size={13} color="#fff" />
              <Text style={{ fontSize: 12, color: '#fff', fontWeight: '600' }}>
                {currentHousehold.nombre}
              </Text>
            </View>
          )}
          <Pressable
            style={({ pressed }) => [s.editProfileBtn, pressed && { opacity: 0.75 }]}
            onPress={() => {
              setEditName(user?.nombre ?? '');
              setShowEditName(true);
            }}
          >
            <Text style={[Typography.label, { color: '#fff' }]}>Editar nombre</Text>
          </Pressable>
        </View>

        {/* MI CUENTA */}
        <SectionTitle label="MI CUENTA" colors={colors} />
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          <SettingRow
            icon="sparkles-outline"
            label="Tu plan"
            value={planLabel(plan)}
            onPress={() => openPlans()}
            colors={colors}
          />
          <SettingRow
            icon="notifications-outline"
            label="Notificaciones"
            onPress={() => setShowNotif(true)}
            colors={colors}
          />
          <SettingRow
            icon="color-palette-outline"
            label="Apariencia"
            value={THEME_OPTIONS.find((t) => t.value === savedScheme)?.label}
            onPress={() => { setPendingScheme(savedScheme); setShowTheme(true); }}
            colors={colors}
          />
          {/* "Moneda preferida" oculta (2026-10-09): por ahora Fiaka funciona
              solo en pesos; vuelve con el paquete de dólares. El modal y
              handleSaveCurrency quedan para entonces. */}
          {SHOW_CURRENCY_SETTING && (
            <SettingRow
              icon="cash-outline"
              label="Moneda preferida"
              value={currencyDisplay}
              onPress={() => setShowCurrency(true)}
              colors={colors}
            />
          )}
          <SettingRow
            icon="finger-print-outline"
            label="Bloqueo con huella"
            onPress={handleToggleBiometrics}
            colors={colors}
            isLast
            right={
              <AppSwitch
                value={user?.biometrico_activo ?? false}
                onValueChange={handleToggleBiometrics}
              />
            }
          />
        </View>

        {/* MI HOGAR */}
        {currentHousehold && (
          <>
            <SectionTitle label="MI HOGAR" colors={colors} />
            <View style={[s.group, { backgroundColor: colors.surface }]}>
              <SettingRow
                icon="clipboard-outline"
                label="Código de invitación"
                value={currentHousehold.codigo_invitacion}
                onPress={handleShareCode}
                colors={colors}
                rightLabel="Compartir"
              />
              {isAdmin && (
                <SettingRow
                  icon="sync-outline"
                  label="Regenerar código"
                  onPress={handleRegenerateCode}
                  colors={colors}
                  isLast
                  right={isRegenerating ? <Spinner size={18} color={colors.primary} /> : undefined}
                />
              )}
              {!isAdmin && (
                <SettingRow icon="ribbon-outline" label="Admin" value={currentHousehold.nombre} onPress={() => {}} colors={colors} isLast />
              )}
            </View>
          </>
        )}

        {/* MIS DATOS */}
        <SectionTitle label="MIS DATOS" colors={colors} />
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {/* "Sincronizar ahora" oculto: el modo sin conexión (WatermelonDB) quedó a
              medio hacer y el botón no hacía nada. Vuelve si se retoma el offline. */}
          <SettingRow icon="download-outline" label="Exportar datos" onPress={() => router.push('/export' as Parameters<typeof router.push>[0])} colors={colors} />
          <SettingRow icon="trash-outline" label="Papelera de transacciones" onPress={() => router.push('/(tabs)/papelera' as Parameters<typeof router.push>[0])} colors={colors} isLast />
        </View>

        {/* Cerrar sesión */}
        <Pressable
          style={({ pressed }) => [s.logoutBtn, { backgroundColor: colors.errorLight }, pressed && { opacity: 0.75 }]}
          onPress={handleLogout}
          disabled={isLoggingOut}
        >
          <Text style={[Typography.headingSmall, { color: colors.error }]}>
            {isLoggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </Text>
        </Pressable>

        <Pressable style={s.deleteAccount} onPress={handleDeleteAccount}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Eliminar cuenta</Text>
        </Pressable>
      </ScrollView>

      {/* Modal editar nombre */}
      <Modal visible={showEditName} transparent animationType="slide" onRequestClose={() => setShowEditName(false)}>
        <KeyboardPaddingView style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Editar nombre</Text>
            <TextInput
              style={[s.modalInput, { borderColor: colors.primary, color: colors.textPrimary, backgroundColor: colors.background }]}
              value={editName}
              onChangeText={setEditName}
              placeholder="Tu nombre"
              placeholderTextColor={colors.textTertiary}
              autoFocus
              maxLength={50}
              onBlur={() => {}}
            />
            <View style={s.modalActions}>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
                onPress={() => setShowEditName(false)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.primary }, (!editName.trim() || isSavingName) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
                onPress={handleSaveName}
                disabled={!editName.trim() || isSavingName}
              >
                {isSavingName
                  ? <Spinner color="#fff" size={18} />
                  : <Text style={[Typography.label, { color: '#fff' }]}>Guardar</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      {/* Modal moneda */}
      <Modal visible={showCurrency} transparent animationType="slide" onRequestClose={() => setShowCurrency(false)}>
        <KeyboardPaddingView style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Moneda preferida</Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Afecta cómo se muestran los montos en toda la app
            </Text>
            {CURRENCIES.map((c) => {
              const isSelected = user?.moneda_preferida === c.value;
              return (
                <Pressable
                  key={c.value}
                  style={({ pressed }) => [
                    s.currencyOption,
                    {
                      backgroundColor: isSelected ? colors.primaryLight : colors.background,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => handleSaveCurrency(c.value)}
                  disabled={isSavingCurrency}
                >
                  <Text style={{ fontSize: 22 }}>{c.flag}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: isSelected ? colors.primary : colors.textPrimary }]}>
                      {c.label}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>{c.value}  {c.symbol}</Text>
                  </View>
                  {isSavingCurrency && isSelected
                    ? <Spinner size={18} color={colors.primary} />
                    : isSelected && <Text style={{ color: colors.primary, fontSize: 18 }}>✓</Text>}
                </Pressable>
              );
            })}
            <View style={[s.modalActions, { marginTop: Spacing[2] }]}>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
                onPress={() => setShowCurrency(false)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      {/* Modal foto de perfil */}
      <Modal visible={showPhoto} transparent animationType="slide" onRequestClose={() => setShowPhoto(false)}>
        <Pressable style={s.modalOverlay} onPress={() => setShowPhoto(false)}>
          <Pressable style={[s.modalCard, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Foto de perfil</Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              La ven vos y los miembros de tu hogar
            </Text>
            {([
              { key: 'library', icon: 'images-outline', label: 'Elegir de la galería', onPress: () => pickPhoto('library') },
              { key: 'camera', icon: 'camera-outline', label: 'Sacar una foto', onPress: () => pickPhoto('camera') },
              ...(user?.avatar_url ? [{ key: 'remove', icon: 'trash-outline', label: 'Quitar foto', onPress: removePhoto }] : []),
            ] as { key: string; icon: IconName; label: string; onPress: () => void }[]).map((opt) => (
              <Pressable
                key={opt.key}
                onPress={opt.onPress}
                style={({ pressed }) => [s.currencyOption, { backgroundColor: colors.background, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
              >
                <Ionicons name={opt.icon} size={20} color={opt.key === 'remove' ? colors.error : colors.textSecondary} style={{ width: 32, textAlign: 'center' }} />
                <Text style={[Typography.bodyMedium, { color: opt.key === 'remove' ? colors.error : colors.textPrimary, flex: 1 }]}>{opt.label}</Text>
              </Pressable>
            ))}
            <View style={[s.modalActions, { marginTop: Spacing[2] }]}>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
                onPress={() => setShowPhoto(false)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      {/* Modal apariencia */}
      <Modal visible={showTheme} transparent animationType="slide" onRequestClose={() => setShowTheme(false)}>
        <KeyboardPaddingView style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Apariencia</Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Elegí cómo querés que se vea la app
            </Text>
            {THEME_OPTIONS.map((opt) => {
              const isSelected = pendingScheme === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  style={({ pressed }) => [
                    s.currencyOption,
                    {
                      backgroundColor: isSelected ? colors.primaryLight : colors.background,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.75 },
                  ]}
                  onPress={() => setPendingScheme(opt.value)}
                >
                  <Ionicons name={opt.icon} size={20} color={isSelected ? colors.primary : colors.textSecondary} style={{ width: 32, textAlign: 'center' }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: isSelected ? colors.primary : colors.textPrimary }]}>
                      {opt.label}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>{opt.description}</Text>
                  </View>
                  {isSelected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
            <View style={[s.modalActions, { marginTop: Spacing[2] }]}>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
                onPress={() => setShowTheme(false)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
                onPress={() => { setColorScheme(pendingScheme); setShowTheme(false); }}
              >
                <Text style={[Typography.label, { color: '#fff' }]}>Aceptar</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      {/* Modal notificaciones */}
      <Modal visible={showNotif} transparent animationType="slide" onRequestClose={() => setShowNotif(false)}>
        <KeyboardPaddingView style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>Notificaciones</Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Configurá qué alertas querés recibir
            </Text>

            {NOTIFICATION_OPTIONS.map((opt, i) => {
              // El recordatorio diario viene activado aunque la clave no exista todavía.
              const value = user?.notificaciones_config?.[opt.key] ?? (opt.key === 'recordatorio_diario');
              const isLast = i === NOTIFICATION_OPTIONS.length - 1;
              return (
                <View
                  key={opt.key}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: Spacing[3],
                    borderBottomWidth: isLast ? 0 : 1,
                    borderBottomColor: colors.border,
                    gap: Spacing[3],
                  }}
                >
                  <Ionicons name={opt.icon} size={18} color={colors.textSecondary} style={{ width: 28, textAlign: 'center' }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>{opt.label}</Text>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>{opt.description}</Text>
                  </View>
                  {opt.soon ? (
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>Próximamente</Text>
                  ) : (
                    <AppSwitch
                      value={value}
                      onValueChange={(v) => updateNotificationConfig(opt.key, v)}
                    />
                  )}
                </View>
              );
            })}

            <Pressable
              onPress={async () => {
                if (!(await AlertsService.sendExamples())) notifyError('Activá las notificaciones de Fiaka en los ajustes del celular');
              }}
              style={({ pressed }) => [{ paddingVertical: Spacing[2], alignSelf: 'center' }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Text style={[Typography.label, { color: colors.primary }]}>Enviarme un ejemplo de cada aviso</Text>
            </Pressable>

            <View style={[s.modalActions, { marginTop: Spacing[2] }]}>
              <Pressable
                style={({ pressed }) => [s.modalBtn, { backgroundColor: colors.primary }, pressed && { opacity: 0.85 }]}
                onPress={() => setShowNotif(false)}
              >
                <Text style={[Typography.label, { color: '#fff' }]}>Listo</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      <ConfirmDialog
        visible={showRegenerateConfirm}
        title="Regenerar código"
        message="El código actual dejará de funcionar. Los miembros ya aprobados no se verán afectados."
        confirmLabel="Regenerar"
        loading={isRegenerating}
        onConfirm={confirmRegenerateCode}
        onCancel={() => setShowRegenerateConfirm(false)}
      />

      <ConfirmDialog
        visible={showLogoutConfirm}
        title="Cerrar sesión"
        message="¿Estás seguro?"
        confirmLabel="Cerrar sesión"
        destructive
        loading={isLoggingOut}
        onConfirm={confirmLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />

      <ConfirmDialog
        visible={showDeleteStep1}
        title="Eliminar cuenta"
        message="Se borran para siempre tus movimientos, cuentas, presupuestos y recurrentes. Si administrás un hogar, pasa al miembro más antiguo; si no hay nadie más, se borra."
        confirmLabel="Eliminar cuenta"
        destructive
        onConfirm={() => { setShowDeleteStep1(false); setShowDeleteStep2(true); }}
        onCancel={() => setShowDeleteStep1(false)}
      />

      <ConfirmDialog
        visible={showDeleteStep2}
        title="Confirmar eliminación"
        message="¿Estás completamente seguro? No podrás recuperar tu cuenta."
        confirmLabel="Sí, eliminar"
        destructive
        loading={isDeletingAccount}
        onConfirm={confirmDeleteAccount}
        onCancel={() => setShowDeleteStep2(false)}
      />
    </>
  );
}

function SectionTitle({ label, colors }: { label: string; colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <Text style={{
      ...Typography.caption,
      color: colors.textTertiary,
      letterSpacing: 0.5,
      marginBottom: Spacing[2],
      marginTop: Spacing[4],
    }}>
      {label}
    </Text>
  );
}

function SettingRow({
  icon, label, value, onPress, colors, right, rightLabel, isLast,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  right?: React.ReactNode;
  rightLabel?: string;
  isLast?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [s_row(colors, isLast), pressed && { opacity: 0.7 }]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={20} color={colors.textSecondary} style={{ width: 28, textAlign: 'center' }} />
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>{label}</Text>
      {value && !rightLabel && (
        <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>{value}</Text>
      )}
      {rightLabel && (
        <Text style={[Typography.label, { color: colors.primary }]}>{rightLabel}</Text>
      )}
      {right ?? (!rightLabel && <Text style={{ color: colors.textTertiary, fontSize: 18 }}>›</Text>)}
    </Pressable>
  );
}

const s_row = (colors: ReturnType<typeof useTheme>['colors'], isLast?: boolean) => ({
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  padding: Spacing[4],
  gap: Spacing[3],
  borderBottomWidth: isLast ? 0 : 1,
  borderBottomColor: colors.border,
});

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], paddingTop: Spacing[12], paddingBottom: 48 },

    profileCard: {
      borderRadius: 20,
      padding: Spacing[5],
      alignItems: 'center',
      ...Shadow.lg,
    },
    avatarWrap: { width: 84, height: 84 },
    cameraBadge: {
      position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14,
      borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
    },
    avatarLarge: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: 'rgba(255,255,255,0.25)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontSize: 36, fontWeight: '800', color: '#FFFFFF' },
    householdBadge: {
      marginTop: Spacing[3],
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[1],
      borderRadius: 20,
    },
    editProfileBtn: {
      marginTop: Spacing[4],
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.5)',
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
      borderRadius: 20,
    },

    group: { borderRadius: 16, overflow: 'hidden', ...Shadow.sm },

    logoutBtn: {
      marginTop: Spacing[5],
      padding: Spacing[4],
      borderRadius: 16,
      alignItems: 'center',
    },
    deleteAccount: {
      alignItems: 'center',
      padding: Spacing[3],
      marginTop: Spacing[2],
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
      ...Typography.bodyMedium,
    },
    modalActions: { flexDirection: 'row', gap: Spacing[3] },
    // flex: 1 → SIEMPRE dentro de una fila (modalActions). Suelto en la tarjeta
    // (que es columna y sin alto fijo), en Android queda con alto 0 y desaparece.
    modalBtn: {
      flex: 1,
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },

    currencyOption: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[4],
      borderRadius: BorderRadius.lg,
      borderWidth: 1,
      gap: Spacing[3],
    },
  });

import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Share,
} from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { AuthService } from '@/src/services/auth.service';
import { HouseholdService } from '@/src/services/household.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useSettingsStore } from '@/src/stores/settings.store';
import { useTheme } from '@/src/hooks/useTheme';
import { openPlans, planLabel, usePlan } from '@/src/hooks/usePlan';
import { notifyError, notifySuccess } from '@/src/utils/notify';
import { useBiometricToggle } from '@/src/hooks/useBiometricToggle';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { UserAvatar } from '@/src/components/ui/UserAvatar';
import { AppSwitch } from '@/src/components/ui/AppSwitch';

export default function AjustesScreen() {
  const { colors, isDark } = useTheme();
  const { plan } = usePlan();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold, setCurrentHousehold } = useHouseholdStore();
  const isAdmin = currentHousehold?.admin_user_id === user?.id;
  const [showRegenerate, setShowRegenerate] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const { setColorScheme } = useThemeStore();
  const { hapticsEnabled, setHapticsEnabled } = useSettingsStore();
  const { enabled: biometricsEnabled, toggle: toggleBiometrics } = useBiometricToggle();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Nuevo link: invalida el código anterior (los que lo tengan ya no pueden entrar).
  async function confirmRegenerate() {
    if (!currentHousehold) return;
    setIsRegenerating(true);
    try {
      const updated = await HouseholdService.regenerateInviteCode(currentHousehold.id);
      setCurrentHousehold(updated);
      setShowRegenerate(false);
      notifySuccess('Listo: hay un código de invitación nuevo');
    } catch {
      notifyError('No se pudo generar el código nuevo');
    } finally {
      setIsRegenerating(false);
    }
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

  async function handleShareInviteCode() {
    if (!currentHousehold) return;
    await Share.share({
      message: `Unite a mi hogar "${currentHousehold.nombre}" en Fiaka con el código: ${currentHousehold.codigo_invitacion}`,
    });
  }

  const s = styles(colors);

  const settingRow = (icon: string, label: string, onPress: () => void, right?: React.ReactNode, isLast?: boolean) => (
    <Pressable style={({ pressed }) => [s.settingRow, isLast && { borderBottomWidth: 0 }, pressed && { opacity: 0.7 }]} onPress={onPress}>
      <View style={s.settingIconWrap}>
        <Ionicons name={icon as React.ComponentProps<typeof Ionicons>['name']} size={20} color={colors.textSecondary} />
      </View>
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>{label}</Text>
      {right ?? <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
    </Pressable>
  );

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Ajustes</Text>

      <View style={[s.profileCard, { backgroundColor: colors.surface }]}>
        <UserAvatar path={user?.avatar_url} name={user?.nombre} size={56} radius={28} bg={colors.primaryLight} letterColor={colors.primary} />
        <View>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
            {user?.nombre}
          </Text>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
            {user?.email}
          </Text>
        </View>
      </View>

      <View style={s.section}>
        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
          CUENTA
        </Text>
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {settingRow('sparkles-outline', 'Tu plan', () => openPlans(), (
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>{planLabel(plan)}</Text>
          ))}
          {settingRow('person-outline', 'Editar perfil', () => router.push('/perfil' as Parameters<typeof router.push>[0]))}
          {settingRow('pricetag-outline', 'Categorías', () => router.push('/categories' as Parameters<typeof router.push>[0]))}
          {settingRow('card-outline', 'Métodos de pago', () => router.push('/payment-methods' as Parameters<typeof router.push>[0]))}
          {settingRow('finger-print', 'Bloqueo con huella', toggleBiometrics, (
            <AppSwitch
              value={biometricsEnabled}
              onValueChange={toggleBiometrics}
            />
          ), true)}
        </View>
      </View>

      <View style={s.section}>
        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
          APARIENCIA
        </Text>
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {settingRow(isDark ? 'sunny-outline' : 'moon-outline', isDark ? 'Modo claro' : 'Modo oscuro', () =>
            setColorScheme(isDark ? 'light' : 'dark')
          )}
          {settingRow('pulse-outline', 'Vibraciones', () => setHapticsEnabled(!hapticsEnabled), (
            <AppSwitch
              value={hapticsEnabled}
              onValueChange={setHapticsEnabled}
            />
          ), true)}
        </View>
      </View>

      {currentHousehold && (
        <View style={s.section}>
          <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
            HOGAR
          </Text>
          <View style={[s.group, { backgroundColor: colors.surface }]}>
            {settingRow('copy-outline', 'Copiar código de invitación', handleShareInviteCode)}
            {settingRow('people-outline', 'Miembros del hogar', () => router.push('/(tabs)/hogar' as Parameters<typeof router.push>[0]), undefined, !isAdmin)}
            {/* Solo el admin puede regenerar el código (la base también lo exige). */}
            {isAdmin && settingRow('refresh-outline', 'Nuevo link de invitación', () => setShowRegenerate(true), undefined, true)}
          </View>
        </View>
      )}

      <View style={s.section}>
        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
          DATOS
        </Text>
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {settingRow('trash-outline', 'Papelera', () => router.push('/(tabs)/papelera' as Parameters<typeof router.push>[0]))}
          {settingRow('share-outline', 'Exportar datos', () => router.push('/export' as Parameters<typeof router.push>[0]), undefined, true)}
        </View>
      </View>

      <Pressable
        style={[s.logoutButton, { backgroundColor: colors.errorLight }]}
        onPress={() => setShowLogoutConfirm(true)}
        disabled={isLoggingOut}
      >
        <Text style={[Typography.headingSmall, { color: colors.error }]}>
          Cerrar sesión
        </Text>
      </Pressable>

      <ConfirmDialog
        visible={showRegenerate}
        title="Nuevo link de invitación"
        message="El código actual deja de funcionar: quien lo tenga ya no va a poder unirse. ¿Generar uno nuevo?"
        confirmLabel="Generar"
        loading={isRegenerating}
        onConfirm={confirmRegenerate}
        onCancel={() => setShowRegenerate(false)}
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
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], paddingTop: Spacing[12], gap: Spacing[4], paddingBottom: 40 },
    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
    },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    section: { gap: Spacing[2] },
    group: { borderRadius: BorderRadius.xl, overflow: 'hidden' },
    settingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing[4],
      gap: Spacing[3],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    settingIconWrap: { width: 28, alignItems: 'center' },
    logoutButton: {
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      alignItems: 'center',
    },
  });

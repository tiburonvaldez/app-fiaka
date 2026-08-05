import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Share,
  Switch,
} from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useSettingsStore } from '@/src/stores/settings.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function AjustesScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const { setColorScheme } = useThemeStore();
  const { hapticsEnabled, setHapticsEnabled } = useSettingsStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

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
    <Pressable style={[s.settingRow, isLast && { borderBottomWidth: 0 }]} onPress={onPress} activeOpacity={0.7}>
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
        <View style={[s.avatar, { backgroundColor: colors.primaryLight }]}>
          <Text style={[Typography.headingLarge, { color: colors.primary }]}>
            {user?.nombre.charAt(0).toUpperCase() ?? '?'}
          </Text>
        </View>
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
          {settingRow('person-outline', 'Editar perfil', () => router.push('/perfil' as Parameters<typeof router.push>[0]))}
          {settingRow('pricetag-outline', 'Categorías', () => router.push('/categories' as Parameters<typeof router.push>[0]))}
          {settingRow('card-outline', 'Métodos de pago', () => router.push('/payment-methods' as Parameters<typeof router.push>[0]))}
          {settingRow('lock-closed-outline', 'Autenticación biométrica', () => {}, (
            <Switch
              value={user?.biometrico_activo ?? false}
              trackColor={{ true: colors.primary }}
              onValueChange={() => {}}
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
            <Switch
              value={hapticsEnabled}
              trackColor={{ true: colors.primary }}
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
            {settingRow('people-outline', 'Miembros del hogar', () => {})}
            {settingRow('refresh-outline', 'Nuevo link de invitación', () => {}, undefined, true)}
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

      <Pressable style={s.deleteAccount}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
          Eliminar cuenta
        </Text>
      </Pressable>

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
    deleteAccount: { alignItems: 'center', padding: Spacing[3] },
  });

import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Share,
  Switch,
} from 'react-native';

import { useRouter } from 'expo-router';

import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function AjustesScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const { setColorScheme } = useThemeStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    Alert.alert('Cerrar sesión', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: async () => {
          setIsLoggingOut(true);
          try {
            await AuthService.signOut();
          } finally {
            setIsLoggingOut(false);
          }
        },
      },
    ]);
  }

  async function handleShareInviteCode() {
    if (!currentHousehold) return;
    await Share.share({
      message: `Unite a mi hogar "${currentHousehold.nombre}" en Fiaka con el código: ${currentHousehold.codigo_invitacion}`,
    });
  }

  const s = styles(colors);

  const settingRow = (emoji: string, label: string, onPress: () => void, right?: React.ReactNode) => (
    <TouchableOpacity style={s.settingRow} onPress={onPress} activeOpacity={0.7}>
      <Text style={s.settingEmoji}>{emoji}</Text>
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>{label}</Text>
      {right ?? <Text style={{ color: colors.textTertiary }}>›</Text>}
    </TouchableOpacity>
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
          {settingRow('👤', 'Editar perfil', () => {})}
          {settingRow('🔔', 'Notificaciones', () => {})}
          {settingRow('💰', 'Moneda preferida', () => {})}
          {settingRow('🔒', 'Autenticación biométrica', () => {}, (
            <Switch
              value={user?.biometrico_activo ?? false}
              trackColor={{ true: colors.primary }}
              onValueChange={() => {}}
            />
          ))}
        </View>
      </View>

      <View style={s.section}>
        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
          APARIENCIA
        </Text>
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {settingRow(isDark ? '☀️' : '🌙', isDark ? 'Modo claro' : 'Modo oscuro', () =>
            setColorScheme(isDark ? 'light' : 'dark')
          )}
        </View>
      </View>

      {currentHousehold && (
        <View style={s.section}>
          <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
            HOGAR
          </Text>
          <View style={[s.group, { backgroundColor: colors.surface }]}>
            {settingRow('📋', 'Copiar código de invitación', handleShareInviteCode)}
            {settingRow('👥', 'Miembros del hogar', () => {})}
            {settingRow('🔄', 'Nuevo link de invitación', () => {})}
          </View>
        </View>
      )}

      <View style={s.section}>
        <Text style={[Typography.label, { color: colors.textTertiary, marginBottom: Spacing[2] }]}>
          DATOS
        </Text>
        <View style={[s.group, { backgroundColor: colors.surface }]}>
          {settingRow('🗑️', 'Papelera', () => {})}
          {settingRow('📤', 'Exportar datos', () => {})}
        </View>
      </View>

      <TouchableOpacity
        style={[s.logoutButton, { backgroundColor: colors.errorLight }]}
        onPress={handleLogout}
        disabled={isLoggingOut}
      >
        <Text style={[Typography.headingSmall, { color: colors.error }]}>
          Cerrar sesión
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.deleteAccount}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
          Eliminar cuenta
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 40 },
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
    settingEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
    logoutButton: {
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      alignItems: 'center',
    },
    deleteAccount: { alignItems: 'center', padding: Spacing[3] },
  });

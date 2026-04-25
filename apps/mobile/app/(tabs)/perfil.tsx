import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
} from 'react-native';

import { useRouter } from 'expo-router';

import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

export default function PerfilScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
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

  const s = styles(colors);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* Tarjeta de perfil */}
      <View style={[s.profileCard, { backgroundColor: colors.primary }]}>
        <View style={s.avatarLarge}>
          <Text style={s.avatarText}>{user?.nombre.charAt(0).toUpperCase() ?? '?'}</Text>
        </View>
        <Text style={[Typography.headingLarge, { color: '#fff', marginTop: Spacing[3] }]}>
          {user?.nombre}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 }}>
          {user?.email}
        </Text>
        {currentHousehold && (
          <View style={s.householdBadge}>
            <Text style={{ fontSize: 12, color: '#fff', fontWeight: '600' }}>
              🏠 {currentHousehold.nombre}
            </Text>
          </View>
        )}
        <TouchableOpacity style={s.editProfileBtn} onPress={() => {}}>
          <Text style={[Typography.label, { color: '#fff' }]}>Editar perfil</Text>
        </TouchableOpacity>
      </View>

      {/* Sección cuenta */}
      <SectionTitle label="MI CUENTA" colors={colors} />
      <View style={[s.group, { backgroundColor: colors.surface }]}>
        <SettingRow emoji="🔔" label="Notificaciones" onPress={() => {}} colors={colors} />
        <SettingRow emoji="💰" label="Moneda preferida" value={user?.moneda_preferida} onPress={() => {}} colors={colors} />
        <SettingRow emoji="🔒" label="Autenticación biométrica" onPress={() => {}} colors={colors}
          right={<Switch value={user?.biometrico_activo ?? false} trackColor={{ true: colors.primary }} onValueChange={() => {}} />}
        />
        <SettingRow emoji="🔑" label="Cambiar contraseña" onPress={() => {}} colors={colors} isLast />
      </View>

      {/* Sección hogar */}
      {currentHousehold && (
        <>
          <SectionTitle label="MI HOGAR" colors={colors} />
          <View style={[s.group, { backgroundColor: colors.surface }]}>
            <SettingRow emoji="👥" label="Miembros" onPress={() => {}} colors={colors} />
            <SettingRow emoji="📋" label="Código de invitación" value={currentHousehold.codigo_invitacion} onPress={() => {}} colors={colors} />
            <SettingRow emoji="🔄" label="Regenerar link de invitación" onPress={() => {}} colors={colors} isLast />
          </View>
        </>
      )}

      {/* Sección datos */}
      <SectionTitle label="MIS DATOS" colors={colors} />
      <View style={[s.group, { backgroundColor: colors.surface }]}>
        <SettingRow emoji="📤" label="Exportar datos" onPress={() => {}} colors={colors} />
        <SettingRow emoji="🗑️" label="Papelera" onPress={() => router.push('/(tabs)/papelera' as Parameters<typeof router.push>[0])} colors={colors} isLast />
      </View>

      {/* Cerrar sesión */}
      <TouchableOpacity
        style={[s.logoutBtn, { backgroundColor: colors.errorLight }]}
        onPress={handleLogout}
        disabled={isLoggingOut}
      >
        <Text style={[Typography.headingSmall, { color: colors.error }]}>
          {isLoggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.deleteAccount} onPress={() => {}}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Eliminar cuenta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function SectionTitle({ label, colors }: { label: string; colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <Text style={{ ...Typography.caption, color: colors.textTertiary, letterSpacing: 0.5, marginBottom: Spacing[2], marginTop: Spacing[4] }}>
      {label}
    </Text>
  );
}

function SettingRow({
  emoji, label, value, onPress, colors, right, isLast,
}: {
  emoji: string;
  label: string;
  value?: string;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  right?: React.ReactNode;
  isLast?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[
        {
          flexDirection: 'row' as const,
          alignItems: 'center' as const,
          padding: Spacing[4],
          gap: Spacing[3],
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: colors.border,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={{ fontSize: 20, width: 28, textAlign: 'center' as const }}>{emoji}</Text>
      <Text style={[Typography.bodyMedium, { color: colors.textPrimary, flex: 1 }]}>{label}</Text>
      {value && <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>{value}</Text>}
      {right ?? <Text style={{ color: colors.textTertiary }}>›</Text>}
    </TouchableOpacity>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], paddingBottom: 40 },
    profileCard: {
      borderRadius: 20,
      padding: Spacing[5],
      alignItems: 'center',
      ...Shadow.lg,
    },
    avatarLarge: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: 'rgba(255,255,255,0.25)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 36,
      fontWeight: '800',
      color: '#FFFFFF',
    },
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
    group: {
      borderRadius: 16,
      overflow: 'hidden',
    },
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
  });

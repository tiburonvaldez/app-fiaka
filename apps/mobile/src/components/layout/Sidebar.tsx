import { View, Text, TouchableOpacity, StyleSheet, Animated, Dimensions } from 'react-native';

import { useRouter, usePathname } from 'expo-router';

import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

const { width } = Dimensions.get('window');
export const SIDEBAR_WIDTH = Math.min(280, width * 0.75);

type NavItem = {
  route: string;
  label: string;
  emoji: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

export function Sidebar({ isOpen, onClose }: Props) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const { colorScheme, setColorScheme } = useThemeStore();

  const navItems: NavItem[] = [
    { route: '/(tabs)', label: 'Home', emoji: '🏠' },
    { route: '/(tabs)/personal', label: 'Mis movimientos', emoji: '💳' },
    ...(currentHousehold
      ? [{ route: '/(tabs)/hogar', label: currentHousehold.nombre, emoji: '👨‍👩‍👧' }]
      : []),
    { route: '/(tabs)/graficos', label: 'Gráficos', emoji: '📊' },
    { route: '/(tabs)/presupuestos', label: 'Presupuestos', emoji: '🎯' },
    { route: '/(tabs)/historial', label: 'Historial', emoji: '🔍' },
    { route: '/(tabs)/ajustes', label: 'Ajustes', emoji: '⚙️' },
  ];

  function navigate(route: string) {
    router.push(route as Parameters<typeof router.push>[0]);
    onClose();
  }

  function toggleTheme() {
    const next = isDark ? 'light' : 'dark';
    setColorScheme(next);
  }

  if (!isOpen) return null;

  const s = styles(colors);

  return (
    <View style={StyleSheet.absoluteFill}>
      <TouchableOpacity style={s.overlay} onPress={onClose} activeOpacity={1} />
      <View style={s.sidebar}>
        <View style={s.header}>
          <View style={[s.avatar, { backgroundColor: colors.primaryLight }]}>
            <Text style={s.avatarText}>
              {user?.nombre.charAt(0).toUpperCase() ?? '?'}
            </Text>
          </View>
          <View>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              {user?.nombre ?? 'Usuario'}
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {user?.email ?? ''}
            </Text>
          </View>
        </View>

        <View style={s.nav}>
          {navItems.map((item) => {
            const isActive = pathname === item.route || pathname.startsWith(item.route + '/');
            return (
              <TouchableOpacity
                key={item.route}
                style={[s.navItem, isActive && { backgroundColor: colors.primaryLight }]}
                onPress={() => navigate(item.route)}
              >
                <Text style={s.navEmoji}>{item.emoji}</Text>
                <Text
                  style={[
                    Typography.bodyMedium,
                    { color: isActive ? colors.primary : colors.textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={s.themeToggle} onPress={toggleTheme}>
          <Text style={s.navEmoji}>{isDark ? '☀️' : '🌙'}</Text>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            {isDark ? 'Modo claro' : 'Modo oscuro'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
    },
    sidebar: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: SIDEBAR_WIDTH,
      backgroundColor: colors.surface,
      paddingTop: 60,
      paddingHorizontal: Spacing[4],
      shadowColor: '#000',
      shadowOffset: { width: 2, height: 0 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 8,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      marginBottom: Spacing[6],
      paddingBottom: Spacing[4],
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      ...Typography.headingSmall,
      color: '#2563EB',
    },
    nav: { flex: 1, gap: Spacing[1] },
    navItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    navEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
    themeToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[3],
      borderTopWidth: 1,
      borderTopColor: colors.border,
      marginBottom: Spacing[4],
    },
  });

import { useEffect, useRef } from 'react';
import { Platform, View, Text, Pressable, StyleSheet, Animated, BackHandler } from 'react-native';

import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export const SIDEBAR_WIDTH = 280;

type NavItem = { route: string; label: string; emoji: string };

const SECONDARY_NAV: NavItem[] = [
  { route: '/(tabs)/graficos', label: 'Gráficos', emoji: '📊' },
  { route: '/(tabs)/perfil', label: 'Perfil', emoji: '👤' },
  { route: '/(tabs)/historial', label: 'Búsqueda IA', emoji: '✨' },
  { route: '/(tabs)/papelera', label: 'Papelera', emoji: '🗑️' },
];

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

export function Sidebar({ isOpen, onClose }: Props) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const { setColorScheme } = useThemeStore();

  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isOpen) {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: 0, duration: 250, useNativeDriver: false }),
        Animated.timing(overlayAnim, { toValue: 1, duration: 250, useNativeDriver: false }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: -SIDEBAR_WIDTH, duration: 200, useNativeDriver: false }),
        Animated.timing(overlayAnim, { toValue: 0, duration: 200, useNativeDriver: false }),
      ]).start();
    }
  }, [isOpen, slideAnim, overlayAnim]);

  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, onClose]);

  function navigate(route: string) {
    router.push(route as Parameters<typeof router.push>[0]);
    onClose();
  }

  const s = styles(colors, insets.top);

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: isOpen ? 'auto' : 'none' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, s.overlay, { opacity: overlayAnim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <Animated.View style={[s.sidebar, { transform: [{ translateX: slideAnim }] }]}>
        <View style={s.header}>
          <View style={[s.avatar, { backgroundColor: colors.primaryLight }]}>
            <Text style={[Typography.headingSmall, { color: colors.primary }]}>
              {user?.nombre.charAt(0).toUpperCase() ?? '?'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]} numberOfLines={1}>
              {user?.nombre ?? 'Usuario'}
            </Text>
            {currentHousehold && (
              <Text style={[Typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                🏠 {currentHousehold.nombre}
              </Text>
            )}
          </View>
        </View>

        <View style={s.divider} />

        <Text style={[Typography.caption, { color: colors.textTertiary, marginBottom: Spacing[2], letterSpacing: 0.5 }]}>
          MÁS SECCIONES
        </Text>

        <View style={s.nav}>
          {SECONDARY_NAV.map((item) => (
            <Pressable
              key={item.route}
              style={({ pressed }) => [s.navItem, pressed && { opacity: 0.7 }]}
              onPress={() => navigate(item.route)}
            >
              <Text style={s.navEmoji}>{item.emoji}</Text>
              <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>{item.label}</Text>
              <Text style={{ color: colors.textTertiary, marginLeft: 'auto' }}>›</Text>
            </Pressable>
          ))}
        </View>

        <View style={s.divider} />

        <Pressable
          style={({ pressed }) => [s.themeToggle, pressed && { opacity: 0.7 }]}
          onPress={() => { setColorScheme(isDark ? 'light' : 'dark'); onClose(); }}
        >
          <Text style={s.navEmoji}>{isDark ? '☀️' : '🌙'}</Text>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            {isDark ? 'Modo claro' : 'Modo oscuro'}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors'], topInset: number) =>
  StyleSheet.create({
    overlay: {
      backgroundColor: colors.overlay,
    },
    sidebar: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: SIDEBAR_WIDTH,
      backgroundColor: colors.surface,
      paddingTop: topInset + 16,
      paddingHorizontal: Spacing[4],
      ...(Platform.OS === 'web'
        ? { boxShadow: '3px 0 12px rgba(0,0,0,0.12)' }
        : {
            shadowColor: '#000',
            shadowOffset: { width: 3, height: 0 },
            shadowOpacity: 0.12,
            shadowRadius: 12,
            elevation: 10,
          }),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      marginBottom: Spacing[4],
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: Spacing[3],
    },
    nav: {
      gap: Spacing[1],
    },
    navItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    navEmoji: {
      fontSize: 20,
      width: 28,
      textAlign: 'center',
    },
    themeToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[3],
      marginTop: Spacing[2],
    },
  });

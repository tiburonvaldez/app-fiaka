import { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler } from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useThemeStore } from '@/src/stores/theme.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';

export const SIDEBAR_WIDTH = 280;

type NavItem = {
  route: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

const SECONDARY_NAV: NavItem[] = [
  { route: '/(tabs)/graficos',  label: 'Gráficos',    icon: 'bar-chart-outline'  },
  { route: '/(tabs)/historial', label: 'Búsqueda IA', icon: 'color-wand-outline' },
  { route: '/(tabs)/perfil',    label: 'Perfil',      icon: 'person-outline'     },
  { route: '/(tabs)/papelera',  label: 'Papelera',    icon: 'trash-outline'      },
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

  const slideX = useSharedValue(-SIDEBAR_WIDTH);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (isOpen) {
      slideX.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) });
      overlayOpacity.value = withTiming(1, { duration: 220 });
    } else {
      slideX.value = withTiming(-SIDEBAR_WIDTH, { duration: 200, easing: Easing.in(Easing.cubic) });
      overlayOpacity.value = withTiming(0, { duration: 180 });
    }
  }, [isOpen, slideX, overlayOpacity]);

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

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slideX.value }] }));

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: isOpen ? 'auto' : 'none' }]}>
      {/* Dim overlay */}
      <Animated.View style={[StyleSheet.absoluteFill, s.overlay, overlayStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Panel */}
      <Animated.View style={[s.sidebar, panelStyle]}>

        {/* ── User header ──────────────────────────────────────────────── */}
        <View style={s.header}>
          <View style={[s.avatar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[s.avatarInitial, { color: colors.textPrimary }]}>
              {user?.nombre.charAt(0).toUpperCase() ?? '?'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.userName, { color: colors.textPrimary }]} numberOfLines={1}>
              {user?.nombre ?? 'Usuario'}
            </Text>
            {currentHousehold && (
              <View style={s.householdRow}>
                <Ionicons name="home-outline" size={11} color={colors.textSecondary} />
                <Text style={[s.householdName, { color: colors.textSecondary }]} numberOfLines={1}>
                  {currentHousehold.nombre}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* hairline */}
        <View style={[s.divider, { backgroundColor: colors.border }]} />

        {/* ── Section overline ─────────────────────────────────────────── */}
        <Text style={[s.overline, { color: colors.textTertiary }]}>MÁS SECCIONES</Text>

        {/* ── Nav items ────────────────────────────────────────────────── */}
        <View style={s.nav}>
          {SECONDARY_NAV.map((item) => (
            <Pressable
              key={item.route}
              style={({ pressed }) => [s.navItem, pressed && { backgroundColor: colors.border }]}
              onPress={() => navigate(item.route)}
            >
              <View style={s.navIconWrap}>
                <Ionicons name={item.icon} size={20} color={colors.textSecondary} />
              </View>
              <Text style={[s.navLabel, { color: colors.textPrimary }]}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} style={{ marginLeft: 'auto' }} />
            </Pressable>
          ))}
        </View>

        {/* hairline */}
        <View style={[s.divider, { backgroundColor: colors.border }]} />

        {/* ── Ajustes + Theme toggle (grouped) ─────────────────────────── */}
        <View style={s.nav}>
          <Pressable
            style={({ pressed }) => [s.navItem, pressed && { backgroundColor: colors.border }]}
            onPress={() => navigate('/(tabs)/ajustes')}
          >
            <View style={s.navIconWrap}>
              <Ionicons name="settings-outline" size={20} color={colors.textSecondary} />
            </View>
            <Text style={[s.navLabel, { color: colors.textPrimary }]}>Ajustes</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} style={{ marginLeft: 'auto' }} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [s.navItem, pressed && { backgroundColor: colors.border }]}
            onPress={() => { setColorScheme(isDark ? 'light' : 'dark'); onClose(); }}
          >
            <View style={s.navIconWrap}>
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={20}
                color={colors.textSecondary}
              />
            </View>
            <Text style={[s.navLabel, { color: colors.textPrimary }]}>
              {isDark ? 'Modo claro' : 'Modo oscuro'}
            </Text>
          </Pressable>
        </View>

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
      borderRightWidth: 0.5,
      borderRightColor: colors.border,
    },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      marginBottom: Spacing[4],
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: 4,
      borderWidth: 0.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitial: {
      fontSize: 15,
      fontFamily: FontFamily.semiBold,
    },
    userName: {
      fontSize: 16,
      fontFamily: FontFamily.semiBold,
    },
    householdRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    householdName: {
      fontSize: 12,
      fontFamily: FontFamily.regular,
    },

    // Divider
    divider: {
      height: 0.5,
      marginVertical: Spacing[3],
    },

    // Overline
    overline: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
      marginBottom: Spacing[2],
    },

    // Nav
    nav: { gap: 2 },
    navItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      paddingVertical: 11,
      paddingHorizontal: 8,
      borderRadius: 4,
    },
    navIconWrap: {
      width: 24,
      alignItems: 'center',
    },
    navLabel: {
      fontSize: 16,
      fontFamily: FontFamily.medium,
    },
  });

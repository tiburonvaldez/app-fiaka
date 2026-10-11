import { useEffect } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, BackHandler } from 'react-native';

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
import { UserAvatar } from '@/src/components/ui/UserAvatar';

export const SIDEBAR_WIDTH = 280;

type NavItem = {
  route: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

type NavSection = {
  title: string;
  items: NavItem[];
};

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'GESTIONAR',
    items: [
      { route: '/categories',      label: 'Categorías',       icon: 'pricetag-outline' },
      { route: '/payment-methods', label: 'Métodos de pago',  icon: 'card-outline'     },
      { route: '/recurring',       label: 'Recurrentes',      icon: 'repeat-outline'   },
      { route: '/export',          label: 'Exportar datos',   icon: 'share-outline'    },
    ],
  },
  {
    title: 'CUENTA',
    items: [
      { route: '/(tabs)/perfil',   label: 'Perfil',   icon: 'person-outline' },
      { route: '/(tabs)/papelera', label: 'Papelera', icon: 'trash-outline'  },
    ],
  },
  // "Búsqueda IA" (/(tabs)/historial) se sacó del menú a pedido del usuario
  // (2026-10-09). La pantalla sigue existiendo pero no tiene acceso.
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
          <UserAvatar
            path={user?.avatar_url}
            name={user?.nombre}
            size={36}
            radius={4}
            bg={colors.surface}
            letterColor={colors.textPrimary}
            style={[s.avatar, { borderColor: colors.border }]}
          />
          <View style={{ flex: 1 }}>
            <Text style={[s.userName, { color: colors.textPrimary }]} numberOfLines={1}>
              {user?.nombre ?? 'Usuario'}
            </Text>
            {currentHousehold && (
              <Text style={[s.householdChipText, { color: colors.textTertiary }]} numberOfLines={1}>
                {currentHousehold.nombre}
              </Text>
            )}
          </View>
        </View>

        {/* hairline */}
        <View style={[s.divider, { backgroundColor: colors.border }]} />

        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
          {/* ── Nav sections ──────────────────────────────────────────── */}
          {NAV_SECTIONS.map((section) => (
            <View key={section.title} style={s.navSection}>
              <Text style={[s.overline, { color: colors.textTertiary }]}>{section.title}</Text>
              <View style={s.nav}>
                {section.items.map((item) => (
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
            </View>
          ))}

          {/* hairline */}
          <View style={[s.divider, { backgroundColor: colors.border }]} />

          {/* ── Ajustes + Theme toggle (grouped) ─────────────────────────── */}
          <View style={[s.nav, { marginBottom: 16 }]}>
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
        </ScrollView>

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
      paddingTop: topInset + 32,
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
    householdChipText: {
      fontSize: 13,
      fontFamily: FontFamily.regular,
      marginTop: 3,
    },

    // Divider
    divider: {
      height: 0.5,
      marginVertical: Spacing[3],
    },

    // Overline
    overline: {
      fontSize: 12,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
      marginBottom: Spacing[2],
    },

    // Nav
    navSection: { marginBottom: Spacing[3] },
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

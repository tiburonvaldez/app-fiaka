import { useEffect } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useRouter, usePathname } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useHaptics } from '@/src/hooks/useHaptics';
import { useTheme } from '@/src/hooks/useTheme';
import { useFabStore } from '@/src/stores/fab.store';
import { FontFamily } from '@/src/theme';

export const ISLAND_HEIGHT = 58;
export const ISLAND_MARGIN = 16;

const FAB_SIZE = 42;
const OPTION_SIZE = 44;
const OPTION_GAP = 10;

// ─── Types ───────────────────────────────────────────────────────────────────

type TabDef = {
  route: string;
  path: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  activeIcon: React.ComponentProps<typeof Ionicons>['name'];
};

type FabOptionDef = {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  type: 'income' | 'expense' | 'neutral';
  route: string;
};

// ─── Data ────────────────────────────────────────────────────────────────────

const TABS: TabDef[] = [
  { route: '/(tabs)',              path: '/',             label: 'Inicio',        icon: 'home-outline',      activeIcon: 'home' },
  { route: '/(tabs)/personal',    path: '/personal',     label: 'Movimientos',   icon: 'list-outline',      activeIcon: 'list' },
  { route: '/(tabs)/hogar',       path: '/hogar',        label: 'Hogar',         icon: 'people-outline',    activeIcon: 'people' },
  { route: '/(tabs)/presupuestos',path: '/presupuestos', label: 'Presupuestos',  icon: 'pie-chart-outline', activeIcon: 'pie-chart' },
];

const FAB_OPTIONS: FabOptionDef[] = [
  { label: 'Nuevo ingreso',   icon: 'arrow-up',    type: 'income',  route: '/transaction/new?tipo=ingreso' },
  { label: 'Nuevo egreso',    icon: 'arrow-down',  type: 'expense', route: '/transaction/new?tipo=egreso' },
  { label: 'Escanear ticket', icon: 'scan-outline',type: 'neutral', route: '/transaction/new?scan=true' },
];

// ─── FabOption ───────────────────────────────────────────────────────────────

function FabOption({
  option,
  index,
  islandBottom,
}: {
  option: FabOptionDef;
  index: number;
  islandBottom: number;
}) {
  const { colors } = useTheme();
  const { fabOpen, closeFab } = useFabStore();
  const router = useRouter();
  const haptics = useHaptics();

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(16);
  const scale = useSharedValue(0.85);

  useEffect(() => {
    if (fabOpen) {
      const delay = index * 30;
      opacity.value = withDelay(delay, withTiming(1, { duration: 140 }));
      translateY.value = withDelay(delay, withSpring(0, { damping: 18, stiffness: 380 }));
      scale.value = withDelay(delay, withSpring(1, { damping: 16, stiffness: 360 }));
    } else {
      opacity.value = withTiming(0, { duration: 100 });
      translateY.value = withTiming(12, { duration: 100 });
      scale.value = withTiming(0.85, { duration: 100 });
    }
  }, [fabOpen]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  const bgColor =
    option.type === 'income'
      ? colors.income
      : option.type === 'expense'
        ? colors.expense
        : colors.subText;

  const bottomOffset = islandBottom + ISLAND_HEIGHT + OPTION_GAP + index * (OPTION_SIZE + OPTION_GAP);

  function handlePress() {
    haptics.medium();
    closeFab();
    setTimeout(() => router.push(option.route as Parameters<typeof router.push>[0]), 120);
  }

  return (
    <Animated.View
      style={[
        styles.optionRow,
        { bottom: bottomOffset, pointerEvents: fabOpen ? 'auto' : 'none' },
        animStyle,
      ]}
    >
      <View style={[styles.optionLabel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.optionLabelText, { color: colors.textPrimary }]}>
          {option.label}
        </Text>
      </View>
      <Pressable
        style={[styles.optionCircle, { backgroundColor: bgColor }]}
        onPress={handlePress}
        hitSlop={8}
      >
        <Ionicons name={option.icon} size={20} color="#FAF7F2" />
      </Pressable>
    </Animated.View>
  );
}

// ─── TabItem ─────────────────────────────────────────────────────────────────

function TabItem({
  tab,
  active,
  onPress,
}: {
  tab: TabDef;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
    >
      {active && <View style={[styles.activeDot, { backgroundColor: colors.primary }]} />}
      <Ionicons
        name={active ? tab.activeIcon : tab.icon}
        size={22}
        color={active ? colors.primary : colors.textSecondary}
      />
      {active && (
        <Text style={[styles.tabLabel, { color: colors.primary }]} numberOfLines={1}>
          {tab.label}
        </Text>
      )}
    </Pressable>
  );
}

// ─── Island ──────────────────────────────────────────────────────────────────

export function CustomTabBar() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();
  const { fabOpen, openFab, closeFab } = useFabStore();

  const islandBottom = ISLAND_MARGIN + insets.bottom;

  const fabRotation = useSharedValue(0);
  useEffect(() => {
    fabRotation.value = withSpring(fabOpen ? 45 : 0, { damping: 12, stiffness: 260 });
  }, [fabOpen]);

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabRotation.value}deg` }],
  }));

  function isActive(tab: TabDef) {
    if (tab.path === '/') return pathname === '/' || pathname === '/index';
    return pathname === tab.path || pathname.startsWith(tab.path + '/');
  }

  function handleTabPress(tab: TabDef) {
    if (fabOpen) closeFab();
    if (!isActive(tab)) haptics.light();
    router.push(tab.route as Parameters<typeof router.push>[0]);
  }

  function handleFabPress() {
    haptics.light();
    fabOpen ? closeFab() : openFab();
  }

  const islandBg = isDark ? 'rgba(26,26,22,0.95)' : 'rgba(255,255,255,0.95)';

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'box-none' }]}>
      {/* FAB options — rendered above the island */}
      {FAB_OPTIONS.map((opt, i) => (
        <FabOption key={opt.label} option={opt} index={i} islandBottom={islandBottom} />
      ))}

      {/* Island pill */}
      <View
        style={[
          styles.island,
          {
            bottom: islandBottom,
            backgroundColor: islandBg,
            borderColor: colors.border,
            ...(Platform.OS === 'web'
              ? { backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' } as object
              : null),
          },
        ]}
        accessibilityRole="tablist"
      >
        <TabItem tab={TABS[0]} active={isActive(TABS[0])} onPress={() => handleTabPress(TABS[0])} />
        <TabItem tab={TABS[1]} active={isActive(TABS[1])} onPress={() => handleTabPress(TABS[1])} />

        {/* Central FAB */}
        <Pressable
          style={[styles.fab, { backgroundColor: colors.textPrimary }]}
          onPress={handleFabPress}
          accessibilityLabel="Nueva transacción"
          accessibilityRole="button"
          hitSlop={4}
        >
          <Animated.View style={fabIconStyle}>
            <Ionicons name="add" size={24} color="#FAF7F2" />
          </Animated.View>
        </Pressable>

        <TabItem tab={TABS[2]} active={isActive(TABS[2])} onPress={() => handleTabPress(TABS[2])} />
        <TabItem tab={TABS[3]} active={isActive(TABS[3])} onPress={() => handleTabPress(TABS[3])} />
      </View>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  island: {
    position: 'absolute',
    left: 28,
    right: 28,
    height: ISLAND_HEIGHT,
    borderRadius: 29,
    borderWidth: 0.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 2,
  },
  activeDot: {
    position: 'absolute',
    top: 6,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  tabLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 8,
    textAlign: 'center',
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
  },
  // FAB options
  optionRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  optionLabel: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 0.5,
  },
  optionLabelText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
  },
  optionCircle: {
    width: OPTION_SIZE,
    height: OPTION_SIZE,
    borderRadius: OPTION_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRouter, usePathname } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHaptics } from '@/src/hooks/useHaptics';
import { useTheme } from '@/src/hooks/useTheme';
import { Shadow } from '@/src/theme';

type Tab = { route: string; path: string; label: string; emoji: string };

const TABS: Tab[] = [
  { route: '/(tabs)',               path: '/',             label: 'Inicio',       emoji: '🏠' },
  { route: '/(tabs)/personal',      path: '/personal',     label: 'Movimientos',  emoji: '📋' },
  { route: '/(tabs)/hogar',         path: '/hogar',        label: 'Hogar',        emoji: '👥' },
  { route: '/(tabs)/presupuestos',  path: '/presupuestos', label: 'Presupuestos', emoji: '🎯' },
  { route: '/(tabs)/ajustes',       path: '/ajustes',      label: 'Ajustes',      emoji: '⚙️' },
];

function TabItem({
  tab,
  active,
  onPress,
  colors,
}: {
  tab: Tab;
  active: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const scale = useSharedValue(1);
  const wasActive = useRef(active);

  useEffect(() => {
    if (active && !wasActive.current) {
      scale.value = withSequence(
        withSpring(1.28, { damping: 5, stiffness: 380 }),
        withSpring(1, { damping: 10, stiffness: 260 }),
      );
    }
    wasActive.current = active;
  }, [active]);

  const emojiStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
    >
      <Animated.Text style={[styles.tabEmoji, { opacity: active ? 1 : 0.45 }, emojiStyle]}>
        {tab.emoji}
      </Animated.Text>
      <Text style={[styles.tabLabel, { color: active ? colors.primary : colors.textTertiary }]}>
        {tab.label}
      </Text>
      {active && (
        <View style={[styles.activePill, { backgroundColor: colors.primary }]} />
      )}
    </Pressable>
  );
}

export function CustomTabBar() {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const haptics = useHaptics();

  const isActive = (tab: Tab) => {
    if (tab.path === '/') return pathname === '/' || pathname === '/index';
    return pathname === tab.path || pathname.startsWith(tab.path + '/');
  };

  function handlePress(tab: Tab) {
    if (!isActive(tab)) haptics.light();
    router.push(tab.route as Parameters<typeof router.push>[0]);
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom > 0 ? insets.bottom : 8,
        },
      ]}
      accessibilityRole="tablist"
    >
      {TABS.map((tab) => (
        <TabItem
          key={tab.route}
          tab={tab}
          active={isActive(tab)}
          onPress={() => handlePress(tab)}
          colors={colors}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 4,
    ...Shadow.md,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 2,
    position: 'relative',
    minHeight: 44,
  },
  tabEmoji: { fontSize: 20 },
  tabLabel: { fontSize: 9, fontWeight: '600' },
  activePill: {
    position: 'absolute',
    bottom: -2,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});

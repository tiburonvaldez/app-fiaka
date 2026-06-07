import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Slot, usePathname, useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomTabBar } from '@/src/components/layout/CustomTabBar';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { useHaptics } from '@/src/hooks/useHaptics';
import { useTheme } from '@/src/hooks/useTheme';
import { Colors } from '@/src/theme';
import { useSidebarStore } from '@/src/stores/sidebar.store';

// ─── FAB config ──────────────────────────────────────────────────────────────

const FAB_SIZE = 54;
const OPTION_SIZE = 46;

const FAB_OPTIONS = [
  { label: 'Ingreso',  icon: '+',  color: Colors.light.income,  route: '/transaction/new?tipo=ingreso' },
  { label: 'Egreso',   icon: '−',  color: Colors.light.expense, route: '/transaction/new?tipo=egreso' },
  { label: 'Escanear', icon: '📷', color: '#8B5CF6',            route: '/transaction/new?scan=true' },
] as const;

// ─── Single FAB option ───────────────────────────────────────────────────────

function FabOption({
  option,
  index,
  open,
  bottom,
  right,
  onPress,
}: {
  option: typeof FAB_OPTIONS[number];
  index: number;
  open: boolean;
  bottom: number;
  right: number;
  onPress: () => void;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);
  const scale = useSharedValue(0.75);

  useEffect(() => {
    if (open) {
      const delay = index * 28;
      opacity.value = withDelay(delay, withTiming(1, { duration: 120 }));
      translateY.value = withDelay(delay, withSpring(0, { damping: 18, stiffness: 380 }));
      scale.value = withDelay(delay, withSpring(1, { damping: 16, stiffness: 360 }));
    } else {
      opacity.value = withTiming(0, { duration: 100 });
      translateY.value = withTiming(10, { duration: 100 });
      scale.value = withTiming(0.8, { duration: 100 });
    }
  }, [open]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.optionRow,
        { bottom, right },
        animStyle,
        { pointerEvents: open ? 'auto' : 'none' },
      ]}
      >
      <View style={styles.optionLabelWrap}>
        <Text style={styles.optionLabel}>{option.label}</Text>
      </View>
      <Pressable
        style={[styles.optionCircle, { backgroundColor: option.color }]}
        onPress={onPress}
        hitSlop={8}
      >
        <Text style={[
          styles.optionIcon,
          option.icon === '📷' && { fontSize: 18 },
        ]}>
          {option.icon}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ─── Layout ──────────────────────────────────────────────────────────────────

export default function TabsLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { isOpen, close } = useSidebarStore();
  const haptics = useHaptics();
  const [fabOpen, setFabOpen] = useState(false);

  // Tab content entrance animation
  const contentOpacity = useSharedValue(0);
  const contentTranslateY = useSharedValue(10);
  const prevPath = useRef(pathname);

  useEffect(() => {
    // Initial mount
    contentOpacity.value = withTiming(1, { duration: 260 });
    contentTranslateY.value = withSpring(0, { damping: 20, stiffness: 200 });
  }, []);

  useEffect(() => {
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;
    contentOpacity.value = 0;
    contentTranslateY.value = 10;
    contentOpacity.value = withTiming(1, { duration: 240 });
    contentTranslateY.value = withSpring(0, { damping: 20, stiffness: 200 });
  }, [pathname]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentTranslateY.value }],
  }));

  // FAB animations
  const fabRotation = useSharedValue(0);
  const fabScale = useSharedValue(1);
  const overlayOpacity = useSharedValue(0);

  function openFAB() {
    haptics.light();
    setFabOpen(true);
    fabRotation.value = withSpring(45, { damping: 12, stiffness: 260 });
    fabScale.value = withSpring(0.9, { damping: 14, stiffness: 300 });
    overlayOpacity.value = withTiming(1, { duration: 200 });
  }

  function closeFAB() {
    setFabOpen(false);
    fabRotation.value = withSpring(0, { damping: 12, stiffness: 260 });
    fabScale.value = withSpring(1, { damping: 12, stiffness: 300 });
    overlayOpacity.value = withTiming(0, { duration: 180 });
  }

  function handleOption(route: string) {
    haptics.medium();
    closeFAB();
    setTimeout(() => router.push(route as Parameters<typeof router.push>[0]), 120);
  }

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabRotation.value}deg` }, { scale: fabScale.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  // Position values
  const tabBarHeight = 44 + 8 + (insets.bottom > 0 ? insets.bottom : 8);
  const fabRight = 16;
  const fabBottom = tabBarHeight + 22;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Tab content with entrance animation */}
      <View style={[styles.contentWrapper, { paddingTop: insets.top }]}>
        <Animated.View style={[{ flex: 1 }, contentStyle]}>
          <Slot />
        </Animated.View>
      </View>

      {/* Tab bar */}
      <CustomTabBar />

      {/* Dim overlay when FAB open */}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle, { pointerEvents: fabOpen ? 'auto' : 'none' }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFAB} />
      </Animated.View>

      {/* FAB option buttons — each positioned independently above the FAB */}
      {FAB_OPTIONS.map((opt, i) => (
        <FabOption
          key={opt.label}
          option={opt}
          index={i}
          open={fabOpen}
          bottom={fabBottom + FAB_SIZE + 10 + i * (OPTION_SIZE + 10)}
          right={fabRight}
          onPress={() => handleOption(opt.route)}
        />
      ))}

      {/* Main FAB */}
      <Pressable
        style={[styles.fab, { bottom: fabBottom, right: fabRight, backgroundColor: colors.primary }]}
        onPress={fabOpen ? closeFAB : openFAB}
        accessibilityLabel="Nueva transacción"
        accessibilityRole="button"
        hitSlop={4}
      >
        <Animated.Text style={[styles.fabIcon, fabIconStyle]}>+</Animated.Text>
      </Pressable>

      {/* Sidebar */}
      <Sidebar isOpen={isOpen} onClose={close} />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },
  contentWrapper: { flex: 1 },
  overlay: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },

  // Main FAB
  fab: {
    position: 'absolute',
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 5px 18px rgba(37,99,235,0.38)' }
      : {
          shadowColor: '#2563eb',
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: 0.38,
          shadowRadius: 12,
          elevation: 10,
        }),
    zIndex: 10,
  },
  fabIcon: {
    fontSize: 26,
    color: '#fff',
    fontWeight: '300',
    lineHeight: 30,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },

  // Option rows
  optionRow: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 11,
  },
  optionLabelWrap: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 2px 6px rgba(0,0,0,0.12)' }
      : {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.12,
          shadowRadius: 4,
          elevation: 4,
        }),
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
  },
  optionCircle: {
    width: OPTION_SIZE,
    height: OPTION_SIZE,
    borderRadius: OPTION_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 3px 8px rgba(0,0,0,0.2)' }
      : {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.2,
          shadowRadius: 6,
          elevation: 6,
        }),
  },
  optionIcon: {
    fontSize: 22,
    color: '#fff',
    fontWeight: '500',
    includeFontPadding: false,
  },
});

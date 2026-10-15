import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Slot, usePathname, useRouter } from 'expo-router';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomTabBar, TABS } from '@/src/components/layout/CustomTabBar';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { useLocalNotifications } from '@/src/hooks/useLocalNotifications';
import { useTheme } from '@/src/hooks/useTheme';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useFabStore } from '@/src/stores/fab.store';
import { swipeExclusionZones, isPointInAnyZone } from '@/src/utils/swipeExclusionZones';

export default function TabsLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isOpen, close } = useSidebarStore();
  const { fabOpen, closeFab } = useFabStore();
  useLocalNotifications();

  // ── Swipe between tabs (Inicio ↔ Movimientos ↔ Hogar ↔ Presupuestos) ────────
  const currentTabIndex = TABS.findIndex((tab) => {
    if (tab.path === '/') return pathname === '/' || pathname === '/index';
    return pathname === tab.path || pathname.startsWith(tab.path + '/');
  });

  function goToTab(index: number) {
    const tab = TABS[index];
    if (!tab) return;
    router.push(tab.route as Parameters<typeof router.push>[0]);
  }

  const tabSwipeGesture = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onTouchesDown((e, stateManager) => {
      const touch = e.allTouches[0];
      if (touch && isPointInAnyZone(touch.absoluteX, touch.absoluteY, swipeExclusionZones.value)) {
        stateManager.fail();
      }
    })
    .onEnd((e) => {
      if (e.translationX < -40) {
        runOnJS(goToTab)(currentTabIndex + 1);
      } else if (e.translationX > 40) {
        runOnJS(goToTab)(currentTabIndex - 1);
      }
    });

  // ── Tab content entrance animation ─────────────────────────────────────────
  const contentOpacity = useSharedValue(0);
  const contentTranslateY = useSharedValue(10);
  const prevPath = useRef(pathname);

  useEffect(() => {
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

  // ── Dim overlay (synced to FAB open state) ─────────────────────────────────
  const overlayOpacity = useSharedValue(0);
  useEffect(() => {
    overlayOpacity.value = withTiming(fabOpen ? 1 : 0, { duration: fabOpen ? 200 : 180 });
  }, [fabOpen]);
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Content — padded so nothing hides under the floating island */}
      <GestureDetector gesture={tabSwipeGesture}>
        <View style={[
          styles.contentWrapper,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}>
          <Animated.View style={[{ flex: 1 }, contentStyle]}>
            <Slot />
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Dim overlay when FAB is open — must render BEFORE CustomTabBar so the
          island/FAB/options stack visually on top and stay tappable; otherwise
          this full-screen Pressable intercepts every tap meant for the FAB. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle, { pointerEvents: fabOpen ? 'auto' : 'none' }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFab} />
      </Animated.View>

      {/* Floating island tab bar (includes FAB + options) */}
      <CustomTabBar />

      {/* Sidebar */}
      <Sidebar isOpen={isOpen} onClose={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  contentWrapper: { flex: 1 },
  // Transparente: el menú del + ya trae su propio fondo desenfocado (ver
  // FabSheet). Si este oscurece, tapa el vidrio. Se mantiene la capa —y su
  // lugar ANTES de CustomTabBar— para no reabrir el bug de los taps.
  overlay: { backgroundColor: 'transparent' },
});

import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Slot, usePathname } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomTabBar, ISLAND_HEIGHT, ISLAND_MARGIN } from '@/src/components/layout/CustomTabBar';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { useTheme } from '@/src/hooks/useTheme';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useFabStore } from '@/src/stores/fab.store';

export default function TabsLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { isOpen, close } = useSidebarStore();
  const { fabOpen, closeFab } = useFabStore();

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
      <View style={[
        styles.contentWrapper,
        { paddingTop: insets.top, paddingBottom: ISLAND_HEIGHT + ISLAND_MARGIN + insets.bottom },
      ]}>
        <Animated.View style={[{ flex: 1 }, contentStyle]}>
          <Slot />
        </Animated.View>
      </View>

      {/* Floating island tab bar (includes FAB + options) */}
      <CustomTabBar />

      {/* Dim overlay when FAB is open */}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle, { pointerEvents: fabOpen ? 'auto' : 'none' }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFab} />
      </Animated.View>

      {/* Sidebar */}
      <Sidebar isOpen={isOpen} onClose={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  contentWrapper: { flex: 1 },
  overlay: { backgroundColor: 'rgba(0,0,0,0.4)' },
});

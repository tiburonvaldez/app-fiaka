import { useEffect, useRef } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useRouter, usePathname } from 'expo-router';
import { BlurView } from 'expo-blur';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useHaptics } from '@/src/hooks/useHaptics';
import { useTheme } from '@/src/hooks/useTheme';
import { useFabStore } from '@/src/stores/fab.store';
import { FontFamily } from '@/src/theme';

export const ISLAND_HEIGHT = 68;
export const ISLAND_MARGIN = 16;

const FAB_SIZE = 68;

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

// Tupla de 4 fijos: la barra los usa por posición (TABS[0]..TABS[3]).
export const TABS: [TabDef, TabDef, TabDef, TabDef] = [
  { route: '/(tabs)',              path: '/',             label: 'Inicio',        icon: 'home-outline',      activeIcon: 'home' },
  { route: '/(tabs)/personal',    path: '/personal',     label: 'Movimientos',   icon: 'list-outline',      activeIcon: 'list' },
  { route: '/(tabs)/hogar',       path: '/hogar',        label: 'Hogar',         icon: 'people-outline',    activeIcon: 'people' },
  { route: '/(tabs)/presupuestos',path: '/presupuestos', label: 'Presupuestos',  icon: 'wallet-outline',    activeIcon: 'wallet' },
];

const FAB_OPTIONS: FabOptionDef[] = [
  { label: 'Nuevo ingreso',   icon: 'arrow-up',    type: 'income',  route: '/transaction/new?tipo=ingreso' },
  { label: 'Nuevo egreso',    icon: 'arrow-down',  type: 'expense', route: '/transaction/new?tipo=egreso' },
  // 'Escanear ticket' se sacó (2026-10-10): el OCR nunca se implementó y abría el formulario común.
];

// ─── FabSheet ────────────────────────────────────────────────────────────────
// A regular bottom sheet — same surface/border/radius language as the rest
// of the app's overlays (see ConfirmDialog), anchored flush to the bottom of
// the screen, not floating over content. Roomy full-width rows, no bounce.

const SHEET_OFFSCREEN = 420;

// En Android expo-blur solo desenfoca de verdad con este método.
const ANDROID_BLUR = Platform.OS === 'android' ? { experimentalBlurMethod: 'dimezisBlurView' as const } : {};

function FabSheet() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { fabOpen, closeFab } = useFabStore();
  const router = useRouter();
  const haptics = useHaptics();

  const translateY = useSharedValue(SHEET_OFFSCREEN);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (fabOpen) {
      translateY.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
      backdropOpacity.value = withTiming(1, { duration: 220 });
    } else {
      translateY.value = withTiming(SHEET_OFFSCREEN, { duration: 200, easing: Easing.in(Easing.cubic) });
      backdropOpacity.value = withTiming(0, { duration: 160 });
    }
  }, [fabOpen]);

  // "Atrás" del celular cierra el menú en vez de salir de la pantalla (como el Sidebar).
  useEffect(() => {
    if (!fabOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeFab();
      return true;
    });
    return () => sub.remove();
  }, [fabOpen, closeFab]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  function handlePress(route: string) {
    haptics.medium();
    closeFab();
    setTimeout(() => router.push(route as Parameters<typeof router.push>[0]), 150);
  }

  return (
    <>
      {/* Vidrio en el fondo: la pantalla de atrás se desenfoca, con un velo suave. */}
      <Animated.View
        pointerEvents={fabOpen ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFill, styles.sheetBackdrop, backdropStyle]}
      >
        {Platform.OS !== 'web' ? (
          <BlurView style={StyleSheet.absoluteFill} intensity={Platform.OS === 'ios' ? 30 : 20} tint={isDark ? 'dark' : 'light'} {...ANDROID_BLUR} />
        ) : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassBackdrop }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={closeFab} accessibilityLabel="Cerrar" />
      </Animated.View>

      <Animated.View
        pointerEvents={fabOpen ? 'auto' : 'none'}
        style={[
          styles.sheet,
          {
            backgroundColor: Platform.OS === 'web' ? colors.surface : 'transparent',
            borderColor: colors.border,
            paddingBottom: insets.bottom + 16,
          },
          Platform.select({
            web: { boxShadow: '0 -8px 24px rgba(20,15,10,0.14)' } as object,
            default: {
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.1,
              shadowRadius: 16,
              elevation: 24,
            },
          }),
          sheetStyle,
        ]}
      >
        {Platform.OS !== 'web' ? (
          <BlurView style={[StyleSheet.absoluteFill, styles.sheetGlass]} intensity={Platform.OS === 'ios' ? 60 : 40} tint={isDark ? 'dark' : 'light'} {...ANDROID_BLUR}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassStrong }]} />
          </BlurView>
        ) : null}
        <View style={[styles.sheetGrabber, { backgroundColor: colors.border }]} />
        <Text style={[styles.sheetTitle, { color: colors.textTertiary }]}>NUEVO MOVIMIENTO</Text>

        {FAB_OPTIONS.map((opt, i) => {
          const bgColor =
            opt.type === 'income' ? colors.income : opt.type === 'expense' ? colors.expense : colors.subText;
          return (
            <Pressable
              key={opt.label}
              style={({ pressed }) => [
                styles.sheetRow,
                i < FAB_OPTIONS.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                pressed && { backgroundColor: colors.glassBg },
              ]}
              onPress={() => handlePress(opt.route)}
              accessibilityLabel={opt.label}
              accessibilityRole="menuitem"
            >
              <View style={[styles.sheetIcon, { backgroundColor: bgColor }]}>
                <Ionicons name={opt.icon} size={20} color="#FAF7F2" />
              </View>
              <Text style={[styles.sheetRowLabel, { color: colors.textPrimary }]}>{opt.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          );
        })}
      </Animated.View>
    </>
  );
}

// ─── TabItem ─────────────────────────────────────────────────────────────────

function TabItem({
  tab,
  active,
  onPress,
  onMeasured,
}: {
  tab: TabDef;
  active: boolean;
  onPress: () => void;
  onMeasured: (x: number, width: number) => void;
}) {
  const { colors } = useTheme();

  return (
    <Pressable
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
      onPress={onPress}
      onLayout={(e) => onMeasured(e.nativeEvent.layout.x, e.nativeEvent.layout.width)}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
    >
      <Ionicons
        name={active ? tab.activeIcon : tab.icon}
        size={27}
        color={active ? colors.primary : colors.textSecondary}
      />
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
    fabRotation.value = withSpring(fabOpen ? 45 : 0, { damping: 20, stiffness: 280 });
  }, [fabOpen]);

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabRotation.value}deg` }],
  }));

  function isActive(tab: TabDef) {
    if (tab.path === '/') return pathname === '/' || pathname === '/index';
    return pathname === tab.path || pathname.startsWith(tab.path + '/');
  }

  const activeIndex = TABS.findIndex(isActive);

  // ── Sliding tab indicator ──────────────────────────────────────────────────
  const INDICATOR_WIDTH = 30;
  const indicatorX = useSharedValue(0);
  const tabLayouts = useRef<Array<{ x: number; width: number } | null>>([null, null, null, null]);

  function setIndicator(x: number, width: number, animate: boolean) {
    const target = x + width / 2 - INDICATOR_WIDTH / 2;
    indicatorX.value = animate
      ? withTiming(target, { duration: 420, easing: Easing.inOut(Easing.cubic) })
      : target;
  }

  function reportTabLayout(index: number, x: number, width: number) {
    tabLayouts.current[index] = { x, width };
    if (index === activeIndex) setIndicator(x, width, false);
  }

  useEffect(() => {
    const layout = tabLayouts.current[activeIndex];
    if (layout) setIndicator(layout.x, layout.width, true);
  }, [activeIndex]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  function handleTabPress(tab: TabDef) {
    if (fabOpen) closeFab();
    if (!isActive(tab)) haptics.light();
    router.push(tab.route as Parameters<typeof router.push>[0]);
  }

  function handleFabPress() {
    haptics.light();
    fabOpen ? closeFab() : openFab();
  }

  // Web fakes the frosted look with a CSS backdrop-filter over a translucent
  // fill; native gets a real frosted-glass effect via expo-blur (matches the
  // "barra flotante transparente y difuminada tipo iOS" ask from QA).
  // Border and shadow live on a separate, non-clipped wrapper (see
  // `islandWrap`) so the glass edge-highlight and drop shadow read clearly —
  // `overflow:hidden` on the island itself (needed to clip the blur to the
  // rounded pill) would otherwise cut the shadow off on Android.
  const islandBg = isDark ? 'rgba(26,26,22,0.68)' : 'rgba(255,255,255,0.68)';
  const islandBgWeb = isDark ? 'rgba(26,26,22,0.92)' : 'rgba(255,255,255,0.92)';
  const glassBorder = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.7)';
  // Android: barra sólida del color de las tarjetas (pedido del usuario,
  // 2026-10-14). El blur experimental de expo-blur (dimezisBlurView) no
  // desenfoca nada en el Samsung A14 —se probó con 4× de radio y se veía igual
  // de nítido—, así que la barra quedaba casi transparente. iOS conserva el vidrio.
  const solidAndroid = Platform.OS === 'android';
  const IslandContainer = (Platform.OS === 'ios' ? BlurView : View) as React.ComponentType<Record<string, unknown>>;
  const islandTint: 'dark' | 'light' = isDark ? 'dark' : 'light';
  const islandContainerProps = Platform.OS === 'web'
    ? { style: [styles.island, { backgroundColor: islandBgWeb, borderColor: glassBorder, backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' } as object] }
    : solidAndroid
    ? { style: [styles.island, { backgroundColor: colors.surface, borderColor: colors.border }] }
    : {
        style: [styles.island, { borderColor: glassBorder }],
        // En Android, `intensity` también fija la opacidad del tinte blanco/negro
        // que se superpone (fórmula: alpha = intensity/100 * 0.78) — con 90 quedaba
        // ~70% opaco y tapaba el blur real de abajo, se veía "pintado" en vez de vidrio.
        intensity: Platform.OS === 'ios' ? 55 : 40,
        tint: islandTint,
        // En Android, expo-blur no aplica blur real por defecto (solo un
        // color de fondo plano) a menos que se pida este método explícito,
        // basado en la librería BlurView de Dimezis.
        ...(Platform.OS === 'android' ? { experimentalBlurMethod: 'dimezisBlurView' as const } : {}),
      };

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'box-none' }]}>
      {/* Island pill — shadow lives on this outer wrapper (no overflow:hidden,
          so it isn't clipped); the inner IslandContainer clips the blur to
          the rounded shape. Together with the light glass border above, this
          is what sells the "floating glass" read instead of a flat tint. */}
      <View
        style={[
          styles.islandWrap,
          { bottom: islandBottom, backgroundColor: 'transparent' },
          Platform.select({
            web: { boxShadow: isDark ? '0 8px 28px rgba(0,0,0,0.45)' : '0 8px 28px rgba(60,50,40,0.18)' } as object,
            default: {
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: isDark ? 0.5 : 0.16,
              shadowRadius: 18,
              elevation: 8,
            },
          }),
        ]}
      >
        <IslandContainer {...islandContainerProps} accessibilityRole="tablist">
          {Platform.OS === 'ios' && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: islandBg }]} pointerEvents="none" />
          )}
          <Animated.View
            style={[styles.indicator, { width: INDICATOR_WIDTH, backgroundColor: colors.primary }, indicatorStyle]}
          />

          <TabItem
            tab={TABS[0]}
            active={isActive(TABS[0])}
            onPress={() => handleTabPress(TABS[0])}
            onMeasured={(x, w) => reportTabLayout(0, x, w)}
          />
          <TabItem
            tab={TABS[1]}
            active={isActive(TABS[1])}
            onPress={() => handleTabPress(TABS[1])}
            onMeasured={(x, w) => reportTabLayout(1, x, w)}
          />

          {/* Spacer — reserves the FAB's footprint in the row; the real FAB
              renders as an absolute sibling below so it isn't clipped by the
              blurred pill's overflow:hidden (it overflows the pill on purpose). */}
          <View style={styles.fabSpacer} pointerEvents="none" />

          <TabItem
            tab={TABS[2]}
            active={isActive(TABS[2])}
            onPress={() => handleTabPress(TABS[2])}
            onMeasured={(x, w) => reportTabLayout(2, x, w)}
          />
          <TabItem
            tab={TABS[3]}
            active={isActive(TABS[3])}
            onPress={() => handleTabPress(TABS[3])}
            onMeasured={(x, w) => reportTabLayout(3, x, w)}
          />
        </IslandContainer>
      </View>

      {/* Central FAB — floats above the pill, halo in the brand accent color.
          Rendered outside the (now-clipped) island so it can overflow it. */}
      <View
        pointerEvents="box-none"
        style={[styles.fabWrap, { bottom: islandBottom + ISLAND_HEIGHT - FAB_SIZE / 2 }]}
      >
        <Pressable
          style={[
            styles.fab,
            { backgroundColor: colors.primary },
          ]}
          onPress={handleFabPress}
          accessibilityLabel="Nueva transacción"
          accessibilityRole="button"
          hitSlop={4}
        >
          <Animated.View style={fabIconStyle}>
            <Ionicons name="add" size={28} color="#FAF7F2" />
          </Animated.View>
        </Pressable>
      </View>

      {/* FAB options — a regular bottom sheet, rendered last so it covers
          the pill/FAB while open instead of floating oddly above/behind it. */}
      <FabSheet />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  islandWrap: {
    position: 'absolute',
    left: 28,
    right: 28,
    height: ISLAND_HEIGHT,
    borderRadius: ISLAND_HEIGHT / 2,
    zIndex: 1,
  },
  island: {
    height: ISLAND_HEIGHT,
    borderRadius: ISLAND_HEIGHT / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 2,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  fabSpacer: {
    width: FAB_SIZE + 12,
  },
  fabWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 2,
  },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // FAB options — a regular bottom sheet, same surface/border language as
  // ConfirmDialog elsewhere in the app.
  sheetBackdrop: {
    zIndex: 4,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 10,
    paddingHorizontal: 20,
    zIndex: 5,
    overflow: 'hidden',
  },
  sheetGlass: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetGrabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 13,
    fontFamily: FontFamily.semiBold,
    letterSpacing: 1,
    marginBottom: 4,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
  },
  sheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetRowLabel: {
    flex: 1,
    fontSize: 16,
    fontFamily: FontFamily.medium,
  },
});

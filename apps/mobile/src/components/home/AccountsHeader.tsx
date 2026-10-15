import { useEffect, useRef } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily, Shadow } from '@/src/theme';
import { UserAvatar } from '@/src/components/ui/UserAvatar';
import { ComingSoon } from '@/src/components/ui/ComingSoon';

/**
 * Encabezado de Inicio al estilo Mercado Pago (ver spec "pestañas de cuentas"
 * en CLAUDE.md): bloque de color con corte diagonal, saludo, pestañas tipo
 * carpeta pegadas a una tarjeta de saldo, y tres accesos rápidos.
 * Es puramente visual: Inicio calcula los números y decide qué mostrar.
 */

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type AccountTab = { id: string; label: string };

export type QuickAction = { icon: IconName; label: string; onPress: () => void };

/** Partes de la línea debajo del monto; `tone` pinta el tramo de verde/rojo. */
export type SublinePart = { text: string; tone?: 'in' | 'out' | 'strong' };

export type AccountHero = {
  /** Texto chico arriba del monto (ej. "A pagar en tus tarjetas"). */
  caption?: string;
  amount: number;
  subline: SublinePart[];
  actions: QuickAction[];
  onDetail?: () => void;
  /** Pestaña bloqueada: en vez del monto se ve el cartel "Próximamente" con este texto. */
  comingSoon?: string;
};

type Props = {
  firstName: string;
  /** "Buenos días" / "Buenas tardes" / "Buenas noches". */
  greeting: string;
  /** Para animar la hamburguesa → X según el sidebar esté abierto. */
  menuOpen: boolean;
  avatarLetter: string;
  /** users.avatar_url (ruta en el bucket); si no hay, se muestra la inicial. */
  avatarPath?: string | null;
  unreadCount?: number;
  onAvatar: () => void;
  onMenu: () => void;
  onNotifications: () => void;

  tabs: AccountTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  hero: AccountHero;

  hidden: boolean;
  onToggleHidden: () => void;

  /** Botón redondo Personal/Hogar — solo si el usuario tiene hogar. */
  household?: { active: boolean; onToggle: () => void } | null;

  /** Para registrar la tira de pestañas como zona sin swipe entre pantallas. */
  tabsZoneRef?: React.RefObject<View | null>;
  onTabsLayout?: () => void;
};

const SCREEN_WIDTH = Dimensions.get('window').width;
const BRAND_WIDTH = Math.ceil(SCREEN_WIDTH) + 4;
const BRAND_HEIGHT = 390;
const HIDDEN = '••••••';

function splitAmount(n: number) {
  const abs = Math.abs(n);
  const int = Math.floor(abs);
  const cents = Math.round((abs - int) * 100);
  return {
    negative: n < 0,
    int: int.toLocaleString('es-AR'),
    // Sin ",00": "$ 85.000" se lee mejor que "$ 85.000⁰⁰".
    cents: cents > 0 ? String(cents).padStart(2, '0') : null,
  };
}

export function AccountsHeader(props: Props) {
  const { colors, isDark } = useTheme();

  // Progreso 0→1 de la animación hamburguesa → X (igual que antes del
  // rediseño): reacciona al sidebar, que también se cierra desde su overlay.
  const menuProgress = useSharedValue(0);
  useEffect(() => {
    menuProgress.value = withTiming(props.menuOpen ? 1 : 0, { duration: 220 });
  }, [props.menuOpen]);
  const menuLineTopStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(menuProgress.value, [0, 1], [0, 8]) },
      { rotate: `${interpolate(menuProgress.value, [0, 1], [0, 45])}deg` },
    ],
  }));
  const menuLineMiddleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(menuProgress.value, [0, 1], [1, 0]),
    width: interpolate(menuProgress.value, [0, 1], [17, 0]),
  }));
  const menuLineBottomStyle = useAnimatedStyle(() => ({
    width: interpolate(menuProgress.value, [0, 1], [12, 24]),
    transform: [
      { translateY: interpolate(menuProgress.value, [0, 1], [0, -8]) },
      { rotate: `${interpolate(menuProgress.value, [0, 1], [0, -45])}deg` },
    ],
  }));
  const haptics = useHaptics();
  const tabsScrollRef = useRef<ScrollView>(null);
  const tabX = useRef<Record<string, number>>({});

  const brand = isDark ? '#1B4A30' : colors.primary;
  const accent = isDark ? '#7FCB9C' : colors.primary;
  const tileBg = isDark ? '#20352A' : colors.primaryLight;
  const activeIndex = props.tabs.findIndex((t) => t.id === props.activeTab);

  // Al cambiar de pestaña (incluso desde una tarjeta de abajo), que quede visible.
  useEffect(() => {
    const x = tabX.current[props.activeTab];
    if (x !== undefined) tabsScrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, [props.activeTab]);

  const { negative, int, cents } = splitAmount(props.hero.amount);
  const s = styles;

  return (
    <View style={s.root}>
      {/* Verde por encima del contenido: es lo que se ve si la pantalla se
          estira o rebota hacia abajo (si no, aparece el fondo crema y el
          encabezado se ve "cortado"). */}
      <View style={[s.overscroll, { backgroundColor: brand }]} />

      {/* Fondo de color: más bajo a la izquierda, como MP. Se pasa 2px de cada
          borde: con el ancho exacto de pantalla quedaba una línea de píxeles
          sin pintar arriba a la derecha por redondeo de subpíxeles. */}
      <Svg width={BRAND_WIDTH} height={BRAND_HEIGHT} style={s.brandBg}>
        <Polygon points={`0,0 ${BRAND_WIDTH},0 ${BRAND_WIDTH},${BRAND_HEIGHT * 0.62} 0,${BRAND_HEIGHT}`} fill={brand} />
      </Svg>

      {/* Encabezado y saludo como eran antes del rediseño (hamburguesa animada,
          campanita, avatar cuadrado; "BUENOS DÍAS" + nombre grande). Solo
          cambia el color del texto, que va en blanco sobre el verde. */}
      <View style={s.topRow}>
        <Pressable
          style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.5 }]}
          onPress={() => { haptics.light(); props.onMenu(); }}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
          accessibilityLabel="Abrir menú"
        >
          <Animated.View style={[s.hamburgerLine, menuLineTopStyle]} />
          <Animated.View style={[s.hamburgerLine, menuLineMiddleStyle]} />
          <Animated.View style={[s.hamburgerLine, menuLineBottomStyle]} />
        </Pressable>

        <View style={s.headerRight}>
          <Pressable
            style={s.notifBtn}
            hitSlop={8}
            onPress={() => { haptics.light(); props.onNotifications(); }}
            accessibilityLabel="Notificaciones"
          >
            <Ionicons name="notifications-outline" size={26} color="#FFFFFF" />
            {props.unreadCount ? (
              <View style={s.badge}><Text style={s.badgeText}>{props.unreadCount > 9 ? '9+' : props.unreadCount}</Text></View>
            ) : null}
          </Pressable>
          <Pressable
            style={({ pressed }) => [pressed && { opacity: 0.7 }]}
            onPress={() => { haptics.light(); props.onAvatar(); }}
            accessibilityLabel="Perfil"
          >
            <UserAvatar path={props.avatarPath} name={props.avatarLetter} size={38} radius={6} bg={colors.surface} letterColor={brand} />
          </Pressable>
        </View>
      </View>

      <View style={s.greeting}>
        <Text style={s.greetingOverline}>{props.greeting.toUpperCase()}</Text>
        <Text style={s.greetingName} numberOfLines={1}>{props.firstName || 'Bienvenido'}</Text>
      </View>

      {/* Pestañas tipo carpeta + tarjeta */}
      <View style={s.folder}>
        <View ref={props.tabsZoneRef} onLayout={props.onTabsLayout} collapsable={false}>
          <ScrollView
            ref={tabsScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingRight: props.household ? 64 : 0 }}
          >
            {props.tabs.map((tab) => {
              const active = tab.id === props.activeTab;
              return (
                <Pressable
                  key={tab.id}
                  onLayout={(e) => { tabX.current[tab.id] = e.nativeEvent.layout.x; }}
                  onPress={() => { if (!active) { haptics.light(); props.onTabChange(tab.id); } }}
                  style={[s.tab, active && { backgroundColor: colors.surface }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[s.tabLabel, active ? { color: colors.textPrimary, fontFamily: FontFamily.bold } : null]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {props.household && (
          <Pressable
            onPress={() => { haptics.medium(); props.household?.onToggle(); }}
            style={({ pressed }) => [
              s.ctxBtn,
              { backgroundColor: colors.surface, borderColor: brand },
              pressed && { transform: [{ scale: 0.95 }] },
            ]}
            accessibilityLabel={props.household.active ? 'Ver lo personal' : 'Ver el hogar'}
          >
            <Ionicons name={props.household.active ? 'home' : 'person'} size={22} color={accent} />
          </Pressable>
        )}

        <View style={[s.card, { backgroundColor: colors.surface, borderTopLeftRadius: activeIndex === 0 ? 0 : 24 }]}>
          <Animated.View key={props.activeTab} entering={FadeIn.duration(220)} style={{ gap: 16 }}>
            {props.hero.comingSoon ? (
              <View style={s.bleed}><ComingSoon body={props.hero.comingSoon} /></View>
            ) : (<>
            {props.hero.caption ? (
              <Text style={[s.caption, { color: colors.textSecondary }]}>{props.hero.caption}</Text>
            ) : null}

            <View style={s.amountRow}>
              <View style={s.amount}>
                <Text style={[s.amountMain, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                  {props.hidden ? `$ ${HIDDEN}` : `${negative ? '−' : ''}$ ${int}`}
                </Text>
                {!props.hidden && cents ? (
                  <Text style={[s.amountCents, { color: colors.textPrimary }]}>{cents}</Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => { haptics.light(); props.onToggleHidden(); }}
                hitSlop={10}
                accessibilityLabel={props.hidden ? 'Mostrar saldos' : 'Ocultar saldos'}
              >
                <Ionicons name={props.hidden ? 'eye-off-outline' : 'eye-outline'} size={24} color={accent} />
              </Pressable>
              <View style={{ flex: 1 }} />
              {props.hero.onDetail && (
                <Pressable onPress={() => { haptics.light(); props.hero.onDetail?.(); }} hitSlop={10} accessibilityLabel="Ver detalle">
                  <Ionicons name="chevron-forward" size={22} color={accent} />
                </Pressable>
              )}
            </View>

            {props.hero.subline.length > 0 && (
              <Text style={[s.subline, { color: colors.textPrimary }]}>
                {props.hero.subline.map((part, i) => (
                  <Text
                    key={i}
                    style={
                      part.tone === 'in' ? { color: colors.income, fontFamily: FontFamily.semiBold }
                      : part.tone === 'out' ? { color: colors.expense, fontFamily: FontFamily.semiBold }
                      : part.tone === 'strong' ? { fontFamily: FontFamily.semiBold }
                      : undefined
                    }
                  >
                    {props.hidden && part.tone ? '••••' : part.text}
                  </Text>
                ))}
              </Text>
            )}

            <View style={s.tiles}>
              {props.hero.actions.map((a) => (
                <Pressable
                  key={a.label}
                  onPress={() => { haptics.light(); a.onPress(); }}
                  style={({ pressed }) => [s.tile, { backgroundColor: tileBg }, pressed && { opacity: 0.75 }]}
                >
                  <Ionicons name={a.icon} size={25} color={accent} />
                  <Text style={[s.tileLabel, { color: accent }]} numberOfLines={1}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
            </>)}
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 16, paddingTop: 24 },
  brandBg: { position: 'absolute', top: -2, left: -2 },
  overscroll: { position: 'absolute', top: -600, left: -2, right: -2, height: 602 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuBtn: { width: 38, height: 38, gap: 6, justifyContent: 'center' },
  hamburgerLine: { width: 24, height: 2, backgroundColor: '#FFFFFF', borderRadius: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  notifBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 38, height: 38, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 15, fontFamily: FontFamily.bold },
  greeting: { gap: 2, paddingTop: 10 },
  greetingOverline: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2, color: 'rgba(255,255,255,0.75)' },
  greetingName: { fontSize: 30, fontFamily: FontFamily.bold, letterSpacing: -0.5, lineHeight: 34, color: '#FFFFFF' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#D6362B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontFamily: FontFamily.bold },

  folder: { marginTop: 22 },
  tab: {
    paddingHorizontal: 15,
    paddingTop: 13,
    paddingBottom: 12,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  tabLabel: { fontSize: 15.5, fontFamily: FontFamily.medium, color: 'rgba(255,255,255,0.8)' },
  ctxBtn: {
    position: 'absolute',
    right: -6,
    top: -8,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    ...Shadow.md,
  },
  // Sin sombra a propósito: en Android la elevación se dibuja también en el
  // borde superior y quedaba una línea oscura entre la pestaña y la tarjeta.
  // Pestaña activa + tarjeta tienen que leerse como una sola pieza.
  card: {
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
  },
  // El cartel ocupa la tarjeta entera (sin su relleno) y las cintas se recortan en sus bordes.
  bleed: { marginHorizontal: -18, marginTop: -22, marginBottom: -18, borderRadius: 24, overflow: 'hidden' },
  caption: { fontSize: 13.5, fontFamily: FontFamily.medium, marginBottom: -8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amount: { flexDirection: 'row', alignItems: 'flex-start', flexShrink: 1 },
  amountMain: { fontSize: 36, fontFamily: FontFamily.bold, letterSpacing: -1, lineHeight: 42 },
  amountCents: { fontSize: 17, fontFamily: FontFamily.bold, marginTop: 4, marginLeft: 2 },
  subline: { fontSize: 14, fontFamily: FontFamily.regular, marginTop: -6, lineHeight: 20 },
  tiles: { flexDirection: 'row', gap: 9 },
  tile: {
    flex: 1,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 8,
  },
  tileLabel: { fontSize: 13.5, fontFamily: FontFamily.semiBold },
});

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { formatCurrency, parseYMD } from '@fiaka/shared';

import { TransactionsService, type LocalTransaction } from '@/src/services/transactions.service';
import { BudgetService, type BudgetRow } from '@/src/services/budget.service';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { InstallmentsService } from '@/src/services/installments.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily, Shadow } from '@/src/theme';
import { registerSwipeExclusionZone, unregisterSwipeExclusionZone } from '@/src/utils/swipeExclusionZones';
import { DonutChart, DONUT_COLORS } from '@/src/components/ui/DonutChart';
import { CreditCardFace, CARD_ASPECT_RATIO } from '@/src/components/ui/CreditCardFace';
import { bankById } from '@/src/constants/banks';
import type { PaymentMethod } from '@fiaka/shared';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const SCREEN_WIDTH = Dimensions.get('window').width;
const CONTENT_PAD = 20;
const CARD_WIDTH = SCREEN_WIDTH - CONTENT_PAD * 2;
// Alto fijo compartido por las dos páginas del carrusel de gráficos
// (Egresos/Ingresos) — sin esto, la de menos categorías queda más chata
// al deslizar entre ellas.
const CHART_PAGE_HEIGHT = 260;

// El carrusel de tarjetas de crédito usa un ancho de ítem menor al del
// viewport a propósito: así siempre asoma una porción de la tarjeta
// siguiente dentro del mismo viewport, sin necesidad de "romper" el padding
// del contenido. Antes cada tarjeta ocupaba CARD_WIDTH completo y sin gap,
// por lo que pasar de una tarjeta a otra se sentía como un corte de color
// abrupto en vez de un swipe entre objetos distintos.
const CARD_GAP = 12;
const CARD_PEEK = 28;
const CARD_ITEM_WIDTH = CARD_WIDTH - CARD_PEEK;
const CARD_SNAP_INTERVAL = CARD_ITEM_WIDTH + CARD_GAP;
// Alto real de tarjeta ISO (85.60mm × 53.98mm) a partir del ancho del ítem,
// en vez de un alto fijo — así se ve como una tarjeta física de verdad.
const CARD_TILE_HEIGHT = CARD_ITEM_WIDTH / CARD_ASPECT_RATIO;

const MONTHS = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre',
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

// ─── Types ───────────────────────────────────────────────────────────────────

type MonthSummary = { totalIngresos: number; totalEgresos: number; balance: number };
type CategorySlice = { nombre: string; icono: string; color: string; total: number };

// ─── Animated helpers ────────────────────────────────────────────────────────

function FadeUp({ delay, children }: { delay: number; children: React.ReactNode }) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 22, stiffness: 220 }));
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

function InsightDot({ active, activeColor, inactiveColor }: { active: boolean; activeColor: string; inactiveColor: string }) {
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, { duration: 150 });
  }, [active]);

  const style = useAnimatedStyle(() => ({
    width: 5 + progress.value * 9,
    backgroundColor: interpolateColor(progress.value, [0, 1], [inactiveColor, activeColor]),
  }));

  return <Animated.View style={[{ height: 5, borderRadius: 2.5 }, style]} />;
}

const DONUT_SIZE = 132;

function DonutCard({ title, data, progress, colors, s, emptyMessage, statLabel, statValue, style }: {
  title: string;
  data: CategorySlice[];
  progress: SharedValue<number>;
  colors: ReturnType<typeof useTheme>['colors'];
  s: ReturnType<typeof styles>;
  emptyMessage: string;
  statLabel?: string;
  statValue?: string;
  style?: object;
}) {
  const total = data.reduce((sum, d) => sum + d.total, 0) || 1;
  return (
    <View style={[s.card, { borderColor: colors.border }, style]}>
      <View style={s.cardHeader}>
        <Text style={[s.cardTitle, { color: colors.textPrimary }]}>{title}</Text>
      </View>

      {/* flex:1 + justifyContent:'center' centra la dona+leyenda en el
          espacio disponible — sin esto, una categoría sola (leyenda de una
          sola fila) quedaba pegada arriba con un hueco vacío grande abajo
          en vez de acompañar el alto parejo de las 3 páginas del carrusel. */}
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {data.length === 0 ? (
          <Text style={[s.donutEmpty, { color: colors.textTertiary }]}>{emptyMessage}</Text>
        ) : (
          <View style={s.donutRow}>
            <DonutChart data={data} progress={progress} trackColor={colors.border} />
            <View style={s.donutLegend}>
              {data.slice(0, 6).map((c, i) => {
                const pct = Math.round((c.total / total) * 100);
                return (
                  <View key={c.nombre + i} style={s.donutLegendRow}>
                    <View style={[s.legendDot, { backgroundColor: c.color ?? DONUT_COLORS[i % DONUT_COLORS.length] }]} />
                    <Text style={[s.donutLegendLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                      {c.icono} {c.nombre}
                    </Text>
                    <Text style={[s.donutLegendPct, { color: colors.textTertiary }]}>{pct}%</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {statLabel && statValue && (
        <View style={[s.donutStatsRow, { borderTopColor: colors.border }]}>
          <Text style={[s.donutStatLabel, { color: colors.textTertiary }]}>{statLabel}</Text>
          <Text style={[s.donutStatValue, { color: colors.textPrimary }]}>{statValue}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const haptics = useHaptics();
  const { user } = useAuthStore();
  const { currentHousehold, isHouseholdContext, setHouseholdContext } = useHouseholdStore();
  const openSidebar = useSidebarStore(s => s.open);
  const sidebarOpen = useSidebarStore(s => s.isOpen);

  // Progreso 0→1 de la animación hamburguesa → X, según el sidebar esté
  // cerrado o abierto (el sidebar puede cerrarse desde su propio overlay,
  // no solo desde este botón, así que reacciona al store en vez de a un
  // toggle local).
  const menuProgress = useSharedValue(0);
  useEffect(() => {
    menuProgress.value = withTiming(sidebarOpen ? 1 : 0, { duration: 220 });
  }, [sidebarOpen]);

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

  const [summary, setSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [prevSummary, setPrevSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategorySlice[]>([]);
  const [incomeCategoryBreakdown, setIncomeCategoryBreakdown] = useState<CategorySlice[]>([]);
  const [recentTxs, setRecentTxs] = useState<LocalTransaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [cards, setCards] = useState<{ card: PaymentMethod; total: number; fecha: string | null }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [displayBalance, setDisplayBalance] = useState(0);
  const [insightIndex, setInsightIndex] = useState(0);
  const [chartIndex, setChartIndex] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);

  const prevBalanceRef = useRef(0);
  const insightZoneRef = useRef<View>(null);
  const chartZoneRef = useRef<View>(null);
  const cardZoneRef = useRef<View>(null);
  const donutProgress = useSharedValue(0);
  const incomeDonutProgress = useSharedValue(0);
  const contextSwitchOpacity = useSharedValue(1);

  useEffect(() => {
    return () => {
      unregisterSwipeExclusionZone('home-insights');
      unregisterSwipeExclusionZone('home-chart-slider');
      unregisterSwipeExclusionZone('home-cards-slider');
    };
  }, []);

  // Las zonas de exclusión guardan coordenadas absolutas de pantalla, así que
  // hay que re-medirlas cuando la página scrollea: `onLayout` solo se dispara si
  // cambia el layout DENTRO del padre, no cuando el ScrollView se desplaza, y una
  // zona desfasada hace que el swipe entre pestañas se robe el gesto del carrusel.
  const lastMeasureRef = useRef(0);
  const measureSwipeZones = useCallback(() => {
    insightZoneRef.current?.measureInWindow((x, y, width, height) => {
      registerSwipeExclusionZone('home-insights', { x, y, width, height });
    });
    chartZoneRef.current?.measureInWindow((x, y, width, height) => {
      registerSwipeExclusionZone('home-chart-slider', { x, y, width, height });
    });
    cardZoneRef.current?.measureInWindow((x, y, width, height) => {
      registerSwipeExclusionZone('home-cards-slider', { x, y, width, height });
    });
  }, []);

  const handleOuterScroll = useCallback(() => {
    const now = Date.now();
    if (now - lastMeasureRef.current < 80) return;
    lastMeasureRef.current = now;
    measureSwipeZones();
  }, [measureSwipeZones]);

  const isFirstContextRender = useRef(true);
  useEffect(() => {
    if (isFirstContextRender.current) { isFirstContextRender.current = false; return; }
    contextSwitchOpacity.value = withSequence(
      withTiming(0.35, { duration: 130 }),
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [isHouseholdContext]);

  const contextSwitchStyle = useAnimatedStyle(() => ({ opacity: contextSwitchOpacity.value }));

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const prevMonthYear = curMonth === 1 ? curYear - 1 : curYear;
  const prevMonthNum = curMonth === 1 ? 12 : curMonth - 1;
  const monthLabel = MONTHS[now.getMonth()] ?? '';

  async function loadData() {
    if (!user) return;
    const householdId = currentHousehold?.id;
    const useHousehold = isHouseholdContext && !!householdId;
    try {
      const [[cur, prev], recent, breakdown, incomeBreakdown] = await Promise.all([
        useHousehold
          ? Promise.all([
              TransactionsService.getHouseholdMonthSummary(householdId, curYear, curMonth),
              TransactionsService.getHouseholdMonthSummary(householdId, prevMonthYear, prevMonthNum),
            ])
          : Promise.all([
              TransactionsService.getMonthSummary(user.id, curYear, curMonth),
              TransactionsService.getMonthSummary(user.id, prevMonthYear, prevMonthNum),
            ]),
        useHousehold
          ? TransactionsService.getHouseholdRecent(householdId, 5)
          : TransactionsService.getRecent(user.id, 5),
        useHousehold
          ? TransactionsService.getHouseholdCategoryBreakdown(householdId, curYear, curMonth, 'egreso')
          : TransactionsService.getCategoryBreakdown(user.id, curYear, curMonth, 'egreso'),
        useHousehold
          ? TransactionsService.getHouseholdCategoryBreakdown(householdId, curYear, curMonth, 'ingreso')
          : TransactionsService.getCategoryBreakdown(user.id, curYear, curMonth, 'ingreso'),
      ]);

      setSummary(cur);
      setPrevSummary(prev);
      setRecentTxs(recent as LocalTransaction[]);
      setCategoryBreakdown(breakdown);
      setIncomeCategoryBreakdown(incomeBreakdown);

      donutProgress.value = 0;
      incomeDonutProgress.value = 0;
      donutProgress.value = withDelay(200, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
      incomeDonutProgress.value = withDelay(200, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    } catch { /* silent */ }

    // Budget bars — household-level, independent fetch
    if (currentHousehold?.id) {
      try {
        const bs = await BudgetService.getForHousehold(currentHousehold.id);
        setBudgets(bs.sort((a, b) => b.porcentaje - a.porcentaje).slice(0, 3));
      } catch { /* silent — section just hides */ }
    } else {
      setBudgets([]);
    }

    // Tarjetas de crédito — siempre personales, independiente del contexto Hogar
    try {
      const pms = await PaymentMethodService.getCards(user.id);
      if (pms.length === 0) {
        setCards([]);
      } else {
        const hoy = todayISO();
        const withTotals = await Promise.all(
          pms.map(async (pm) => {
            try {
              const { total, fecha } = await InstallmentsService.getNextStatementTotal(pm.id, hoy);
              return { card: pm, total, fecha };
            } catch {
              return { card: pm, total: 0, fecha: null };
            }
          }),
        );
        setCards(withTotals);
      }
    } catch { /* silent — la sección simplemente se oculta */ }
  }

  // Counter animation for balance
  useEffect(() => {
    const target = summary.balance;
    if (target === prevBalanceRef.current) return;
    const start = prevBalanceRef.current;
    prevBalanceRef.current = target;
    const steps = 28;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      const t = step / steps;
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayBalance(Math.round(start + (target - start) * eased));
      if (step >= steps) { clearInterval(timer); setDisplayBalance(target); }
    }, 14);
    return () => clearInterval(timer);
  }, [summary.balance]);

  useEffect(() => { loadData(); }, [user, isHouseholdContext]);
  useFocusEffect(useCallback(() => { loadData(); }, [user, currentHousehold?.id, isHouseholdContext]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [user, currentHousehold?.id, isHouseholdContext]);

  // ── Derived values ────────────────────────────────────────────────────────

  const balanceTrend = (() => {
    if (prevSummary.balance === 0) return null;
    const raw = Math.round(((summary.balance - prevSummary.balance) / Math.abs(prevSummary.balance)) * 100);
    if (!isFinite(raw) || Math.abs(raw) > 999) return null;
    return raw;
  })();

  const topCategory = (() => {
    const counts: Record<string, number> = {};
    for (const tx of recentTxs) {
      if (tx.tipo === 'egreso') {
        const k = tx.categories?.nombre ?? 'Gasto';
        counts[k] = (counts[k] ?? 0) + tx.monto;
      }
    }
    const entries = Object.entries(counts).sort(([, a], [, b]) => b - a);
    return entries[0]?.[0] ?? null;
  })();

  const daysInMonth = new Date(curYear, curMonth, 0).getDate();
  const daysElapsed = now.getDate();
  const avgDailySpend = summary.totalEgresos > 0 ? summary.totalEgresos / daysElapsed : 0;
  const monthProjection = avgDailySpend > 0 ? Math.round(avgDailySpend * daysInMonth) : null;
  const currency = user?.moneda_preferida ?? 'ARS';

  const insights: Array<{ overline: string; body: string; bold?: string }> = [];
  if (topCategory) {
    insights.push({ overline: 'ESTE MES', body: 'Tu gasto mayor fue en ', bold: topCategory });
  }
  if (balanceTrend !== null) {
    const dir = balanceTrend >= 0 ? 'mejor' : 'peor';
    insights.push({
      overline: 'VS. MES ANTERIOR',
      body: `Balance ${dir} que en ${MONTHS[prevMonthNum - 1] ?? ''}: `,
      bold: `${balanceTrend >= 0 ? '+' : ''}${balanceTrend}%`,
    });
  }
  if (monthProjection !== null && daysElapsed >= 3 && daysElapsed < daysInMonth) {
    // El número final por sí solo resultaba confuso — sin el ancla ("gastaste
    // $X en N días") el salto a la proyección de todo el mes parecía sacado
    // de la nada, sobre todo si esos días tuvieron un gasto grande puntual.
    insights.push({
      overline: 'PROYECCIÓN',
      body: `Gastaste ${formatCurrency(summary.totalEgresos, currency)} en los primeros ${daysElapsed} días. A ese ritmo, terminarías el mes con `,
      bold: formatCurrency(monthProjection, currency),
    });
  }
  insights.push({ overline: 'CONSEJO', body: 'Registrá cada movimiento para ver tus patrones de gasto.' });

  const firstName = user?.apodo ?? user?.nombre?.split(' ')[0] ?? '';
  const avatarLetter = firstName[0]?.toUpperCase() ?? 'U';
  const householdName = currentHousehold?.nombre ?? 'Hogar';
  const balancePositive = displayBalance >= 0;
  const balanceColor = balancePositive ? colors.income : colors.expense;

  const s = styles(colors);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={handleOuterScroll}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
      }
    >
      {/* ── Header ────────────────────────────────────────────────────── */}
      <FadeUp delay={0}>
        <View style={s.header}>
          <Pressable
            style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.5 }]}
            onPress={() => { haptics.light(); openSidebar(); }}
            hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
          >
            <Animated.View style={[s.hamburgerLine, menuLineTopStyle]} />
            <Animated.View style={[s.hamburgerLine, menuLineMiddleStyle]} />
            <Animated.View style={[s.hamburgerLine, menuLineBottomStyle]} />
          </Pressable>

          <View style={s.headerRight}>
            <Pressable
              style={s.notifBtn}
              hitSlop={8}
              onPress={() => { haptics.light(); router.push('/notifications' as Parameters<typeof router.push>[0]); }}
              accessibilityLabel="Notificaciones"
            >
              <Ionicons name="notifications-outline" size={26} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              style={({ pressed }) => [s.avatar, { backgroundColor: colors.primary }, pressed && { opacity: 0.7 }]}
              onPress={() => { haptics.light(); router.push('/(tabs)/perfil' as Parameters<typeof router.push>[0]); }}
            >
              <Text style={s.avatarLetter}>{avatarLetter}</Text>
            </Pressable>
          </View>
        </View>
      </FadeUp>

      {/* ── Greeting ──────────────────────────────────────────────────── */}
      <FadeUp delay={30}>
        <View style={s.greeting}>
          <Text style={[s.greetingOverline, { color: colors.textTertiary }]}>
            {getGreeting().toUpperCase()}
          </Text>
          <Text style={[s.greetingName, { color: colors.textPrimary }]}>
            {firstName || 'Bienvenido'}
          </Text>
        </View>
      </FadeUp>

      {/* ── Context Switcher ──────────────────────────────────────────── */}
      {currentHousehold && (
        <FadeUp delay={60}>
          <View style={s.switcherWrap}>
            <View style={[s.switcher, { borderColor: colors.textTertiary }]}>
              <Pressable
                style={[s.switcherBtn, !isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => { haptics.light(); setHouseholdContext(false); }}
              >
                <Text style={[s.switcherLabel, { color: !isHouseholdContext ? '#fff' : colors.textPrimary }]}>
                  Personal
                </Text>
              </Pressable>
              <Pressable
                style={[s.switcherBtn, isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => { haptics.light(); setHouseholdContext(true); }}
              >
                <Text style={[s.switcherLabel, { color: isHouseholdContext ? '#fff' : colors.textPrimary }]}>
                  {householdName}
                </Text>
              </Pressable>
            </View>
          </View>
        </FadeUp>
      )}

      {/* Este wrapper agrupa todo lo que depende del contexto Personal/Hogar para
          poder animarlo junto. Necesita repetir el `gap` del contentContainer:
          al ser un único hijo directo del ScrollView, el gap de `content` ya no
          separa las secciones que quedaron adentro. */}
      <Animated.View style={[{ gap: 20 }, contextSwitchStyle]}>
      {/* ── Balance Hero ──────────────────────────────────────────────── */}
      <FadeUp delay={90}>
        <View style={s.balanceSection}>
          <Text style={[s.balancePeriod, { color: colors.textTertiary }]}>
            BALANCE · {monthLabel.toUpperCase()} {curYear}
          </Text>
          <Text style={[s.balanceAmount, { color: balanceColor }]}>
            {balancePositive ? '' : '−'}{formatCurrency(Math.abs(displayBalance), currency)}
          </Text>
        </View>
      </FadeUp>

      {/* ── Cards Ingresos / Egresos ───────────────────────────────────── */}
      <FadeUp delay={130}>
        <View style={s.cardsRow}>
          <Pressable
            style={({ pressed }) => [s.summaryCard, { borderColor: colors.border }, pressed && { opacity: 0.8 }]}
            onPress={() => { haptics.medium(); router.push('/transaction/new?tipo=ingreso' as Parameters<typeof router.push>[0]); }}
          >
            <View style={s.summaryCardHeader}>
              <Text style={[s.summaryCardLabel, { color: colors.textTertiary }]}>INGRESOS</Text>
              <Ionicons name="add-circle-outline" size={14} color={colors.income} />
            </View>
            <Text style={[s.summaryCardValue, { color: colors.income }]}>
              {formatCurrency(summary.totalIngresos, currency)}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [s.summaryCard, { borderColor: colors.border }, pressed && { opacity: 0.8 }]}
            onPress={() => { haptics.medium(); router.push('/transaction/new?tipo=egreso' as Parameters<typeof router.push>[0]); }}
          >
            <View style={s.summaryCardHeader}>
              <Text style={[s.summaryCardLabel, { color: colors.textTertiary }]}>EGRESOS</Text>
              <Ionicons name="remove-circle-outline" size={14} color={colors.expense} />
            </View>
            <Text style={[s.summaryCardValue, { color: colors.expense }]}>
              {formatCurrency(summary.totalEgresos, currency)}
            </Text>
          </Pressable>
        </View>
      </FadeUp>

      {/* ── Insight Carrusel ──────────────────────────────────────────── */}
      <FadeUp delay={170}>
        <View
          ref={insightZoneRef}
          onLayout={measureSwipeZones}
        >
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={{ width: CARD_WIDTH }}
            decelerationRate="fast"
            scrollEventThrottle={16}
            onScroll={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / CARD_WIDTH);
              const clamped = Math.max(0, Math.min(idx, insights.length - 1));
              setInsightIndex((prev) => (prev === clamped ? prev : clamped));
            }}
          >
            {insights.map((insight, i) => (
              <View
                key={i}
                style={[
                  s.insightCard,
                  { width: CARD_WIDTH, backgroundColor: colors.insightBg },
                  i < insights.length - 1 && {
                    borderRightWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[s.insightOverline, { color: colors.textTertiary }]}>{insight.overline}</Text>
                <Text style={[s.insightBody, { color: colors.textPrimary }]}>
                  {insight.body}
                  {insight.bold && (
                    <Text style={[s.insightBold, { color: colors.textPrimary }]}>{insight.bold}</Text>
                  )}
                </Text>
              </View>
            ))}
          </ScrollView>

          {insights.length > 1 && (
            <View style={s.insightDots}>
              {insights.map((_, i) => (
                <InsightDot
                  key={i}
                  active={i === insightIndex}
                  activeColor={colors.primary}
                  inactiveColor={colors.border}
                />
              ))}
            </View>
          )}
        </View>
      </FadeUp>

      {/* ── Presupuestos Monarch ──────────────────────────────────────── */}
      {budgets.length > 0 && (
        <FadeUp delay={210}>
          <View style={[s.card, { borderColor: colors.border }]}>
            <View style={s.cardHeader}>
              <Text style={[s.cardTitle, { color: colors.textPrimary }]}>Presupuestos</Text>
              <Pressable onPress={() => router.push('/(tabs)/presupuestos' as Parameters<typeof router.push>[0])}>
                <Text style={[s.seeAll, { color: colors.primary }]}>Ver todos</Text>
              </Pressable>
            </View>

            {budgets.map((b, i) => {
              const barColor = b.porcentaje >= 100 ? colors.expense : b.porcentaje >= 80 ? colors.warning : colors.income;
              return (
                <View key={b.id} style={[s.budgetRow, i < budgets.length - 1 && { marginBottom: 14 }]}>
                  <View style={s.budgetTop}>
                    <Text style={[s.budgetName, { color: colors.textPrimary }]}>
                      {b.category.icono}{'  '}{b.category.nombre}
                    </Text>
                    <Text style={[s.budgetValues, { color: colors.textSecondary }]}>
                      {formatCurrency(b.gastado, currency)} / {formatCurrency(b.monto_limite, currency)}
                    </Text>
                  </View>
                  <View style={[s.budgetTrack, { backgroundColor: colors.border }]}>
                    <View
                      style={[
                        s.budgetFill,
                        {
                          width: `${Math.min(b.porcentaje, 100)}%` as `${number}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </FadeUp>
      )}

      {/* ── Tarjetas de crédito ───────────────────────────────────────── */}
      {cards.length > 0 && (
        <FadeUp delay={230}>
          <View
            ref={cardZoneRef}
            onLayout={measureSwipeZones}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ width: CARD_WIDTH }}
              decelerationRate="fast"
              snapToInterval={CARD_SNAP_INTERVAL}
              snapToAlignment="start"
              scrollEventThrottle={16}
              onScroll={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / CARD_SNAP_INTERVAL);
                const clamped = Math.max(0, Math.min(idx, cards.length - 1));
                setCardIndex((prev) => (prev === clamped ? prev : clamped));
              }}
            >
              {cards.map(({ card, total, fecha }, i) => {
                const bank = bankById(card.banco);
                const accent = card.color ?? bank?.color ?? colors.primary;
                const mesLabel = fecha ? MONTHS[Number(fecha.slice(5, 7)) - 1] ?? '' : null;
                return (
                  <Pressable
                    key={card.id}
                    style={{ width: CARD_ITEM_WIDTH, marginRight: i < cards.length - 1 ? CARD_GAP : 0 }}
                    onPress={() => { haptics.light(); router.push(`/cards/${card.id}` as Parameters<typeof router.push>[0]); }}
                  >
                    <CreditCardFace bank={bank} marca={card.marca} accent={accent} nombre={card.nombre} style={s.cardTile}>
                      <View style={s.cardTileFooter}>
                        <Text style={s.cardTileLabel}>
                          {mesLabel ? `PRÓXIMO RESUMEN · ${mesLabel.toUpperCase()}` : 'PRÓXIMO RESUMEN'}
                        </Text>
                        <Text style={s.cardTileAmount}>{formatCurrency(total, currency)}</Text>
                      </View>
                    </CreditCardFace>
                  </Pressable>
                );
              })}
            </ScrollView>

            {cards.length > 1 && (
              <View style={s.insightDots}>
                {cards.map((_, i) => (
                  <InsightDot
                    key={i}
                    active={i === cardIndex}
                    activeColor={colors.primary}
                    inactiveColor={colors.border}
                  />
                ))}
              </View>
            )}
          </View>
        </FadeUp>
      )}

      {/* ── Movimientos Recientes ─────────────────────────────────────── */}
      <FadeUp delay={250}>
        <View style={s.sectionHeader}>
          <Text style={[s.sectionLabel, { color: colors.textTertiary }]}>ÚLTIMOS MOVIMIENTOS</Text>
          <Pressable onPress={() => { haptics.light(); router.push('/(tabs)/personal'); }}>
            <Text style={[s.seeAll, { color: colors.primary }]}>Ver todos</Text>
          </Pressable>
        </View>
      </FadeUp>

      {recentTxs.length > 0 ? (
        <View style={[s.txList, { borderColor: colors.border }]}>
          {recentTxs.map((tx, i) => (
            <FadeUp key={tx.id} delay={290 + i * 40}>
              <Pressable
                style={({ pressed }) => [
                  s.txRow,
                  i < recentTxs.length - 1 && { borderBottomWidth: 0.5, borderBottomColor: colors.border },
                  pressed && { backgroundColor: colors.surfaceElevated },
                ]}
                onPress={() => { haptics.light(); router.push(`/transaction/${tx.id}` as Parameters<typeof router.push>[0]); }}
              >
                <View style={s.txInfo}>
                  <Text style={[s.txCategory, { color: colors.textPrimary }]} numberOfLines={1}>
                    {tx.categories?.nombre ?? (tx.tipo === 'ingreso' ? 'Ingreso' : 'Gasto')}
                  </Text>
                  {tx.descripcion ? (
                    <Text style={[s.txDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                      {tx.descripcion}
                    </Text>
                  ) : null}
                </View>
                <View style={s.txRight}>
                  <Text style={[s.txAmount, { color: tx.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                    {tx.tipo === 'ingreso' ? '+' : '−'}{formatCurrency(tx.monto, currency)}
                  </Text>
                  <Text style={[s.txDate, { color: colors.textTertiary }]}>
                    {parseYMD(tx.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color={colors.border} />
              </Pressable>
            </FadeUp>
          ))}
        </View>
      ) : (
        <FadeUp delay={290}>
          <View style={[s.txEmpty, { borderColor: colors.border }]}>
            <Ionicons name="receipt-outline" size={32} color={colors.textTertiary} />
            <Text style={[s.txEmptyTitle, { color: colors.textPrimary }]}>Sin movimientos este mes</Text>
            <Text style={[s.txEmptyText, { color: colors.textSecondary }]}>
              Usá el botón central para registrar tu primer movimiento
            </Text>
          </View>
        </FadeUp>
      )}

      {/* ── Gráficos: antes vivían en su propia tab, ahora acá ──────────── */}
      {/* Egresos, Ingresos y evolución del balance en un carrusel de 3
          páginas con puntos — mismo patrón que el slider de tarjetas de
          crédito de más abajo, en vez del toggle que ocultaba uno u otro. */}
      <FadeUp delay={420}>
        <View
          ref={chartZoneRef}
          onLayout={measureSwipeZones}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ width: CARD_WIDTH }}
            decelerationRate="fast"
            snapToInterval={CARD_SNAP_INTERVAL}
            snapToAlignment="start"
            scrollEventThrottle={16}
            onScroll={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / CARD_SNAP_INTERVAL);
              const clamped = Math.max(0, Math.min(idx, 1));
              setChartIndex((prev) => (prev === clamped ? prev : clamped));
            }}
          >
            <View style={{ width: CARD_ITEM_WIDTH, marginRight: CARD_GAP }}>
              <DonutCard
                title={`Egresos por categoría — ${monthLabel}`}
                data={categoryBreakdown}
                progress={donutProgress}
                colors={colors}
                s={s}
                emptyMessage="Todavía no registraste gastos este mes"
                statLabel={avgDailySpend > 0 ? 'Promedio diario' : undefined}
                statValue={avgDailySpend > 0 ? formatCurrency(Math.round(avgDailySpend), currency) : undefined}
                style={{ minHeight: CHART_PAGE_HEIGHT }}
              />
            </View>
            <View style={{ width: CARD_ITEM_WIDTH }}>
              <DonutCard
                title={`Ingresos por categoría — ${monthLabel}`}
                data={incomeCategoryBreakdown}
                progress={incomeDonutProgress}
                colors={colors}
                s={s}
                emptyMessage="Todavía no registraste ingresos este mes"
                style={{ minHeight: CHART_PAGE_HEIGHT }}
              />
            </View>
          </ScrollView>

          <View style={s.insightDots}>
            <InsightDot active={chartIndex === 0} activeColor={colors.primary} inactiveColor={colors.border} />
            <InsightDot active={chartIndex === 1} activeColor={colors.primary} inactiveColor={colors.border} />
          </View>
        </View>
      </FadeUp>
      </Animated.View>

      {/* Espacio para que el final del scroll (los dots del carrusel de
          gráficos) no quede tapado por la tab bar flotante (68px + margen). */}
      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: CONTENT_PAD, paddingBottom: 32, gap: 20 },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 16,
    },
    menuBtn: { width: 38, height: 38, gap: 6, justifyContent: 'center' },
    hamburgerLine: { width: 24, height: 2, backgroundColor: colors.textPrimary, borderRadius: 1 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    notifBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
    avatar: {
      width: 38, height: 38, borderRadius: 6,
      alignItems: 'center', justifyContent: 'center',
    },
    avatarLetter: { fontSize: 15, fontFamily: FontFamily.bold, color: '#FAF7F2' },

    // Greeting
    greeting: { gap: 2, paddingTop: 4 },
    greetingOverline: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    greetingName: {
      fontSize: 30,
      fontFamily: FontFamily.bold,
      letterSpacing: -0.5,
      lineHeight: 34,
    },

    // Switcher
    switcherWrap: { alignItems: 'flex-start' },
    switcher: { flexDirection: 'row', borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
    switcherBtn: { paddingHorizontal: 12, paddingVertical: 6 },
    switcherLabel: { fontSize: 12, fontFamily: FontFamily.semiBold },

    // Balance
    balanceSection: { gap: 2 },
    balancePeriod: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },
    balanceAmount: {
      fontSize: 48,
      fontFamily: FontFamily.bold,
      letterSpacing: -1.5,
      marginTop: 2,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },

    // Summary cards
    cardsRow: { flexDirection: 'row', gap: 10 },
    summaryCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 0.5,
      borderRadius: 6,
      padding: 14,
      gap: 6,
    },
    summaryCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    summaryCardLabel: { fontSize: 9, fontFamily: FontFamily.semiBold, letterSpacing: 1 },
    summaryCardValue: { fontSize: 20, fontFamily: FontFamily.bold, letterSpacing: -0.3 },

    // Insight carrusel
    insightCard: {
      borderRadius: 6,
      padding: 16,
      gap: 5,
    },
    insightOverline: {
      fontSize: 9,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.5,
    },
    insightBody: { fontSize: 15, fontFamily: FontFamily.regular, lineHeight: 21 },
    insightBold: { fontFamily: FontFamily.bold },
    insightDots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 8 },
    insightDot: { height: 5, borderRadius: 2.5 },

    // Tarjetas de crédito
    cardTile: {
      borderRadius: 16,
      padding: 18,
      minHeight: CARD_TILE_HEIGHT,
      justifyContent: 'space-between',
      ...Shadow.lg,
    },
    cardTileFooter: { marginTop: 14, gap: 2 },
    cardTileLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 9, fontFamily: FontFamily.semiBold, letterSpacing: 1 },
    cardTileAmount: { color: '#fff', fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: -0.5 },

    // Budget bars
    card: {
      backgroundColor: colors.surface,
      borderWidth: 0.5,
      borderRadius: 6,
      padding: 14,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 14,
    },
    cardTitle: { fontSize: 13, fontFamily: FontFamily.semiBold },
    budgetRow: {},
    budgetTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 5,
    },
    budgetName: { fontSize: 13, fontFamily: FontFamily.medium },
    budgetValues: { fontSize: 11, fontFamily: FontFamily.medium },
    budgetTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
    budgetFill: { height: '100%', borderRadius: 3 },

    // Section header
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    sectionLabel: { fontSize: 10, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },
    seeAll: { fontSize: 12, fontFamily: FontFamily.medium },

    // Transactions
    txList: {
      backgroundColor: colors.surface,
      borderWidth: 0.5,
      borderRadius: 6,
      overflow: 'hidden',
    },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 13,
      gap: 10,
      backgroundColor: colors.surface,
    },
    txInfo: { flex: 1, minWidth: 0, gap: 2 },
    txCategory: { fontSize: 15, fontFamily: FontFamily.medium },
    txDesc: { fontSize: 11, fontFamily: FontFamily.regular },
    txRight: { alignItems: 'flex-end', flexShrink: 0, gap: 2 },
    txAmount: { fontSize: 14, fontFamily: FontFamily.bold, letterSpacing: -0.2 },
    txDate: { fontSize: 10, fontFamily: FontFamily.regular },

    txEmpty: {
      backgroundColor: colors.surface,
      borderWidth: 0.5,
      borderRadius: 6,
      paddingVertical: 36,
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 8,
    },
    txEmptyTitle: { fontSize: 14, fontFamily: FontFamily.medium },
    txEmptyText: { fontSize: 12, fontFamily: FontFamily.regular, textAlign: 'center', lineHeight: 18 },

    // Donut
    legendDot: { width: 9, height: 9, borderRadius: 2 },
    donutEmpty: { fontSize: 13, fontFamily: FontFamily.regular, textAlign: 'center', paddingVertical: 20 },
    donutRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    donutLegend: { flex: 1, gap: 8 },
    donutLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    donutLegendLabel: { flex: 1, fontSize: 12, fontFamily: FontFamily.medium },
    donutLegendPct: { fontSize: 12, fontFamily: FontFamily.medium },
    donutStatsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 14,
      paddingTop: 14,
      borderTopWidth: 0.5,
    },
    donutStatLabel: { fontSize: 12, fontFamily: FontFamily.regular },
    donutStatValue: { fontSize: 13, fontFamily: FontFamily.semiBold },
  });

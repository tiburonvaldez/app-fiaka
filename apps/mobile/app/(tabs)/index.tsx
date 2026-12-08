import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { formatCurrency, formatWeekLabel, parseYMD, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { BudgetService, type BudgetRow } from '@/src/services/budget.service';
import { AlertsService } from '@/src/services/alerts.service';
import { WeeklyReportService } from '@/src/services/weeklyReport.service';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { AccountsService, type AccountBalance } from '@/src/services/accounts.service';
import { InstallmentsService } from '@/src/services/installments.service';
import { GoalService, type GoalRow } from '@/src/services/goal.service';
import { HouseholdService } from '@/src/services/household.service';
import { AccountsHeader, type AccountHero, type AccountTab } from '@/src/components/home/AccountsHeader';
import { AccountRows, SectionTitle, type AccountRowItem } from '@/src/components/home/HomeSections';
import { AdjustBalanceModal } from '@/src/components/home/AdjustBalanceModal';
import { FirstSteps } from '@/src/components/home/FirstSteps';
import { AdBanner } from '@/src/components/plans/AdBanner';
import { TrialEndingSheet } from '@/src/components/plans/TrialEndingSheet';
import { refreshPlan } from '@/src/hooks/usePlan';
import { PayCardModal } from '@/src/components/home/PayCardModal';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily, Shadow, Spacing } from '@/src/theme';
import { registerSwipeExclusionZone, unregisterSwipeExclusionZone } from '@/src/utils/swipeExclusionZones';
import { DonutChart, DONUT_COLORS } from '@/src/components/ui/DonutChart';
import { CreditCardFace, CARD_ASPECT_RATIO } from '@/src/components/ui/CreditCardFace';
import { PendingDeck } from '@/src/components/pending/PendingDeck';
import { PendingSection } from '@/src/components/pending/PendingSection';
import { PendingService, type PendingItem } from '@/src/services/pending.service';
import { bankById } from '@/src/constants/banks';
import type { PaymentMethod } from '@fiaka/shared';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Pestañas de cuentas (ver spec en CLAUDE.md) ─────────────────────────────

// 'bancos' junta cuentas (débito, transferencia, billeteras) y tarjetas de crédito:
// tenerlas en dos pestañas separadas resultaba repetitivo. 'reservas' se muestra como "Ahorros".
type TabId = 'total' | 'efectivo' | 'bancos' | 'reservas' | 'hogar' | 'personas';

const PERSONAL_TABS: AccountTab[] = [
  { id: 'total', label: 'Total' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'bancos', label: 'Bancos' },
  { id: 'reservas', label: 'Ahorros' },
];

// El hogar no tiene cuentas propias (los métodos de pago son de cada persona),
// así que en modo Hogar se muestra lo gastado en el mes en vez de saldos.
const HOUSEHOLD_TABS: AccountTab[] = [
  { id: 'hogar', label: 'Este mes' },
  { id: 'personas', label: 'Por persona' },
];

/** Tipos de método que son "cuentas" dentro de la pestaña Bancos (las tarjetas también van ahí). */
const CUENTA_TIPOS = new Set(['debito', 'transferencia', 'billetera_virtual', 'otro']);

const CONSEJOS = [
  'Registrá cada movimiento para ver tus patrones de gasto.',
  'Cargá los gastos en el momento: a fin de mes nadie se acuerda del café de la semana pasada.',
  'Ponele un presupuesto a la categoría donde más gastás y mirá cómo cambia el mes.',
  'Si comprás en cuotas, mirá cuánto vas a pagar el mes que viene antes de sumar otra.',
  'Revisá tus recurrentes una vez por mes: suscripciones que ya no usás suman.',
  'Separá un monto apenas cobrás y mandalo a un objetivo de ahorro.',
  'Compará este mes con el anterior: los cambios chicos se notan rápido.',
  'Si compartís gastos, cargalos en el Hogar y evitás las cuentas al final.',
];

const HIDE_BALANCES_KEY = 'fiaka_hide_balances';
const HIDDEN = '••••';

type RecentTx = {
  id: string;
  tipo: 'ingreso' | 'egreso';
  monto: number;
  fecha: string;
  created_at: string;
  descripcion: string | null;
  categoria_id: string;
  payment_method_id: string;
  cuota_numero: number | null;
  categories: { nombre: string; icono: string; color: string } | null;
  payment_methods: { nombre: string } | null;
  installment_plans: { cantidad_cuotas: number } | null;
};

function sumBy<T>(rows: T[], f: (r: T) => number | null | undefined): number {
  return rows.reduce((t, r) => t + (f(r) ?? 0), 0);
}

function longDate(iso: string) {
  return parseYMD(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
}

function shortDate(iso: string) {
  return parseYMD(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

/**
 * Fecha de un movimiento en "Últimos movimientos". Una compra en cuotas
 * aparece una sola vez (su primera cuota), pero esa cuota tiene fecha de
 * VENCIMIENTO (ej. "5 nov"): se veía como un movimiento del futuro. Se muestra
 * el día en que se cargó la compra y "cuota 1/6".
 */
function recentDateLabel(tx: {
  fecha: string;
  created_at?: string | null;
  cuota_numero?: number | null;
  installment_plans?: { cantidad_cuotas: number } | { cantidad_cuotas: number }[] | null;
}): string {
  const plan = Array.isArray(tx.installment_plans) ? tx.installment_plans[0] : tx.installment_plans;
  if (plan && tx.cuota_numero && tx.created_at) {
    const loaded = new Date(tx.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
    return `${loaded} · cuota ${tx.cuota_numero}/${plan.cantidad_cuotas}`;
  }
  return shortDate(tx.fecha);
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

// Indicador de la última posición del carrusel de tarjetas (la de "agregar")
// — un "+" chiquito en vez de un puntito, así se distingue de las tarjetas reales.
// Indicador de la última posición del carrusel de tarjetas (la de "agregar")
// — un "+" chiquito en vez de un puntito, así se distingue de las tarjetas reales.
function AddCardDot({ active, activeColor, inactiveColor }: { active: boolean; activeColor: string; inactiveColor: string }) {
  const scale = useSharedValue(active ? 1 : 0.8);

  useEffect(() => {
    scale.value = withTiming(active ? 1 : 0.8, { duration: 150 });
  }, [active]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    // Tamaño de ícono siempre fijo: si cambia entre estados, empuja el resto
    // de la fila de puntos (el layout se corre). Solo cambian ícono y color.
    <Animated.View style={style}>
      <Ionicons name={active ? 'add-circle' : 'add-outline'} size={13} color={active ? activeColor : inactiveColor} />
    </Animated.View>
  );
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
                    <Ionicons
                      name={resolveCategoryIcon(c.icono)}
                      size={13}
                      color={iconContrastColor(c.color ?? DONUT_COLORS[i % DONUT_COLORS.length])}
                    />
                    <Text style={[s.donutLegendLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                      {c.nombre}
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
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const haptics = useHaptics();
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const { currentHousehold, isHouseholdContext, setHouseholdContext } = useHouseholdStore();
  const openSidebar = useSidebarStore(s => s.open);
  const sidebarOpen = useSidebarStore(s => s.isOpen);

  const [summary, setSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [prevSummary, setPrevSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategorySlice[]>([]);
  const [incomeCategoryBreakdown, setIncomeCategoryBreakdown] = useState<CategorySlice[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [insightIndex, setInsightIndex] = useState(0);
  const [chartIndex, setChartIndex] = useState(0);

  // ── Cuentas ───────────────────────────────────────────────────────────────
  const [balances, setBalances] = useState<AccountBalance[]>([]);
  // Carrusel: primero las cuentas (débito, billeteras, transferencia) y después las tarjetas de crédito.
  const [cards, setCards] = useState<{ card: PaymentMethod; total: number; fecha: string | null }[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [memberSpend, setMemberSpend] = useState<{ user_id: string; nombre: string; total: number }[]>([]);
  // Número rojo de la campanita: avisos que todavía no se vieron.
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  // Informe semanal: la última semana cerrada, si tuvo movimientos y no se abrió todavía.
  const [unseenWeek, setUnseenWeek] = useState<string | null>(null);
  // Pendientes (recurrentes, saldos, tarjetas, solicitudes): la sección y el bloque que salta al abrir.
  const [pendingItems, setPendingItems] = useState<PendingItem[]>([]);
  const [deckItems, setDeckItems] = useState<PendingItem[] | null>(null);
  const [recentTxs, setRecentTxs] = useState<RecentTx[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>(isHouseholdContext ? 'hogar' : 'total');
  const [hidden, setHidden] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<{ id: string; nombre: string; saldo: number } | null>(null);
  const [payCard, setPayCard] = useState<AccountBalance | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const insightZoneRef = useRef<View>(null);
  const chartZoneRef = useRef<View>(null);
  const tabsZoneRef = useRef<View>(null);
  const cardZoneRef = useRef<View>(null);
  const cardScrollRef = useRef<ScrollView>(null);
  const donutProgress = useSharedValue(0);
  const incomeDonutProgress = useSharedValue(0);
  const contextSwitchOpacity = useSharedValue(1);

  // El encabezado es verde de borde a borde, así que la barra de estado va en blanco.
  useFocusEffect(useCallback(() => {
    setStatusBarStyle('light');
    return () => setStatusBarStyle(isDark ? 'light' : 'dark');
  }, [isDark]));

  useEffect(() => {
    AsyncStorage.getItem(HIDE_BALANCES_KEY).then((v) => setHidden(v === '1')).catch(() => {});
  }, []);

  function toggleHidden() {
    setHidden((h) => {
      AsyncStorage.setItem(HIDE_BALANCES_KEY, h ? '0' : '1').catch(() => {});
      return !h;
    });
  }

  useEffect(() => {
    return () => {
      unregisterSwipeExclusionZone('home-insights');
      unregisterSwipeExclusionZone('home-chart-slider');
      unregisterSwipeExclusionZone('home-account-tabs');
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
    tabsZoneRef.current?.measureInWindow((x, y, width, height) => {
      registerSwipeExclusionZone('home-account-tabs', { x, y, width, height });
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
    // Al cambiar Personal ↔ Hogar cambian las pestañas: arrancar por la primera.
    setActiveTab(isHouseholdContext ? 'hogar' : 'total');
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
  const useHousehold = isHouseholdContext && !!currentHousehold?.id;

  async function loadData() {
    if (!user) return;
    const householdId = currentHousehold?.id;
    try {
      const [[cur, prev], breakdown, incomeBreakdown] = await Promise.all([
        useHousehold && householdId
          ? Promise.all([
              TransactionsService.getHouseholdMonthSummary(householdId, curYear, curMonth),
              TransactionsService.getHouseholdMonthSummary(householdId, prevMonthYear, prevMonthNum),
            ])
          : Promise.all([
              TransactionsService.getMonthSummary(user.id, curYear, curMonth),
              TransactionsService.getMonthSummary(user.id, prevMonthYear, prevMonthNum),
            ]),
        useHousehold && householdId
          ? TransactionsService.getHouseholdCategoryBreakdown(householdId, curYear, curMonth, 'egreso')
          : TransactionsService.getCategoryBreakdown(user.id, curYear, curMonth, 'egreso'),
        useHousehold && householdId
          ? TransactionsService.getHouseholdCategoryBreakdown(householdId, curYear, curMonth, 'ingreso')
          : TransactionsService.getCategoryBreakdown(user.id, curYear, curMonth, 'ingreso'),
      ]);

      setSummary(cur);
      setPrevSummary(prev);
      setCategoryBreakdown(breakdown);
      setIncomeCategoryBreakdown(incomeBreakdown);

      donutProgress.value = 0;
      incomeDonutProgress.value = 0;
      donutProgress.value = withDelay(200, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
      incomeDonutProgress.value = withDelay(200, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    } catch { /* silent */ }

    // Saldos, tarjetas y objetivos — siempre personales (los métodos de pago
    // son de cada persona), así que no dependen del contexto Hogar.
    try {
      const [rows, userGoals] = await Promise.all([
        AccountsService.getBalances(),
        GoalService.getForUser(user.id).catch(() => [] as GoalRow[]),
      ]);
      setBalances(rows);
      setGoals(userGoals);
    } catch { /* silent — la tarjeta muestra $0 */ }

    // Últimos movimientos — como antes del rediseño: los 5 más recientes del
    // contexto (Personal u Hogar), sin filtrar por pestaña.
    try {
      const recent = useHousehold && householdId
        ? await TransactionsService.getHouseholdRecent(householdId, 5)
        : await TransactionsService.getRecent(user.id, 5);
      setRecentTxs(recent as unknown as RecentTx[]);
    } catch { /* silent */ }

    // Cuentas y tarjetas de crédito — siempre personales, independiente del contexto Hogar.
    // Antes solo entraban las de crédito: una billetera o cuenta nueva no aparecía nunca.
    try {
      const all = await PaymentMethodService.getForUser(user.id);
      const pms = [...all.filter((m) => CUENTA_TIPOS.has(m.tipo)), ...all.filter((m) => m.tipo === 'credito')];
      if (pms.length === 0) {
        setCards([]);
      } else {
        const hoy = todayISO();
        const withTotals = await Promise.all(
          pms.map(async (pm) => {
            if (pm.tipo !== 'credito') return { card: pm, total: 0, fecha: null };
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

    // Presupuestos — del hogar
    if (householdId) {
      try {
        const bs = await BudgetService.getForHousehold(householdId);
        setBudgets(bs.sort((a, b) => b.porcentaje - a.porcentaje).slice(0, 3));
      } catch { /* silent — section just hides */ }
    } else {
      setBudgets([]);
    }

    // Gasto por persona — solo en modo Hogar
    if (useHousehold && householdId) {
      try {
        const [spend, members] = await Promise.all([
          TransactionsService.getHouseholdSpendByMember(householdId, curYear, curMonth),
          HouseholdService.getMembers(householdId),
        ]);
        const names = new Map<string, string>();
        for (const m of members as { user_id: string; users: { nombre: string } | null }[]) {
          names.set(m.user_id, m.user_id === user.id ? 'Vos' : (m.users?.nombre?.split(' ')[0] ?? 'Miembro'));
        }
        setMemberSpend(spend.map((r) => ({ ...r, nombre: names.get(r.user_id) ?? 'Miembro' })));
      } catch { setMemberSpend([]); }
    }
  }

  useEffect(() => { loadData(); }, [user, isHouseholdContext]);
  useFocusEffect(useCallback(() => { loadData(); }, [user, currentHousehold?.id, isHouseholdContext]));
  useFocusEffect(useCallback(() => {
    if (!user) return;
    refreshPlan();
    AlertsService.getUnreadCount(user, currentHousehold?.id ?? null).then(setUnreadAlerts).catch(() => {});
    WeeklyReportService.getUnseenWeek(user.id, currentHousehold?.id ?? null).then(setUnseenWeek).catch(() => {});
  }, [user, currentHousehold?.id]));

  /** Carga los pendientes; con `canOpen`, abre el bloque si hay alguno nuevo (nunca mostrado). */
  const loadPending = useCallback(async (canOpen: boolean) => {
    if (!user) return;
    try {
      const items = await PendingService.load(user, currentHousehold ?? null);
      setPendingItems(items);
      if (!canOpen) return;
      const fresh = await PendingService.getNew(items);
      if (fresh.length === 0) return;
      await PendingService.markShown(fresh, items);
      setDeckItems((open) => open ?? fresh);
    } catch { /* un plus: si falla, el Inicio sigue igual */ }
  }, [user, currentHousehold]);
  useFocusEffect(useCallback(() => { loadPending(true); }, [loadPending]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [user, currentHousehold?.id, isHouseholdContext]);

  // ── Cuentas por pestaña ───────────────────────────────────────────────────

  const efectivoAccts = balances.filter((b) => b.tipo === 'efectivo');
  const cuentaAccts = balances.filter((b) => CUENTA_TIPOS.has(b.tipo));
  const cardAccts = balances.filter((b) => b.tipo === 'credito');
  const liquidAccts = [...efectivoAccts, ...cuentaAccts];

  // ── Derived values ────────────────────────────────────────────────────────

  const currency = user?.moneda_preferida ?? 'ARS';
  const money = (n: number) => (hidden ? HIDDEN : formatCurrency(n, 'ARS'));

  function goNew(tipo: 'ingreso' | 'egreso', metodo?: string) {
    router.push(`/transaction/new?tipo=${tipo}${metodo ? `&metodo=${metodo}` : ''}` as Parameters<typeof router.push>[0]);
  }
  function go(path: string) {
    router.push(path as Parameters<typeof router.push>[0]);
  }
  function showTab(tab: TabId) {
    setActiveTab(tab);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  const nextCardDue = [...cardAccts]
    .filter((c) => (c.a_pagar_proximo ?? 0) > 0 && c.proximo_vencimiento)
    .sort((a, b) => (a.proximo_vencimiento! < b.proximo_vencimiento! ? -1 : 1))[0] ?? null;

  const entroSalio = (rows: AccountBalance[]) => ({
    entro: sumBy(rows, (r) => r.mes_ingresos + r.mes_transfer_in),
    salio: sumBy(rows, (r) => r.mes_egresos + r.mes_transfer_out),
  });

  function heroFor(tab: TabId): AccountHero {
    const mes = monthLabel.toLowerCase();
    switch (tab) {
      case 'efectivo': {
        const { entro, salio } = entroSalio(efectivoAccts);
        const first = efectivoAccts[0];
        return {
          amount: sumBy(efectivoAccts, (r) => r.saldo),
          subline: [{ text: `En ${mes} entró ` }, { text: money(entro), tone: 'in' }, { text: ' y salió ' }, { text: money(salio), tone: 'out' }],
          actions: [
            { icon: 'arrow-up', label: 'Ingreso', onPress: () => goNew('ingreso', first?.payment_method_id) },
            { icon: 'arrow-down', label: 'Gasto', onPress: () => goNew('egreso', first?.payment_method_id) },
            {
              icon: 'options-outline',
              label: 'Ajustar saldo',
              onPress: () => first && setAdjustTarget({ id: first.payment_method_id, nombre: first.nombre, saldo: first.saldo ?? 0 }),
            },
          ],
        };
      }
      case 'bancos': {
        // Grande: el saldo de las cuentas. Las tarjetas no tienen saldo sino
        // deuda, así que van en la línea de abajo ("Tarjetas: $X a pagar el…").
        const { entro, salio } = entroSalio(cuentaAccts);
        const aPagar = sumBy(cardAccts, (r) => r.a_pagar_proximo);
        const subline: AccountHero['subline'] = [
          { text: `En ${mes} entró ` }, { text: money(entro), tone: 'in' }, { text: ' y salió ' }, { text: money(salio), tone: 'out' },
        ];
        if (cardAccts.length > 0) {
          subline.push({ text: '. Tarjetas: ' }, { text: money(aPagar), tone: 'strong' });
          subline.push({ text: nextCardDue ? ` a pagar el ${longDate(nextCardDue.proximo_vencimiento!)}` : ' a pagar' });
        }
        const firstCuenta = cuentaAccts[0];
        return {
          amount: sumBy(cuentaAccts, (r) => r.saldo),
          subline,
          actions: [
            { icon: 'arrow-up', label: 'Ingreso', onPress: () => goNew('ingreso', firstCuenta?.payment_method_id) },
            { icon: 'arrow-down', label: 'Gasto', onPress: () => goNew('egreso', firstCuenta?.payment_method_id) },
            nextCardDue
              ? { icon: 'checkmark-done-outline', label: 'Ya pagué', onPress: () => setPayCard(nextCardDue) }
              : {
                  icon: 'options-outline',
                  label: 'Ajustar saldo',
                  onPress: () => {
                    if (firstCuenta) setAdjustTarget({ id: firstCuenta.payment_method_id, nombre: firstCuenta.nombre, saldo: firstCuenta.saldo ?? 0 });
                    else go('/payment-methods');
                  },
                },
          ],
        };
      }
      case 'reservas':
        // Ahorros bloqueados mientras se rehacen desde cero (pedido del usuario, 2026-10-15).
        return { amount: 0, subline: [], actions: [], comingSoon: 'Estamos rearmando Ahorros desde cero. Pasá con casco.' };
      case 'hogar':
      case 'personas': {
        const top = memberSpend[0];
        return {
          caption: `Gastado por ${currentHousehold?.nombre ?? 'el hogar'} en ${mes}`,
          amount: summary.totalEgresos,
          subline: tab === 'personas' && top
            ? [{ text: 'El que más gastó este mes: ' }, { text: top.nombre, tone: 'strong' }]
            // El hogar no tiene ingresos (regla del 2026-10-09): en vez de
            // "Entraron $0", el promedio de gasto por día del mes.
            : [{ text: 'Van ' }, { text: money(summary.totalEgresos / Math.max(new Date().getDate(), 1)), tone: 'strong' }, { text: ' de gasto por día en promedio' }],
          actions: [
            { icon: 'arrow-down', label: 'Gasto', onPress: () => go('/transaction/new?tipo=egreso&compartida=true') },
            { icon: 'pie-chart-outline', label: 'Presupuestos', onPress: () => go('/(tabs)/presupuestos') },
            { icon: 'home-outline', label: 'Hogar', onPress: () => go('/(tabs)/hogar') },
          ],
        };
      }
      case 'total':
      default: {
        // Total = efectivo + cuentas, sin ahorros ni objetivos (el usuario lo
        // revirtió el 2026-10-15). Las tarjetas siguen afuera (son deuda). Entre
        // cuentas propias las transferencias se netean; lo único que "sale" hacia
        // afuera por transferencia es el pago de una tarjeta.
        const subline: AccountHero['subline'] = [
          { text: `En ${mes} entró ` },
          { text: money(sumBy(liquidAccts, (r) => r.mes_ingresos)), tone: 'in' },
          { text: ' y salió ' },
          { text: money(sumBy(liquidAccts, (r) => r.mes_egresos) + sumBy(cardAccts, (r) => r.mes_transfer_in)), tone: 'out' },
        ];
        return {
          amount: sumBy(liquidAccts, (r) => r.saldo),
          subline,
          onDetail: () => go('/(tabs)/personal'),
          actions: [
            { icon: 'arrow-up', label: 'Ingreso', onPress: () => goNew('ingreso') },
            { icon: 'arrow-down', label: 'Gasto', onPress: () => goNew('egreso') },
            { icon: 'list-outline', label: 'Movimientos', onPress: () => go('/(tabs)/personal') },
          ],
        };
      }
    }
  }

  function accountRow(b: AccountBalance): AccountRowItem {
    const bank = bankById(b.banco);
    const entro = b.mes_ingresos + b.mes_transfer_in;
    const salio = b.mes_egresos + b.mes_transfer_out;
    return {
      key: b.payment_method_id,
      icon: b.tipo === 'efectivo' ? 'cash-outline' : undefined,
      initial: (bank?.nombre ?? b.nombre)[0]?.toUpperCase(),
      color: b.color ?? bank?.color ?? undefined,
      title: b.nombre,
      detail: hidden
        ? 'Este mes: ••••'
        : entro === 0 && salio === 0
          ? (bank?.nombre ?? 'Sin movimientos este mes')
          : `Este mes: +${formatCurrency(entro, 'ARS')} · −${formatCurrency(salio, 'ARS')}`,
      amount: money(b.saldo ?? 0),
      // Tocar la cuenta abre su historial con el saldo después de cada movimiento.
      onPress: () => go(`/accounts/${b.payment_method_id}`),
      actionLabel: 'Ajustar',
      onAction: () => setAdjustTarget({ id: b.payment_method_id, nombre: b.nombre, saldo: b.saldo ?? 0 }),
    };
  }

  /**
   * Qué va debajo de la tarjeta de saldo en cada pestaña: una lista de cuentas
   * (u objetivos, o personas) y/o el carrusel de tarjetas de crédito.
   * En Total no hay lista: las pestañas ya resumen cada grupo, así que ahí
   * solo van las tarjetas de crédito, con su diseño de tarjeta.
   */
  function sectionFor(tab: TabId): {
    title: string;
    link?: { label: string; onPress: () => void };
    rows?: AccountRowItem[];
    emptyRows?: { text: string; cta: string; onPress: () => void };
  } {
    switch (tab) {
      case 'efectivo':
        return { title: 'Tu efectivo', link: { label: 'Administrar', onPress: () => go('/payment-methods') }, rows: efectivoAccts.map(accountRow) };
      case 'bancos':
        return {
          title: 'Tus cuentas',
          link: { label: 'Administrar', onPress: () => go('/payment-methods') },
          rows: cuentaAccts.map(accountRow),
          emptyRows: { text: 'Sumá tu cuenta del banco o tu billetera virtual.', cta: 'Agregar cuenta', onPress: () => go('/payment-methods') },
        };
      case 'reservas':
        return { title: '' };
      case 'hogar':
        // "Este mes": en qué se gastó (antes mostraba lo mismo que "Por persona").
        return {
          title: 'En qué se gastó',
          link: { label: 'Ver hogar', onPress: () => go('/(tabs)/hogar') },
          rows: categoryBreakdown.map((c) => ({
            key: c.nombre,
            icon: resolveCategoryIcon(c.icono),
            color: c.color,
            title: c.nombre,
            detail: summary.totalEgresos > 0 ? `${Math.round((c.total / summary.totalEgresos) * 100)}% del gasto del hogar` : 'Este mes',
            amount: money(c.total),
            progress: summary.totalEgresos > 0 ? (c.total / summary.totalEgresos) * 100 : 0,
          })),
          emptyRows: { text: `Todavía nadie cargó gastos compartidos en ${monthLabel.toLowerCase()}.`, cta: 'Cargar gasto', onPress: () => go('/transaction/new?tipo=egreso&compartida=true') },
        };
      case 'personas':
        return {
          title: 'Quién gastó',
          link: { label: 'Ver hogar', onPress: () => go('/(tabs)/hogar') },
          rows: memberSpend.map((m) => ({
            key: m.user_id,
            initial: m.nombre[0]?.toUpperCase(),
            title: m.nombre,
            detail: summary.totalEgresos > 0 ? `${Math.round((m.total / summary.totalEgresos) * 100)}% del gasto del hogar` : 'Este mes',
            amount: money(m.total),
            progress: summary.totalEgresos > 0 ? (m.total / summary.totalEgresos) * 100 : 0,
          })),
          emptyRows: { text: `Todavía nadie cargó gastos compartidos en ${monthLabel.toLowerCase()}.`, cta: 'Cargar gasto', onPress: () => go('/transaction/new?tipo=egreso&compartida=true') },
        };
      case 'total':
      default:
        // Total: nada extra; las pestañas ya resumen cada grupo.
        return { title: '' };
    }
  }

  // ── Insights (sobre el resumen del mes del contexto actual) ───────────────

  const balanceTrend = (() => {
    if (prevSummary.balance === 0) return null;
    const raw = Math.round(((summary.balance - prevSummary.balance) / Math.abs(prevSummary.balance)) * 100);
    if (!isFinite(raw) || Math.abs(raw) > 999) return null;
    return raw;
  })();

  // Categoría con más gasto en el MES (antes salía de los últimos 5
  // movimientos). Ahorro y los objetivos no cuentan: guardar plata no es "el
  // gasto mayor", aunque contablemente sea egreso.
  const topCategory = (() => {
    const excluded = new Set(['Ahorro', ...goals.map((g) => g.nombre)]);
    const top = [...categoryBreakdown]
      .filter((c) => !excluded.has(c.nombre))
      .sort((a, b) => b.total - a.total)[0];
    return top?.nombre ?? null;
  })();

  const daysInMonth = new Date(curYear, curMonth, 0).getDate();
  const daysElapsed = now.getDate();
  const avgDailySpend = summary.totalEgresos > 0 ? summary.totalEgresos / daysElapsed : 0;
  const monthProjection = avgDailySpend > 0 ? Math.round(avgDailySpend * daysInMonth) : null;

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
      body: `Gastaste ${formatCurrency(summary.totalEgresos, currency)} en los primeros ${daysElapsed} días. A ese ritmo, en el mes vas a gastar `,
      bold: formatCurrency(monthProjection, currency),
    });
  }
  // Dos consejos por día, rotando: así el carrusel nunca queda con uno solo
  // aunque todavía no haya datos para los insights de arriba.
  const dayOfYear = Math.floor((now.getTime() - new Date(curYear, 0, 0).getTime()) / 86400000);
  for (let k = 0; k < 2; k++) {
    insights.push({ overline: 'CONSEJO', body: CONSEJOS[(dayOfYear * 2 + k) % CONSEJOS.length]! });
  }

  const firstName = user?.apodo ?? user?.nombre?.split(' ')[0] ?? '';
  const avatarLetter = firstName[0]?.toUpperCase() ?? 'U';
  const brand = isDark ? '#1B4A30' : colors.primary;

  // `s` tiene que existir antes de armar las secciones: las tarjetas de crédito
  // del carrusel usan s.cardTile, y con el orden invertido la app se caía al
  // abrir la pestaña Tarjetas.
  const s = styles(colors);
  const section = sectionFor(activeTab);

  return (
    <View style={{ flex: 1 }}>
      {/* La barra de estado queda fuera del ScrollView (el layout de tabs la
          reserva con padding): se pinta del color del encabezado para que el
          verde arranque desde el borde superior, como en MP. */}
      {/* Arranca 40px más arriba de la pantalla: el layout de tabs anima la
          entrada bajando el contenido unos px, y sin ese margen se veía una
          franja crema arriba de todo durante el rebote. Baja 1px dentro del
          ScrollView para que no quede una costura entre los dos verdes. */}
      <View style={{ position: 'absolute', top: -insets.top - 40, left: -2, right: -2, height: insets.top + 41, backgroundColor: brand }} />

      <ScrollView
        ref={scrollRef}
        style={[s.container, { backgroundColor: 'transparent' }]}
        // Sin el estiramiento de Android 12+: deformaba el encabezado verde.
        overScrollMode="never"
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={handleOuterScroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        {/* ── Encabezado + pestañas de cuentas ────────────────────────────── */}
        <View style={{ marginHorizontal: -CONTENT_PAD }}>
          <AccountsHeader
            firstName={firstName}
            greeting={getGreeting()}
            menuOpen={sidebarOpen}
            avatarLetter={avatarLetter}
            avatarPath={user?.avatar_url}
            onAvatar={() => go('/(tabs)/perfil')}
            onMenu={openSidebar}
            onNotifications={() => go('/notifications')}
            unreadCount={unreadAlerts}
            tabs={useHousehold ? HOUSEHOLD_TABS : PERSONAL_TABS}
            activeTab={activeTab}
            onTabChange={(id) => setActiveTab(id as TabId)}
            hero={heroFor(activeTab)}
            hidden={hidden}
            onToggleHidden={toggleHidden}
            household={currentHousehold ? { active: isHouseholdContext, onToggle: () => setHouseholdContext(!isHouseholdContext) } : null}
            tabsZoneRef={tabsZoneRef}
            onTabsLayout={measureSwipeZones}
          />
        </View>

        {/* ── Informe semanal: visible hasta abrirlo o hasta que cierre otra semana ── */}
        {unseenWeek && (
          <FadeUp delay={60}>
            <Pressable
              onPress={() => { haptics.light(); router.push({ pathname: '/weekly-report', params: { week: unseenWeek } }); }}
              style={({ pressed }) => [s.weeklyCard, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`Tu semana está lista: informe del ${formatWeekLabel(unseenWeek)}`}
            >
              <View style={[s.weeklyIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="stats-chart" size={19} color={colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[s.weeklyTitle, { color: colors.textPrimary }]}>Tu semana está lista</Text>
                <Text style={[s.weeklySub, { color: colors.textSecondary }]} numberOfLines={1}>Informe del {formatWeekLabel(unseenWeek)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          </FadeUp>
        )}
        {/* Primeros pasos: solo para quien recién empieza; se oculta sola al completarse. */}
        <FirstSteps />
        {/* Solo en Gratis. */}
        <AdBanner />

        {/* Este wrapper agrupa todo lo que depende del contexto Personal/Hogar para
            poder animarlo junto. Necesita repetir el `gap` del contentContainer:
            al ser un único hijo directo del ScrollView, el gap de `content` ya no
            separa las secciones que quedaron adentro. */}
        <Animated.View style={[{ gap: 20 }, contextSwitchStyle]}>
        {/* ── Cuentas / objetivos / personas de la pestaña ─────────────────── */}
        {section.rows !== undefined && section.title !== '' && (
          <FadeUp delay={100}>
            <View style={{ gap: 14 }}>
              <SectionTitle title={section.title} linkLabel={section.link?.label} onLink={section.link?.onPress} />
              {section.rows.length > 0 ? (
                <AccountRows items={section.rows} />
              ) : section.emptyRows ? (
                <Pressable
                  onPress={() => { haptics.light(); section.emptyRows?.onPress(); }}
                  style={({ pressed }) => [s.emptyCta, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.8 }]}
                >
                  <Text style={[s.emptyCtaText, { color: colors.textSecondary }]}>{section.emptyRows.text}</Text>
                  <Text style={[s.emptyCtaLink, { color: colors.primary }]}>{section.emptyRows.cta}</Text>
                </Pressable>
              ) : null}
            </View>
          </FadeUp>
        )}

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
                <Pressable onPress={() => go('/(tabs)/presupuestos')}>
                  <Text style={[s.seeAll, { color: colors.primary }]}>Ver todos</Text>
                </Pressable>
              </View>

              {budgets.map((b, i) => {
                const barColor = b.porcentaje >= 100 ? colors.expense : b.porcentaje >= 80 ? colors.warning : colors.income;
                return (
                  <View key={b.id} style={[s.budgetRow, i < budgets.length - 1 && { marginBottom: 14 }]}>
                    <View style={s.budgetTop}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name={resolveCategoryIcon(b.category.icono)} size={14} color={b.category.color ? iconContrastColor(b.category.color) : colors.textPrimary} />
                        <Text style={[s.budgetName, { color: colors.textPrimary }]}>
                          {b.category.nombre}
                        </Text>
                      </View>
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
        <FadeUp delay={230}>
          <View
            ref={cardZoneRef}
            onLayout={measureSwipeZones}
          >
            <ScrollView
              ref={cardScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ width: CARD_WIDTH }}
              decelerationRate="fast"
              snapToInterval={CARD_SNAP_INTERVAL}
              snapToAlignment="start"
              scrollEventThrottle={16}
              onScroll={(e) => {
                const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                const maxScrollX = Math.max(0, contentSize.width - layoutMeasurement.width);
                // La tarjeta de "agregar" es angosta, así que el scroll nunca llega
                // a cards.length*CARD_SNAP_INTERVAL — dividir por el intervalo
                // subestima el índice en esa última posición. Si ya estamos al
                // final del scroll disponible, es esa tarjeta, sin importar la
                // división.
                const idx = contentOffset.x >= maxScrollX - 2
                  ? cards.length
                  : Math.round(contentOffset.x / CARD_SNAP_INTERVAL);
                const clamped = Math.max(0, Math.min(idx, cards.length));
                setCardIndex((prev) => (prev === clamped ? prev : clamped));
              }}
            >
              {cards.map(({ card, total, fecha }, i) => {
                const bank = bankById(card.banco);
                const accent = card.color ?? bank?.color ?? colors.primary;
                const mesLabel = fecha ? MONTHS[Number(fecha.slice(5, 7)) - 1] ?? '' : null;
                const isCredit = card.tipo === 'credito';
                const saldo = balances.find((b) => b.payment_method_id === card.id)?.saldo ?? 0;
                return (
                  <Pressable
                    key={card.id}
                    style={{ width: CARD_ITEM_WIDTH, marginRight: CARD_GAP }}
                    onPress={() => { haptics.light(); router.push((isCredit ? `/cards/${card.id}` : `/accounts/${card.id}`) as Parameters<typeof router.push>[0]); }}
                  >
                    <CreditCardFace bank={bank} marca={isCredit ? card.marca : null} accent={accent} nombre={card.nombre} style={s.cardTile}>
                      <View style={s.cardTileFooter}>
                        <Text style={s.cardTileLabel}>
                          {!isCredit ? 'SALDO' : mesLabel ? `PRÓXIMO RESUMEN · ${mesLabel.toUpperCase()}` : 'PRÓXIMO RESUMEN'}
                        </Text>
                        <Text style={s.cardTileAmount}>{isCredit ? formatCurrency(total, currency) : money(saldo)}</Text>
                      </View>
                    </CreditCardFace>
                  </Pressable>
                );
              })}

              {/* Agregar tarjeta — siempre al final del carrusel, incluso sin ninguna cargada.
                  Mitad de ancho de una tarjeta real, misma altura. */}
              <Pressable
                style={{ width: CARD_ITEM_WIDTH / 2 }}
                onPress={() => { haptics.light(); router.push('/payment-methods?tipo=credito' as Parameters<typeof router.push>[0]); }}
              >
                <View style={[s.cardTile, s.addCardTile, { borderColor: colors.border }]}>
                  <View style={[s.addCardIcon, { backgroundColor: colors.primary + '18' }]}>
                    <Ionicons name="add" size={22} color={colors.primary} />
                  </View>
                  <Text style={[s.addCardLabel, { color: colors.textSecondary }]}>Agregar tarjeta</Text>
                </View>
              </Pressable>
            </ScrollView>

            <View style={s.insightDots}>
              {cards.map((_, i) => (
                <InsightDot
                  key={i}
                  active={i === cardIndex}
                  activeColor={colors.primary}
                  inactiveColor={colors.border}
                />
              ))}
              <AddCardDot
                active={cardIndex === cards.length}
                activeColor={colors.primary}
                inactiveColor={colors.border}
              />
            </View>
          </View>
        </FadeUp>

        {/* ── Pendientes (recurrentes, saldos, tarjetas, solicitudes) ───────
            Debajo de Tarjetas a propósito. Se oculta sola cuando no hay nada. */}
        <FadeUp delay={240}>
          <PendingSection items={pendingItems} onOpen={setDeckItems} />
        </FadeUp>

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
                      {recentDateLabel(tx)}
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
        <FadeUp delay={250}>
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

      <AdjustBalanceModal account={adjustTarget} onClose={() => setAdjustTarget(null)} onSaved={loadData} />
      <PendingDeck
        items={deckItems}
        onClose={() => setDeckItems(null)}
        onChanged={() => { loadPending(false); loadData(); }}
      />
      <TrialEndingSheet blocked={!!deckItems} />
      <PayCardModal card={payCard} sources={liquidAccts} onClose={() => setPayCard(null)} onPaid={loadData} />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: CONTENT_PAD, paddingBottom: 32, gap: 20 },

    // Insight carrusel
    insightCard: {
      borderRadius: 6,
      padding: 16,
      gap: 5,
    },
    insightOverline: {
      fontSize: 11,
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
    cardTileLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1 },
    cardTileAmount: { color: '#fff', fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: -0.5 },
    addCardTile: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderStyle: 'dashed',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[2],
      shadowOpacity: 0,
      elevation: 0,
    },
    addCardIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addCardLabel: { fontSize: 13, fontFamily: FontFamily.semiBold },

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
    budgetValues: { fontSize: 13, fontFamily: FontFamily.medium },
    budgetTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
    budgetFill: { height: '100%', borderRadius: 3 },

    // Section header
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    sectionLabel: { fontSize: 12, fontFamily: FontFamily.semiBold, letterSpacing: 1.2 },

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
    txDesc: { fontSize: 13, fontFamily: FontFamily.regular },
    txRight: { alignItems: 'flex-end', flexShrink: 0, gap: 2 },
    txAmount: { fontSize: 14, fontFamily: FontFamily.bold, letterSpacing: -0.2 },
    txDate: { fontSize: 12, fontFamily: FontFamily.regular },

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
    seeAll: { fontSize: 12, fontFamily: FontFamily.medium },
    emptyCta: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 18, gap: 8 },
    weeklyCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14 },
    weeklyIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    weeklyTitle: { fontSize: 15, fontFamily: FontFamily.semiBold },
    weeklySub: { fontSize: 12.5, fontFamily: FontFamily.regular },
    emptyCtaText: { fontSize: 14, fontFamily: FontFamily.regular, lineHeight: 20 },
    emptyCtaLink: { fontSize: 14.5, fontFamily: FontFamily.semiBold },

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

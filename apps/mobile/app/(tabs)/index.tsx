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
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { formatCurrency } from '@fiaka/shared';

import { TransactionsService, type LocalTransaction } from '@/src/services/transactions.service';
import { BudgetService, type BudgetRow } from '@/src/services/budget.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily } from '@/src/theme';

// ─── Constants ───────────────────────────────────────────────────────────────

const SCREEN_WIDTH = Dimensions.get('window').width;
const CONTENT_PAD = 20;
const CARD_WIDTH = SCREEN_WIDTH - CONTENT_PAD * 2;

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
type ChartBar = { inc: number; eg: number };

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

function AnimatedBar({ height, color, progress }: { height: number; color: string; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    height: Math.max(3, Math.round(height * progress.value)),
  }));
  return <Animated.View style={[{ flex: 1, backgroundColor: color, borderRadius: 1 }, style]} />;
}

function MiniBarChart({ data, labels, progress, incomeColor, expenseColor, labelColor }: {
  data: ChartBar[];
  labels: string[];
  progress: SharedValue<number>;
  incomeColor: string;
  expenseColor: string;
  labelColor: string;
}) {
  const max = Math.max(...data.flatMap(d => [d.inc, d.eg]), 1);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 44, gap: 4 }}>
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }}>
            <AnimatedBar height={Math.max(3, Math.round((d.inc / max) * 40))} color={incomeColor} progress={progress} />
            <AnimatedBar height={Math.max(3, Math.round((d.eg / max) * 40))} color={expenseColor} progress={progress} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {labels.map((l, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 9, fontFamily: FontFamily.regular, color: labelColor }}>
            {l}
          </Text>
        ))}
      </View>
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

  const [summary, setSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [prevSummary, setPrevSummary] = useState<MonthSummary>({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [chartData, setChartData] = useState<ChartBar[]>(Array.from({ length: 6 }, () => ({ inc: 0, eg: 0 })));
  const [recentTxs, setRecentTxs] = useState<LocalTransaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [displayBalance, setDisplayBalance] = useState(0);

  const prevBalanceRef = useRef(0);
  const chartProgress = useSharedValue(0);

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const prevMonthYear = curMonth === 1 ? curYear - 1 : curYear;
  const prevMonthNum = curMonth === 1 ? 12 : curMonth - 1;
  const monthLabel = MONTHS[now.getMonth()] ?? '';

  const chartMonthLabels = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(curYear, now.getMonth() - 5 + i, 1);
    return (MONTHS[d.getMonth()] ?? '').slice(0, 3);
  });

  async function loadData() {
    if (!user) return;
    try {
      const chartMonths = Array.from({ length: 6 }, (_, i) => {
        const d = new Date(curYear, now.getMonth() - 5 + i, 1);
        return { year: d.getFullYear(), month: d.getMonth() + 1 };
      });

      const [[cur, prev, ...chartResults], recent] = await Promise.all([
        Promise.all([
          TransactionsService.getMonthSummary(user.id, curYear, curMonth),
          TransactionsService.getMonthSummary(user.id, prevMonthYear, prevMonthNum),
          ...chartMonths.map(({ year, month }) =>
            TransactionsService.getMonthSummary(user.id, year, month),
          ),
        ]),
        TransactionsService.getRecent(user.id, 5),
      ]);

      setSummary(cur);
      setPrevSummary(prev);
      setRecentTxs(recent as LocalTransaction[]);
      setChartData(chartResults.map(r => ({ inc: r.totalIngresos, eg: r.totalEgresos })));

      chartProgress.value = 0;
      chartProgress.value = withDelay(200, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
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

  useEffect(() => { loadData(); }, [user]);
  useFocusEffect(useCallback(() => { loadData(); }, [user, currentHousehold?.id]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [user, currentHousehold?.id]);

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
  insights.push({ overline: 'CONSEJO', body: 'Registrá cada movimiento para ver tus patrones de gasto.' });

  const currency = user?.moneda_preferida ?? 'ARS';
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
            <View style={s.hamburgerLine} />
            <View style={[s.hamburgerLine, { width: 14 }]} />
            <View style={[s.hamburgerLine, { width: 10 }]} />
          </Pressable>

          <View style={s.headerRight}>
            <Pressable
              hitSlop={8}
              onPress={() => haptics.light()}
              accessibilityLabel="Notificaciones"
            >
              <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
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
            <View style={[s.switcher, { borderColor: colors.border }]}>
              <Pressable
                style={[s.switcherBtn, !isHouseholdContext && { backgroundColor: colors.surfaceElevated }]}
                onPress={() => { haptics.light(); setHouseholdContext(false); }}
              >
                <Text style={[s.switcherLabel, { color: !isHouseholdContext ? colors.textPrimary : colors.textSecondary }]}>
                  Personal
                </Text>
              </Pressable>
              <Pressable
                style={[s.switcherBtn, isHouseholdContext && { backgroundColor: colors.surfaceElevated }]}
                onPress={() => { haptics.light(); setHouseholdContext(true); }}
              >
                <Text style={[s.switcherLabel, { color: isHouseholdContext ? colors.textPrimary : colors.textSecondary }]}>
                  {householdName}
                </Text>
              </Pressable>
            </View>
          </View>
        </FadeUp>
      )}

      {/* ── Balance Hero ──────────────────────────────────────────────── */}
      <FadeUp delay={90}>
        <View style={s.balanceSection}>
          <Text style={[s.balancePeriod, { color: colors.textTertiary }]}>
            BALANCE · {monthLabel.toUpperCase()} {curYear}
          </Text>
          <Text style={[s.balanceAmount, { color: balanceColor }]}>
            {balancePositive ? '' : '−'}{formatCurrency(Math.abs(displayBalance), currency)}
          </Text>
          {balanceTrend !== null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
              <Ionicons
                name={balanceTrend >= 0 ? 'arrow-up' : 'arrow-down'}
                size={11}
                color={colors.subText}
              />
              <Text style={[s.balanceTrend, { color: colors.subText }]}>
                {Math.abs(balanceTrend)}% vs. {MONTHS[prevMonthNum - 1]}
              </Text>
            </View>
          )}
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
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={{ width: CARD_WIDTH }}
          decelerationRate="fast"
        >
          {insights.map((insight, i) => (
            <View
              key={i}
              style={[s.insightCard, { width: CARD_WIDTH, backgroundColor: colors.insightBg }]}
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
                    {new Date(tx.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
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

      {/* ── Gráfico 6 meses ───────────────────────────────────────────── */}
      <FadeUp delay={420}>
        <View style={[s.card, { borderColor: colors.border }]}>
          <View style={s.cardHeader}>
            <Text style={[s.cardTitle, { color: colors.textPrimary }]}>Últimos 6 meses</Text>
            <View style={s.chartLegend}>
              <View style={s.legendItem}>
                <View style={[s.legendDot, { backgroundColor: colors.income }]} />
                <Text style={[s.legendText, { color: colors.textTertiary }]}>Ing</Text>
              </View>
              <View style={s.legendItem}>
                <View style={[s.legendDot, { backgroundColor: colors.expense }]} />
                <Text style={[s.legendText, { color: colors.textTertiary }]}>Eg</Text>
              </View>
            </View>
          </View>
          <MiniBarChart
            data={chartData}
            labels={chartMonthLabels}
            progress={chartProgress}
            incomeColor={colors.income}
            expenseColor={colors.expense}
            labelColor={colors.textTertiary}
          />
        </View>
      </FadeUp>

      <View style={{ height: 24 }} />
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
    menuBtn: { gap: 5, paddingVertical: 4, justifyContent: 'center' },
    hamburgerLine: { width: 20, height: 1.5, backgroundColor: colors.textPrimary, borderRadius: 1 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: {
      width: 30, height: 30, borderRadius: 4,
      alignItems: 'center', justifyContent: 'center',
    },
    avatarLetter: { fontSize: 12, fontFamily: FontFamily.bold, color: '#FAF7F2' },

    // Greeting
    greeting: { gap: 2, paddingTop: 4 },
    greetingOverline: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    greetingName: {
      fontSize: 26,
      fontFamily: FontFamily.bold,
      letterSpacing: -0.5,
      lineHeight: 30,
    },

    // Switcher
    switcherWrap: { alignItems: 'flex-start' },
    switcher: { flexDirection: 'row', borderWidth: 0.5, borderRadius: 4, overflow: 'hidden' },
    switcherBtn: { paddingHorizontal: 14, paddingVertical: 7 },
    switcherLabel: { fontSize: 12, fontFamily: FontFamily.medium },

    // Balance
    balanceSection: { gap: 2 },
    balancePeriod: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },
    balanceAmount: {
      fontSize: 44,
      fontFamily: FontFamily.monoBold,
      letterSpacing: -1.5,
      marginTop: 2,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },
    balanceTrend: { fontSize: 12, fontFamily: FontFamily.medium },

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
    summaryCardValue: { fontSize: 18, fontFamily: FontFamily.monoBold, letterSpacing: -0.3 },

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
    insightBody: { fontSize: 14, fontFamily: FontFamily.regular, lineHeight: 20 },
    insightBold: { fontFamily: FontFamily.bold },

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
    budgetValues: { fontSize: 11, fontFamily: FontFamily.mono },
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
    txCategory: { fontSize: 14, fontFamily: FontFamily.medium },
    txDesc: { fontSize: 11, fontFamily: FontFamily.regular },
    txRight: { alignItems: 'flex-end', flexShrink: 0, gap: 2 },
    txAmount: { fontSize: 14, fontFamily: FontFamily.monoBold, letterSpacing: -0.2 },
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

    // Chart
    chartLegend: { flexDirection: 'row', gap: 10 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDot: { width: 6, height: 6, borderRadius: 1 },
    legendText: { fontSize: 10, fontFamily: FontFamily.medium },
  });

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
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
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useSidebarStore } from '@/src/stores/sidebar.store';
import { useTheme } from '@/src/hooks/useTheme';
import { useHaptics } from '@/src/hooks/useHaptics';
import { FontFamily } from '@/src/theme';

// ─── Constants ───────────────────────────────────────────────────────────────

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

function AnimatedBar({
  height,
  color,
  progress,
}: {
  height: number;
  color: string;
  progress: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    height: Math.max(3, Math.round(height * progress.value)),
  }));
  return (
    <Animated.View style={[{ flex: 1, backgroundColor: color, borderRadius: 1 }, style]} />
  );
}

function MiniBarChart({ data, progress, incomeColor, expenseColor }: {
  data: ChartBar[];
  progress: SharedValue<number>;
  incomeColor: string;
  expenseColor: string;
}) {
  const max = Math.max(...data.flatMap(d => [d.inc, d.eg]), 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 44, gap: 4 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
          <AnimatedBar height={Math.max(3, Math.round((d.inc / max) * 40))} color={incomeColor} progress={progress} />
          <AnimatedBar height={Math.max(3, Math.round((d.eg / max) * 40))} color={expenseColor} progress={progress} />
        </View>
      ))}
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
  const [chartData, setChartData] = useState<ChartBar[]>(
    Array.from({ length: 6 }, () => ({ inc: 0, eg: 0 })),
  );
  const [recentTxs, setRecentTxs] = useState<LocalTransaction[]>([]);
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
      chartProgress.value = withDelay(
        200,
        withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }),
      );
    } catch { /* silent */ }
  }

  useEffect(() => {
    const target = summary.balance;
    if (target === prevBalanceRef.current) return;
    const start = prevBalanceRef.current;
    prevBalanceRef.current = target;

    const steps = 28;
    const intervalMs = 14;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      const t = step / steps;
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayBalance(Math.round(start + (target - start) * eased));
      if (step >= steps) {
        clearInterval(timer);
        setDisplayBalance(target);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [summary.balance]);

  useEffect(() => { loadData(); }, [user]);
  useFocusEffect(useCallback(() => { loadData(); }, [user]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [user]);

  const balanceTrend = (() => {
    if (prevSummary.balance === 0) return null;
    const raw = Math.round(((summary.balance - prevSummary.balance) / Math.abs(prevSummary.balance)) * 100);
    if (!isFinite(raw) || Math.abs(raw) > 999) return null;
    return raw;
  })();

  // Insight: top spending category from recent transactions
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
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {/* ── Header ── */}
      <FadeUp delay={0}>
        <View style={s.header}>
          <View style={s.headerLeft}>
            <Pressable
              style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.5 }]}
              onPress={() => { haptics.light(); openSidebar(); }}
              hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
            >
              <View style={s.hamburgerLine} />
              <View style={[s.hamburgerLine, { width: 14 }]} />
              <View style={[s.hamburgerLine, { width: 10 }]} />
            </Pressable>
            <View>
              <Text style={[s.greetingSmall, { color: colors.textTertiary }]}>{getGreeting()}</Text>
              <Text style={[s.greetingName, { color: colors.textPrimary }]}>
                {firstName || 'Bienvenido'}
              </Text>
            </View>
          </View>
          <Pressable
            style={({ pressed }) => [s.avatar, { backgroundColor: colors.primary }, pressed && { opacity: 0.7 }]}
            onPress={() => { haptics.light(); router.push('/(tabs)/perfil' as Parameters<typeof router.push>[0]); }}
          >
            <Text style={s.avatarLetter}>{avatarLetter}</Text>
          </Pressable>
        </View>
      </FadeUp>

      {/* ── Context Switcher ── */}
      {currentHousehold && (
        <FadeUp delay={40}>
          <View style={s.switcherWrap}>
            <View style={[s.switcher, { borderColor: colors.border }]}>
              <Pressable
                style={[s.switcherBtn, !isHouseholdContext && s.switcherBtnActive]}
                onPress={() => { haptics.light(); setHouseholdContext(false); }}
              >
                <Text style={[s.switcherLabel, { color: !isHouseholdContext ? colors.textPrimary : colors.textTertiary }]}>
                  Personal
                </Text>
              </Pressable>
              <Pressable
                style={[s.switcherBtn, isHouseholdContext && s.switcherBtnActive]}
                onPress={() => { haptics.light(); setHouseholdContext(true); }}
              >
                <Text style={[s.switcherLabel, { color: isHouseholdContext ? colors.textPrimary : colors.textTertiary }]}>
                  {householdName}
                </Text>
              </Pressable>
            </View>
          </View>
        </FadeUp>
      )}

      {/* ── Balance ── */}
      <FadeUp delay={80}>
        <View style={s.balanceSection}>
          <Text style={[s.balancePeriod, { color: colors.textTertiary }]}>
            BALANCE · {monthLabel.toUpperCase()} {curYear}
          </Text>
          <Text style={[s.balanceAmount, { color: balanceColor }]}>
            {balancePositive ? '' : '−'}{formatCurrency(Math.abs(displayBalance), currency)}
          </Text>
          {balanceTrend !== null && (
            <Text style={[s.balanceTrend, { color: balanceTrend >= 0 ? colors.income : colors.expense }]}>
              {balanceTrend >= 0 ? '↑' : '↓'} {Math.abs(balanceTrend)}% vs. {MONTHS[prevMonthNum - 1]}
            </Text>
          )}
          <View style={[s.balanceDivider, { backgroundColor: colors.border }]} />
          <View style={s.balanceRow}>
            <View style={s.balanceCol}>
              <Text style={[s.balanceColLabel, { color: colors.textTertiary }]}>INGRESOS</Text>
              <Text style={[s.balanceColValue, { color: colors.income }]}>
                {formatCurrency(summary.totalIngresos, currency)}
              </Text>
            </View>
            <View style={[s.balanceColDivider, { backgroundColor: colors.border }]} />
            <View style={s.balanceCol}>
              <Text style={[s.balanceColLabel, { color: colors.textTertiary }]}>EGRESOS</Text>
              <Text style={[s.balanceColValue, { color: colors.expense }]}>
                {formatCurrency(summary.totalEgresos, currency)}
              </Text>
            </View>
          </View>
        </View>
      </FadeUp>

      {/* ── Insight ── */}
      {topCategory && (
        <FadeUp delay={140}>
          <View style={[s.insightCard, { backgroundColor: colors.primary }]}>
            <Text style={s.insightLabel}>ESTE MES</Text>
            <Text style={s.insightText}>
              Tu principal gasto fue en <Text style={s.insightBold}>{topCategory}</Text>
            </Text>
          </View>
        </FadeUp>
      )}

      {/* ── Quick Add ── */}
      <FadeUp delay={180}>
        <View style={s.quickRow}>
          <Pressable
            style={({ pressed }) => [
              s.quickBtn,
              { backgroundColor: colors.income },
              pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
            ]}
            onPress={() => { haptics.medium(); router.push('/transaction/new?tipo=ingreso' as Parameters<typeof router.push>[0]); }}
          >
            <Text style={s.quickBtnIcon}>+</Text>
            <Text style={s.quickBtnLabel}>Ingreso</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              s.quickBtn,
              { backgroundColor: colors.expense },
              pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
            ]}
            onPress={() => { haptics.medium(); router.push('/transaction/new?tipo=egreso' as Parameters<typeof router.push>[0]); }}
          >
            <Text style={s.quickBtnIcon}>−</Text>
            <Text style={s.quickBtnLabel}>Egreso</Text>
          </Pressable>
        </View>
      </FadeUp>

      {/* ── Mini Chart ── */}
      <FadeUp delay={240}>
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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
            progress={chartProgress}
            incomeColor={colors.income}
            expenseColor={colors.expense}
          />
        </View>
      </FadeUp>

      {/* ── Recent Transactions ── */}
      <FadeUp delay={300}>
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
            <FadeUp key={tx.id} delay={340 + i * 45}>
              <Pressable
                style={({ pressed }) => [
                  s.txRow,
                  i < recentTxs.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                  pressed && { backgroundColor: colors.surfaceElevated },
                ]}
                onPress={() => { haptics.light(); router.push(`/transaction/${tx.id}` as Parameters<typeof router.push>[0]); }}
              >
                <View style={s.txInfo}>
                  <Text style={[s.txCategory, { color: colors.textPrimary }]} numberOfLines={1}>
                    {tx.categories?.nombre ?? (tx.tipo === 'ingreso' ? 'Ingreso' : 'Gasto')}
                  </Text>
                  {tx.descripcion ? (
                    <Text style={[s.txDesc, { color: colors.textTertiary }]} numberOfLines={1}>
                      {tx.descripcion}
                    </Text>
                  ) : null}
                </View>
                <View style={s.txRight}>
                  <Text style={[s.txAmount, { color: tx.tipo === 'ingreso' ? colors.income : colors.expense, fontFamily: FontFamily.monoBold }]}>
                    {tx.tipo === 'ingreso' ? '+' : '−'}{formatCurrency(tx.monto, currency)}
                  </Text>
                  <Text style={[s.txDate, { color: colors.textTertiary }]}>
                    {new Date(tx.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                  </Text>
                </View>
              </Pressable>
            </FadeUp>
          ))}
        </View>
      ) : (
        <FadeUp delay={340}>
          <View style={[s.txEmpty, { borderColor: colors.border }]}>
            <Text style={[s.txEmptyTitle, { color: colors.textPrimary }]}>Sin movimientos este mes</Text>
            <Text style={[s.txEmptyText, { color: colors.textTertiary }]}>
              Registrá tu primer ingreso o egreso arriba
            </Text>
          </View>
        </FadeUp>
      )}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 20, paddingBottom: 100, gap: 16 },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 16,
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    menuBtn: { gap: 4, paddingVertical: 4, justifyContent: 'center' },
    hamburgerLine: { width: 18, height: 1.5, backgroundColor: colors.textPrimary, borderRadius: 1 },
    greetingSmall: {
      fontSize: 10,
      fontFamily: FontFamily.medium,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    greetingName: { fontSize: 16, fontFamily: FontFamily.semiBold, marginTop: 1 },
    avatar: {
      width: 32, height: 32, borderRadius: 4,
      alignItems: 'center', justifyContent: 'center',
    },
    avatarLetter: { fontSize: 13, fontFamily: FontFamily.bold, color: '#fff' },

    // Context switcher
    switcherWrap: { alignItems: 'flex-start' },
    switcher: {
      flexDirection: 'row',
      borderWidth: 1,
      borderRadius: 4,
      overflow: 'hidden',
    },
    switcherBtn: { paddingHorizontal: 14, paddingVertical: 6 },
    switcherBtnActive: { backgroundColor: colors.surfaceElevated },
    switcherLabel: { fontSize: 12, fontFamily: FontFamily.medium },

    // Balance
    balanceSection: { gap: 4 },
    balancePeriod: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },
    balanceAmount: {
      fontSize: 42,
      fontFamily: FontFamily.monoBold,
      letterSpacing: -1.5,
      marginTop: 2,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },
    balanceTrend: { fontSize: 12, fontFamily: FontFamily.medium, marginTop: 2 },
    balanceDivider: { height: 1, marginTop: 14 },
    balanceRow: { flexDirection: 'row', gap: 0, marginTop: 12 },
    balanceCol: { flex: 1, gap: 3 },
    balanceColDivider: { width: 1, marginHorizontal: 16 },
    balanceColLabel: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1,
    },
    balanceColValue: { fontSize: 17, fontFamily: FontFamily.monoBold, letterSpacing: -0.3 },

    // Insight
    insightCard: {
      borderRadius: 4,
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 3,
    },
    insightLabel: {
      fontSize: 9,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.5,
      color: 'rgba(255,255,255,0.65)',
    },
    insightText: { fontSize: 14, fontFamily: FontFamily.regular, color: '#fff', lineHeight: 20 },
    insightBold: { fontFamily: FontFamily.bold },

    // Quick add
    quickRow: { flexDirection: 'row', gap: 10 },
    quickBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: 4,
    },
    quickBtnIcon: { fontSize: 20, color: '#fff', fontFamily: FontFamily.bold, lineHeight: 22 },
    quickBtnLabel: { fontSize: 15, color: '#fff', fontFamily: FontFamily.semiBold },

    // Chart card
    card: {
      borderRadius: 4,
      borderWidth: 1,
      padding: 14,
      backgroundColor: colors.surface,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    cardTitle: { fontSize: 12, fontFamily: FontFamily.semiBold },
    chartLegend: { flexDirection: 'row', gap: 10 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDot: { width: 6, height: 6, borderRadius: 1 },
    legendText: { fontSize: 10, fontFamily: FontFamily.medium },

    // Section header
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    sectionLabel: {
      fontSize: 10,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },
    seeAll: { fontSize: 12, fontFamily: FontFamily.medium },

    // Transactions
    txList: { borderWidth: 1, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surface },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 10,
      backgroundColor: colors.surface,
    },
    txInfo: { flex: 1, minWidth: 0 },
    txCategory: { fontSize: 14, fontFamily: FontFamily.medium },
    txDesc: { fontSize: 11, fontFamily: FontFamily.regular, marginTop: 2 },
    txRight: { alignItems: 'flex-end', flexShrink: 0 },
    txAmount: { fontSize: 14 },
    txDate: { fontSize: 10, fontFamily: FontFamily.regular, marginTop: 2 },

    txEmpty: {
      borderWidth: 1,
      borderRadius: 4,
      paddingVertical: 32,
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 6,
    },
    txEmptyTitle: { fontSize: 14, fontFamily: FontFamily.medium },
    txEmptyText: { fontSize: 12, fontFamily: FontFamily.regular, textAlign: 'center' },
  });

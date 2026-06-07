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
import { BorderRadius } from '@/src/theme';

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
  const translateY = useSharedValue(18);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(delay, withSpring(0, { damping: 20, stiffness: 200 }));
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
    height: Math.max(6, Math.round(height * progress.value)),
  }));
  return (
    <Animated.View
      style={[{ flex: 1, backgroundColor: color, borderRadius: 3, opacity: 0.88 }, style]}
    />
  );
}

function AnimatedBarChart({ data, progress, incomeColor, expenseColor }: { data: ChartBar[]; progress: SharedValue<number>; incomeColor: string; expenseColor: string }) {
  const max = Math.max(...data.flatMap(d => [d.inc, d.eg]), 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 48, gap: 5 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
          <AnimatedBar height={Math.max(4, Math.round((d.inc / max) * 42))} color={incomeColor} progress={progress} />
          <AnimatedBar height={Math.max(4, Math.round((d.eg / max) * 42))} color={expenseColor} progress={progress} />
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

  // Animated balance counter
  const [displayBalance, setDisplayBalance] = useState(0);
  const prevBalanceRef = useRef(0);

  // Chart grow-up animation
  const chartProgress = useSharedValue(0);

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const prevMonthYear = curMonth === 1 ? curYear - 1 : curYear;
  const prevMonthNum = curMonth === 1 ? 12 : curMonth - 1;
  const monthLabel = `${MONTHS[now.getMonth()]} ${curYear}`;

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

      // Animate chart bars in
      chartProgress.value = 0;
      chartProgress.value = withDelay(
        280,
        withTiming(1, { duration: 550, easing: Easing.out(Easing.cubic) }),
      );
    } catch { /* silent */ }
  }

  // Animate balance counter when value changes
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

  const balanceTrend =
    prevSummary.balance !== 0
      ? Math.round(((summary.balance - prevSummary.balance) / Math.abs(prevSummary.balance)) * 100)
      : null;

  const currency = user?.moneda_preferida ?? 'ARS';
  const firstName = user?.apodo ?? user?.nombre?.split(' ')[0] ?? '';
  const avatarLetter = firstName[0]?.toUpperCase() ?? 'U';
  const householdName = currentHousehold?.nombre ?? 'Hogar';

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
              style={({ pressed }) => [s.menuBtn, pressed && { opacity: 0.6, transform: [{ scale: 0.94 }] }]}
              onPress={() => { haptics.light(); openSidebar(); }}
              hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
            >
              <Text style={[s.menuIcon, { color: colors.textPrimary }]}>☰</Text>
            </Pressable>
            <View>
              <Text style={[s.greetingSmall, { color: colors.textTertiary }]}>{getGreeting()}</Text>
              <Text style={[s.greetingName, { color: colors.textPrimary }]}>
                {firstName ? `${firstName} 👋` : 'Bienvenido 👋'}
              </Text>
            </View>
          </View>
          <View style={s.headerRight}>
            <Pressable
              style={({ pressed }) => [
                s.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && { opacity: 0.6, transform: [{ scale: 0.94 }] },
              ]}
              onPress={() => {}}
            >
              <Text style={{ fontSize: 16 }}>🔔</Text>
              <View style={s.notifDot} />
            </Pressable>
            <Pressable onPress={() => { haptics.light(); router.push('/(tabs)/perfil' as Parameters<typeof router.push>[0]); }}>
              <View style={[s.avatarCircle, { backgroundColor: colors.primary }]}>
                <Text style={s.avatarLetter}>{avatarLetter}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </FadeUp>

      {/* ── Context Switcher ── */}
      {currentHousehold && (
        <FadeUp delay={60}>
          <View style={s.switcherWrap}>
            <View style={[s.switcher, { backgroundColor: colors.surfaceElevated }]}>
              <Pressable
                style={[s.switcherBtn, !isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => { haptics.light(); setHouseholdContext(false); }}
              >
                <Text style={[s.switcherLabel, { color: !isHouseholdContext ? '#fff' : colors.textSecondary }]}>
                  Personal
                </Text>
              </Pressable>
              <Pressable
                style={[s.switcherBtn, isHouseholdContext && { backgroundColor: colors.primary }]}
                onPress={() => { haptics.light(); setHouseholdContext(true); }}
              >
                <Text style={[s.switcherLabel, { color: isHouseholdContext ? '#fff' : colors.textSecondary }]}>
                  {householdName}
                </Text>
              </Pressable>
            </View>
          </View>
        </FadeUp>
      )}

      {/* ── Balance Card ── */}
      <FadeUp delay={100}>
        <View style={[s.balanceCard, { backgroundColor: '#2563EB' }]}>
          <View style={s.decCircle1} />
          <View style={s.decCircle2} />
          <View style={s.decCircle3} />

          <Text style={s.balanceLabel}>Balance neto — {monthLabel}</Text>
          <Text style={s.balanceAmount}>{formatCurrency(displayBalance, currency)}</Text>
          {balanceTrend !== null && (
            <Text style={s.balanceTrend}>
              {balanceTrend >= 0 ? '↑' : '↓'} {Math.abs(balanceTrend)}% vs. mes anterior
            </Text>
          )}
          <View style={s.balanceRow}>
            <View>
              <Text style={s.balanceRowLabel}>INGRESOS</Text>
              <Text style={s.balanceRowValue}>{formatCurrency(summary.totalIngresos, currency)}</Text>
            </View>
            <View style={s.balanceDivider} />
            <View>
              <Text style={s.balanceRowLabel}>EGRESOS</Text>
              <Text style={s.balanceRowValue}>{formatCurrency(summary.totalEgresos, currency)}</Text>
            </View>
          </View>
        </View>
      </FadeUp>

      {/* ── Mini Chart ── */}
      <FadeUp delay={180}>
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          <View style={s.chartHeader}>
            <Text style={[s.chartTitle, { color: colors.textPrimary }]}>Últimos 6 meses</Text>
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
          <AnimatedBarChart data={chartData} progress={chartProgress} incomeColor={colors.income} expenseColor={colors.expense} />
        </View>
      </FadeUp>

      {/* ── Quick Actions ── */}
      <FadeUp delay={260}>
        <Text style={[s.sectionLabel, { color: colors.textTertiary }]}>ACCESO RÁPIDO</Text>
        <View style={s.quickGrid}>
          {[
            { label: 'Ingreso',  icon: '↑',  color: '#22c55e', route: '/transaction/new?tipo=ingreso' },
            { label: 'Egreso',   icon: '↓',  color: '#ef4444', route: '/transaction/new?tipo=egreso' },
            { label: 'Hogar',    icon: '🏠', color: colors.primary, route: '/(tabs)/hogar' },
            { label: 'Escanear', icon: '📷', color: '#8B5CF6', route: '/transaction/new?scan=true' },
          ].map((q) => (
            <Pressable
              key={q.label}
              style={({ pressed }) => [
                s.quickCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && { opacity: 0.7, transform: [{ scale: 0.95 }] },
              ]}
              onPress={() => { haptics.light(); router.push(q.route as Parameters<typeof router.push>[0]); }}
            >
              <View style={[s.quickIcon, { backgroundColor: q.color + '1A' }]}>
                <Text style={{ fontSize: 18, color: q.color, fontWeight: '700' }}>{q.icon}</Text>
              </View>
              <Text style={[s.quickLabel, { color: colors.textSecondary }]}>{q.label}</Text>
            </Pressable>
          ))}
        </View>
      </FadeUp>

      {/* ── Recent Transactions ── */}
      <FadeUp delay={340}>
        <View style={s.sectionHeader}>
          <Text style={[s.sectionLabel, { color: colors.textTertiary }]}>ÚLTIMOS MOVIMIENTOS</Text>
          <Pressable onPress={() => { haptics.light(); router.push('/(tabs)/personal'); }}>
            <Text style={[s.seeAll, { color: colors.primary }]}>Ver todos →</Text>
          </Pressable>
        </View>
      </FadeUp>

      {recentTxs.length > 0 ? (
        <View style={[s.txCard, { backgroundColor: colors.surface }]}>
          {recentTxs.map((tx, i) => (
            <FadeUp key={tx.id} delay={380 + i * 55}>
              <Pressable
                style={({ pressed }) => [
                  s.txRow,
                  i < recentTxs.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => { haptics.light(); router.push(`/transaction/${tx.id}` as Parameters<typeof router.push>[0]); }}
              >
                <View style={[s.txIcon, {
                  backgroundColor: tx.tipo === 'ingreso'
                    ? colors.incomeLight
                    : colors.expenseLight,
                }]}>
                  <Text style={{ fontSize: 16 }}>
                    {tx.tipo === 'ingreso' ? '💰' : '💸'}
                  </Text>
                </View>
                <View style={s.txInfo}>
                  <Text style={[s.txCategory, { color: colors.textPrimary }]} numberOfLines={1}>
                    {tx.categories?.nombre ?? (tx.tipo === 'ingreso' ? 'Ingreso' : 'Gasto')}
                  </Text>
                  <Text style={[s.txDesc, { color: colors.textTertiary }]} numberOfLines={1}>
                    {tx.descripcion ?? '—'}
                  </Text>
                </View>
                <View style={s.txRight}>
                  <Text style={[s.txAmount, { color: tx.tipo === 'ingreso' ? colors.income : colors.expense }]}>
                    {tx.tipo === 'ingreso' ? '+' : '-'}{formatCurrency(tx.monto, currency)}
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
        <FadeUp delay={380}>
          <View style={[s.txCard, s.txEmpty, { backgroundColor: colors.surface }]}>
            <Text style={{ fontSize: 36 }}>📊</Text>
            <Text style={[s.txEmptyTitle, { color: colors.textPrimary }]}>Sin movimientos</Text>
            <Text style={[s.txEmptyText, { color: colors.textSecondary }]}>
              Registrá tu primer ingreso o egreso
            </Text>
          </View>
        </FadeUp>
      )}

      <View style={{ height: 16 }} />
    </ScrollView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 20, paddingBottom: 100, gap: 12 },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 16,
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    menuBtn: {
      width: 34, height: 34, borderRadius: BorderRadius.md,
      backgroundColor: colors.surface,
      borderWidth: 1, borderColor: colors.border,
      alignItems: 'center', justifyContent: 'center',
    },
    menuIcon: { fontSize: 14 },
    greetingSmall: { fontSize: 11, fontWeight: '500' },
    greetingName: { fontSize: 16, fontWeight: '700' },
    iconBtn: {
      width: 36, height: 36, borderRadius: BorderRadius.md,
      borderWidth: 1,
      alignItems: 'center', justifyContent: 'center',
      position: 'relative',
    },
    notifDot: {
      position: 'absolute', top: 7, right: 7,
      width: 7, height: 7, borderRadius: 3.5,
      backgroundColor: '#ef4444',
      borderWidth: 1.5, borderColor: colors.background,
    },
    avatarCircle: {
      width: 36, height: 36, borderRadius: BorderRadius.md,
      alignItems: 'center', justifyContent: 'center',
    },
    avatarLetter: { fontSize: 14, fontWeight: '700', color: '#fff' },

    switcherWrap: { alignItems: 'flex-start' },
    switcher: { flexDirection: 'row', borderRadius: BorderRadius.md, padding: 3 },
    switcherBtn: { paddingHorizontal: 14, paddingVertical: 5, borderRadius: BorderRadius.sm },
    switcherLabel: { fontSize: 12, fontWeight: '600' },

    balanceCard: {
      borderRadius: 22,
      padding: 20,
      overflow: 'hidden',
      ...(Platform.OS === 'web'
        ? { boxShadow: '0 6px 24px rgba(29,78,216,0.35)' }
        : {
            shadowColor: '#1d4ed8',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.35,
            shadowRadius: 16,
            elevation: 10,
          }),
    },
    decCircle1: {
      position: 'absolute', top: -24, right: -24,
      width: 110, height: 110, borderRadius: 55,
      backgroundColor: 'rgba(255,255,255,0.07)',
    },
    decCircle2: {
      position: 'absolute', bottom: -32, right: 32,
      width: 90, height: 90, borderRadius: 45,
      backgroundColor: 'rgba(255,255,255,0.05)',
    },
    decCircle3: {
      position: 'absolute', top: 12, left: -34,
      width: 130, height: 130, borderRadius: 65,
      backgroundColor: 'rgba(0,0,0,0.07)',
    },
    balanceLabel: {
      fontSize: 10, color: 'rgba(255,255,255,0.75)',
      fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase',
    },
    balanceAmount: {
      fontSize: 34, fontWeight: '800', color: '#fff',
      marginTop: 5, letterSpacing: -0.5,
    },
    balanceTrend: {
      fontSize: 12, color: 'rgba(255,255,255,0.85)',
      marginTop: 4, fontWeight: '500',
    },
    balanceRow: { flexDirection: 'row', gap: 16, marginTop: 16 },
    balanceDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
    balanceRowLabel: {
      fontSize: 10, color: 'rgba(255,255,255,0.6)',
      fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5,
    },
    balanceRowValue: { fontSize: 16, fontWeight: '700', color: '#fff', marginTop: 2 },

    card: { borderRadius: BorderRadius.xl, padding: 14 },
    chartHeader: {
      flexDirection: 'row', justifyContent: 'space-between',
      alignItems: 'center', marginBottom: 12,
    },
    chartTitle: { fontSize: 12, fontWeight: '700' },
    chartLegend: { flexDirection: 'row', gap: 10 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDot: { width: 7, height: 7, borderRadius: 2 },
    legendText: { fontSize: 10, fontWeight: '500' },

    sectionLabel: {
      fontSize: 11, fontWeight: '700',
      letterSpacing: 0.6, marginBottom: 8,
    },
    sectionHeader: {
      flexDirection: 'row', justifyContent: 'space-between',
      alignItems: 'center', marginBottom: 8,
    },
    seeAll: { fontSize: 11, fontWeight: '600' },

    quickGrid: { flexDirection: 'row', gap: 8 },
    quickCard: {
      flex: 1, alignItems: 'center', justifyContent: 'center',
      paddingVertical: 12, paddingHorizontal: 4,
      borderRadius: 16, borderWidth: 1, gap: 6,
    },
    quickIcon: {
      width: 34, height: 34, borderRadius: 11,
      alignItems: 'center', justifyContent: 'center',
    },
    quickLabel: { fontSize: 10, fontWeight: '700' },

    txCard: { borderRadius: BorderRadius.xl, paddingLeft: 14, paddingRight: 54, paddingVertical: 2 },
    txRow: {
      flexDirection: 'row', alignItems: 'center',
      gap: 10, paddingVertical: 11,
    },
    txIcon: {
      width: 40, height: 40, borderRadius: 20,
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    txInfo: { flex: 1, minWidth: 0 },
    txCategory: { fontSize: 13, fontWeight: '600' },
    txDesc: { fontSize: 11, marginTop: 1 },
    txRight: { alignItems: 'flex-end', flexShrink: 0 },
    txAmount: { fontSize: 13, fontWeight: '700' },
    txDate: { fontSize: 10, marginTop: 1 },
    txEmpty: {
      alignItems: 'center', justifyContent: 'center',
      paddingVertical: 32, gap: 8,
    },
    txEmptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
    txEmptyText: { fontSize: 12, textAlign: 'center' },
  });

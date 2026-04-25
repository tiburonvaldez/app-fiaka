import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions, RefreshControl } from 'react-native';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { formatCurrency, getLast6MonthRanges } from '@fiaka/shared';

const { width } = Dimensions.get('window');

type MonthData = {
  label: string;
  ingresos: number;
  egresos: number;
};

export default function GraficosScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const [monthlyData, setMonthlyData] = useState<MonthData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadData() {
    if (!user) return;
    const ranges = getLast6MonthRanges();
    const results = await Promise.all(
      ranges.map(async (range) => {
        const now = new Date(range.start);
        const summary = await TransactionsService.getMonthSummary(
          user.id,
          now.getFullYear(),
          now.getMonth() + 1
        );
        return { label: range.label, ingresos: summary.totalIngresos, egresos: summary.totalEgresos };
      })
    );
    setMonthlyData(results);
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  }

  useEffect(() => { loadData(); }, [user]);

  const maxValue = Math.max(...monthlyData.flatMap((d) => [d.ingresos, d.egresos]), 1);
  const barMaxHeight = 120;

  const s = styles(colors);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>
        Gráficos
      </Text>

      <View style={[s.card, { backgroundColor: colors.surface }]}>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[4] }]}>
          Ingresos vs Egresos (últimos 6 meses)
        </Text>
        <View style={s.barChart}>
          {monthlyData.map((month, index) => (
            <View key={index} style={s.barGroup}>
              <View style={s.bars}>
                <View
                  style={[
                    s.bar,
                    {
                      height: (month.ingresos / maxValue) * barMaxHeight,
                      backgroundColor: colors.income,
                    },
                  ]}
                />
                <View
                  style={[
                    s.bar,
                    {
                      height: (month.egresos / maxValue) * barMaxHeight,
                      backgroundColor: colors.expense,
                    },
                  ]}
                />
              </View>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {month.label}
              </Text>
            </View>
          ))}
        </View>
        <View style={s.legend}>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: colors.income }]} />
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>Ingresos</Text>
          </View>
          <View style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: colors.expense }]} />
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>Egresos</Text>
          </View>
        </View>
      </View>

      <View style={[s.card, { backgroundColor: colors.surface }]}>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[4] }]}>
          Balance acumulado
        </Text>
        {monthlyData.map((month, index) => {
          const balance = month.ingresos - month.egresos;
          const isPositive = balance >= 0;
          return (
            <View key={index} style={s.balanceRow}>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, width: 40 }]}>
                {month.label}
              </Text>
              <View style={s.balanceBar}>
                <View
                  style={[
                    s.balanceFill,
                    {
                      width: `${Math.min(Math.abs(balance) / maxValue * 100, 100)}%`,
                      backgroundColor: isPositive ? colors.income : colors.expense,
                    },
                  ]}
                />
              </View>
              <Text style={[Typography.label, {
                color: isPositive ? colors.income : colors.expense,
                minWidth: 80,
                textAlign: 'right',
              }]}>
                {formatCurrency(balance, 'ARS')}
              </Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[4] },
    card: { borderRadius: BorderRadius.xl, padding: Spacing[4] },
    barChart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 140 },
    barGroup: { alignItems: 'center', gap: Spacing[1], flex: 1 },
    bars: { flexDirection: 'row', gap: 3, alignItems: 'flex-end' },
    bar: { width: 12, borderRadius: 4, minHeight: 4 },
    legend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing[4], marginTop: Spacing[3] },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    balanceRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3], marginBottom: Spacing[2] },
    balanceBar: { flex: 1, height: 8, backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' },
    balanceFill: { height: '100%', borderRadius: 4 },
  });

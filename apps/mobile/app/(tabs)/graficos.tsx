import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Spinner } from '@/src/components/ui/Spinner';

import { formatCurrency, getLast6MonthRanges } from '@fiaka/shared';

import { TransactionsService } from '@/src/services/transactions.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

type MonthData = { label: string; ingresos: number; egresos: number; monthNum: number; year: number };
type CategoryItem = { nombre: string; icono: string; color: string; total: number };

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export default function GraficosScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();

  const now = new Date();
  const [monthlyData, setMonthlyData] = useState<MonthData[]>([]);
  const [breakdown, setBreakdown] = useState<CategoryItem[]>([]);
  const [breakdownTipo, setBreakdownTipo] = useState<'egreso' | 'ingreso'>('egreso');
  const [selBarIndex, setSelBarIndex] = useState<number | null>(null);
  const [isLoadingChart, setIsLoadingChart] = useState(true);
  const [isLoadingBreakdown, setIsLoadingBreakdown] = useState(true);

  const currency = user?.moneda_preferida ?? 'ARS';

  const loadChart = useCallback(async () => {
    if (!user) return;
    const ranges = getLast6MonthRanges();
    const results = await Promise.all(
      ranges.map(async (range) => {
        // Parse YYYY-MM-DD as local date components to avoid UTC offset shift
        const [year, month] = range.start.split('-').map(Number);
        const summary = await TransactionsService.getMonthSummary(user.id, year, month);
        return {
          label: range.label,
          ingresos: summary.totalIngresos,
          egresos: summary.totalEgresos,
          monthNum: month,
          year,
        };
      })
    );
    setMonthlyData(results);
    setIsLoadingChart(false);
  }, [user]);

  const loadBreakdown = useCallback(async () => {
    if (!user) return;
    setIsLoadingBreakdown(true);
    try {
      const data = await TransactionsService.getCategoryBreakdown(
        user.id, now.getFullYear(), now.getMonth() + 1, breakdownTipo
      );
      setBreakdown(data);
    } catch { /* silent */ }
    finally { setIsLoadingBreakdown(false); }
  }, [user, breakdownTipo]);

  useEffect(() => { loadChart(); }, [loadChart]);
  useEffect(() => { loadBreakdown(); }, [loadBreakdown]);
  useFocusEffect(useCallback(() => { loadChart(); loadBreakdown(); }, [loadChart, loadBreakdown]));

  const maxValue = Math.max(...monthlyData.flatMap((d) => [d.ingresos, d.egresos]), 1);
  const BAR_MAX = 120;

  const selectedMonth = selBarIndex !== null ? monthlyData[selBarIndex] : monthlyData[monthlyData.length - 1];

  // Tendencia: último mes vs anterior
  const last = monthlyData[monthlyData.length - 1];
  const prev = monthlyData[monthlyData.length - 2];
  const trendEgresos = last && prev && prev.egresos > 0
    ? ((last.egresos - prev.egresos) / prev.egresos) * 100
    : null;

  const totalBreakdown = breakdown.reduce((s, c) => s + c.total, 0);

  const s = styles(colors);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
    >
      <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Gráficos</Text>

      {/* Tarjeta resumen del mes actual */}
      {selectedMonth && (
        <View style={[s.summaryCard, { backgroundColor: colors.primary }]}>
          <Text style={[Typography.caption, { color: 'rgba(255,255,255,0.75)' }]}>
            {selBarIndex !== null ? selectedMonth.label : MONTHS[now.getMonth()]}
          </Text>
          <View style={s.summaryRow}>
            <View style={s.summaryItem}>
              <Text style={[Typography.caption, { color: 'rgba(255,255,255,0.7)' }]}>Ingresos</Text>
              <Text style={[Typography.headingSmall, { color: '#FFFFFF' }]}>
                {formatCurrency(selectedMonth.ingresos, currency)}
              </Text>
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryItem}>
              <Text style={[Typography.caption, { color: 'rgba(255,255,255,0.7)' }]}>Egresos</Text>
              <Text style={[Typography.headingSmall, { color: '#FFFFFF' }]}>
                {formatCurrency(selectedMonth.egresos, currency)}
              </Text>
              {trendEgresos !== null && selBarIndex === null && (
                <Text style={[Typography.caption, { color: trendEgresos > 0 ? '#FCA5A5' : '#86EFAC' }]}>
                  {trendEgresos > 0 ? '▲' : '▼'} {Math.abs(trendEgresos).toFixed(0)}% vs mes anterior
                </Text>
              )}
            </View>
            <View style={s.summaryDivider} />
            <View style={s.summaryItem}>
              <Text style={[Typography.caption, { color: 'rgba(255,255,255,0.7)' }]}>Balance</Text>
              <Text style={[Typography.headingSmall, {
                color: selectedMonth.ingresos >= selectedMonth.egresos ? '#86EFAC' : '#FCA5A5',
              }]}>
                {formatCurrency(selectedMonth.ingresos - selectedMonth.egresos, currency)}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Gráfico de barras */}
      <View style={[s.card, { backgroundColor: colors.surface }]}>
        <Text style={[Typography.headingSmall, { color: colors.textPrimary, marginBottom: Spacing[1] }]}>
          Últimos 6 meses
        </Text>
        <Text style={[Typography.caption, { color: colors.textTertiary, marginBottom: Spacing[4] }]}>
          Tocá una barra para ver el detalle
        </Text>

        {isLoadingChart ? (
          <View style={{ height: BAR_MAX + 40, justifyContent: 'center', alignItems: 'center' }}>
            <Spinner color={colors.primary} />
          </View>
        ) : (
          <View style={s.barChart}>
            {monthlyData.map((month, index) => {
              const isSelected = selBarIndex === index;
              return (
                <Pressable
                  key={index}
                  style={[s.barGroup, isSelected && { backgroundColor: colors.primaryLight, borderRadius: BorderRadius.md }]}
                  onPress={() => setSelBarIndex(isSelected ? null : index)}
                  activeOpacity={0.8}
                >
                  <View style={s.bars}>
                    <View style={[s.bar, {
                      height: Math.max((month.ingresos / maxValue) * BAR_MAX, 4),
                      backgroundColor: isSelected ? colors.income : colors.income + 'BB',
                    }]} />
                    <View style={[s.bar, {
                      height: Math.max((month.egresos / maxValue) * BAR_MAX, 4),
                      backgroundColor: isSelected ? colors.expense : colors.expense + 'BB',
                    }]} />
                  </View>
                  <Text style={[Typography.caption, { color: isSelected ? colors.primary : colors.textTertiary }]}>
                    {month.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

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

      {/* Desglose por categoría */}
      <View style={[s.card, { backgroundColor: colors.surface }]}>
        <View style={s.breakdownHeader}>
          <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
            Por categoría — {MONTHS[now.getMonth()]}
          </Text>
          <View style={s.tipoPicker}>
            {(['egreso', 'ingreso'] as const).map((t) => (
              <Pressable
                key={t}
                style={[s.tipoBtn, breakdownTipo === t && {
                  backgroundColor: t === 'egreso' ? colors.expense : colors.income,
                }]}
                onPress={() => setBreakdownTipo(t)}
              >
                <Text style={[Typography.caption, { color: breakdownTipo === t ? '#fff' : colors.textSecondary }]}>
                  {t === 'egreso' ? 'Egresos' : 'Ingresos'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {isLoadingBreakdown ? (
          <Spinner color={colors.primary} style={{ marginVertical: Spacing[4] }} />
        ) : breakdown.length === 0 ? (
          <View style={s.emptyBreakdown}>
            <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
              Sin {breakdownTipo === 'egreso' ? 'egresos' : 'ingresos'} este mes
            </Text>
          </View>
        ) : (
          <View style={{ gap: Spacing[3], marginTop: Spacing[3] }}>
            {breakdown.map((cat, i) => {
              const pct = totalBreakdown > 0 ? cat.total / totalBreakdown : 0;
              return (
                <View key={i} style={s.catRow}>
                  <View style={[s.catIcon, { backgroundColor: cat.color + '25' }]}>
                    <Text style={{ fontSize: 16 }}>{cat.icono}</Text>
                  </View>
                  <View style={s.catInfo}>
                    <View style={s.catLabelRow}>
                      <Text style={[Typography.bodySmall, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>
                        {cat.nombre}
                      </Text>
                      <Text style={[Typography.label, { color: colors.textSecondary }]}>
                        {(pct * 100).toFixed(0)}%
                      </Text>
                      <Text style={[Typography.amountSmall, { color: cat.color, minWidth: 80, textAlign: 'right' }]}>
                        {formatCurrency(cat.total, currency)}
                      </Text>
                    </View>
                    <View style={s.catBarBg}>
                      <View style={[s.catBarFill, { width: `${pct * 100}%`, backgroundColor: cat.color }]} />
                    </View>
                  </View>
                </View>
              );
            })}

            <View style={[s.totalRow, { borderTopColor: colors.border }]}>
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Total</Text>
              <Text style={[Typography.amountSmall, {
                color: breakdownTipo === 'egreso' ? colors.expense : colors.income,
              }]}>
                {formatCurrency(totalBreakdown, currency)}
              </Text>
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 24 },

    summaryCard: {
      borderRadius: BorderRadius.xl,
      padding: Spacing[4],
      ...Shadow.md,
    },
    summaryRow: { flexDirection: 'row', marginTop: Spacing[3] },
    summaryItem: { flex: 1, alignItems: 'center', gap: 4 },
    summaryDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },

    card: { borderRadius: BorderRadius.xl, padding: Spacing[4], ...Shadow.sm },

    barChart: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      height: 160,
      paddingBottom: Spacing[1],
    },
    barGroup: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: Spacing[1],
      paddingVertical: Spacing[1],
      paddingHorizontal: 2,
    },
    bars: { flexDirection: 'row', gap: 3, alignItems: 'flex-end' },
    bar: { width: 10, borderRadius: 4, minHeight: 4 },
    legend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing[4], marginTop: Spacing[3] },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    legendDot: { width: 10, height: 10, borderRadius: 5 },

    breakdownHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: Spacing[2],
    },
    tipoPicker: { flexDirection: 'row', backgroundColor: colors.surfaceElevated, borderRadius: BorderRadius.md, padding: 2, gap: 2 },
    tipoBtn: {
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[1],
      borderRadius: BorderRadius.sm,
    },

    emptyBreakdown: { alignItems: 'center', paddingVertical: Spacing[5] },

    catRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
    catIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    catInfo: { flex: 1, gap: 4 },
    catLabelRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    catBarBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
    catBarFill: { height: '100%', borderRadius: 3 },

    totalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingTop: Spacing[3],
      borderTopWidth: 1,
    },
  });


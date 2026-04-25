import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';

import { useRouter } from 'expo-router';

import { formatCurrency } from '@fiaka/shared';
import { isBudgetWarning, isBudgetExceeded } from '@fiaka/shared';

import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { supabase } from '@/src/services/supabase';
import type { BudgetWithProgress } from '@fiaka/shared';

export default function PresupuestosScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuthStore();
  const [budgets, setBudgets] = useState<(BudgetWithProgress & { category: { nombre: string; color: string } })[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadBudgets() {
    if (!user) return;
    const { data } = await supabase
      .from('budgets')
      .select('*, categories(nombre, color)')
      .eq('user_id', user.id)
      .eq('activo', true);

    if (data) {
      const enriched = await Promise.all(
        data.map(async (b) => {
          const { data: spentData } = await supabase.rpc('get_budget_spent', { p_budget_id: b.id });
          const gastado = (spentData as number) ?? 0;
          const porcentaje = Math.round((gastado / b.monto_limite) * 100);
          return {
            ...b,
            gastado,
            porcentaje,
            category: (b.categories as { nombre: string; color: string }) ?? { nombre: 'Sin categoría', color: '#999' },
          };
        })
      );
      setBudgets(enriched as typeof budgets);
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadBudgets();
    setIsRefreshing(false);
  }

  useEffect(() => { loadBudgets(); }, [user]);

  const s = styles(colors);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      <View style={s.header}>
        <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Presupuestos</Text>
        <TouchableOpacity style={[s.addButton, { backgroundColor: colors.primary }]}>
          <Text style={[Typography.label, { color: '#fff' }]}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      {budgets.length === 0 ? (
        <View style={s.empty}>
          <Text style={{ fontSize: 48 }}>🎯</Text>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
            Sin presupuestos configurados.{'\n'}Creá uno para controlar tus gastos.
          </Text>
        </View>
      ) : (
        budgets.map((budget) => {
          const isWarning = isBudgetWarning(budget.porcentaje);
          const isExceeded = isBudgetExceeded(budget.porcentaje);
          const barColor = isExceeded ? colors.error : isWarning ? colors.warning : colors.income;

          return (
            <View key={budget.id} style={[s.budgetCard, { backgroundColor: colors.surface }]}>
              <View style={s.budgetHeader}>
                <View style={[s.categoryDot, { backgroundColor: budget.category.color }]} />
                <Text style={[Typography.headingSmall, { color: colors.textPrimary, flex: 1 }]}>
                  {budget.category.nombre}
                </Text>
                {isExceeded && <Text style={{ color: colors.error }}>⚠️</Text>}
                {isWarning && !isExceeded && <Text style={{ color: colors.warning }}>⚡</Text>}
              </View>

              <View style={s.progressBar}>
                <View
                  style={[
                    s.progressFill,
                    { width: `${Math.min(budget.porcentaje, 100)}%`, backgroundColor: barColor },
                  ]}
                />
              </View>

              <View style={s.budgetFooter}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {formatCurrency(budget.gastado, 'ARS')} de {formatCurrency(budget.monto_limite, 'ARS')}
                </Text>
                <Text style={[Typography.label, { color: barColor }]}>
                  {budget.porcentaje}%
                </Text>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[3] },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    addButton: { paddingHorizontal: Spacing[4], paddingVertical: Spacing[2], borderRadius: BorderRadius.full },
    empty: { alignItems: 'center', paddingTop: 60, gap: Spacing[3] },
    budgetCard: { borderRadius: BorderRadius.xl, padding: Spacing[4], gap: Spacing[3] },
    budgetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    categoryDot: { width: 12, height: 12, borderRadius: 6 },
    progressBar: { height: 10, backgroundColor: colors.border, borderRadius: 5, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 5 },
    budgetFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  });

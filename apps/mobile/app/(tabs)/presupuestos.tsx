import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
} from 'react-native';

import { isBudgetWarning, isBudgetExceeded, formatCurrency } from '@fiaka/shared';

import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { supabase } from '@/src/services/supabase';
import type { BudgetWithProgress } from '@fiaka/shared';

type BudgetRow = BudgetWithProgress & {
  category: { nombre: string; color: string };
};

export default function PresupuestosScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [newLimit, setNewLimit] = useState('');

  const isAdmin = currentHousehold !== null;

  async function loadBudgets() {
    if (!currentHousehold) return;

    const { data } = await supabase
      .from('budgets')
      .select('*, categories(nombre, color)')
      .eq('household_id', currentHousehold.id)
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
      setBudgets(enriched as BudgetRow[]);
    }
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadBudgets();
    setIsRefreshing(false);
  }

  useEffect(() => { loadBudgets(); }, [currentHousehold]);

  const s = styles(colors);

  if (!currentHousehold) {
    return (
      <View style={s.empty}>
        <Text style={{ fontSize: 48 }}>🏠</Text>
        <Text style={[Typography.headingMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
          Los presupuestos son del hogar
        </Text>
        <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
          Primero necesitás crear o unirte a un hogar
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      <View style={s.header}>
        <View>
          <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Presupuestos</Text>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
            {currentHousehold.nombre}
          </Text>
        </View>
        {/* Solo el admin puede crear presupuestos */}
        {isAdmin && (
          <TouchableOpacity
            style={[s.addButton, { backgroundColor: colors.primary }]}
            onPress={() => setShowModal(true)}
          >
            <Text style={[Typography.label, { color: '#fff' }]}>+ Nuevo</Text>
          </TouchableOpacity>
        )}
      </View>

      {!isAdmin && (
        <View style={[s.infoBox, { backgroundColor: colors.primaryLight }]}>
          <Text style={[Typography.bodySmall, { color: colors.primary }]}>
            Solo el admin del hogar puede crear y editar presupuestos
          </Text>
        </View>
      )}

      {budgets.length === 0 ? (
        <View style={s.emptyInline}>
          <Text style={{ fontSize: 40 }}>🎯</Text>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
            {isAdmin
              ? 'Sin presupuestos. Creá uno para controlar los gastos del hogar.'
              : 'El admin del hogar todavía no configuró presupuestos.'}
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
                <View style={[s.dot, { backgroundColor: budget.category.color }]} />
                <Text style={[Typography.headingSmall, { color: colors.textPrimary, flex: 1 }]}>
                  {budget.category.nombre}
                </Text>
                {isExceeded && <Text style={[Typography.label, { color: colors.error }]}>Excedido ⚠️</Text>}
                {isWarning && !isExceeded && <Text style={[Typography.label, { color: colors.warning }]}>Alerta ⚡</Text>}
              </View>

              <View style={s.progressTrack}>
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
                <Text style={[Typography.label, { color: barColor }]}>{budget.porcentaje}%</Text>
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
    content: { padding: Spacing[4], gap: Spacing[3], paddingBottom: 40 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing[2] },
    addButton: { paddingHorizontal: Spacing[4], paddingVertical: Spacing[2], borderRadius: BorderRadius.full },
    infoBox: { padding: Spacing[3], borderRadius: BorderRadius.md, marginBottom: Spacing[2] },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing[4], padding: Spacing[6] },
    emptyInline: { alignItems: 'center', paddingTop: 60, gap: Spacing[3] },
    budgetCard: { borderRadius: BorderRadius.xl, padding: Spacing[4], gap: Spacing[3] },
    budgetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
    dot: { width: 12, height: 12, borderRadius: 6 },
    progressTrack: { height: 10, backgroundColor: colors.border, borderRadius: 5, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 5 },
    budgetFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  });

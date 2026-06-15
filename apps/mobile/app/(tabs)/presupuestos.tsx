import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Alert,
  Modal,
  TextInput,
  FlatList,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Spinner } from '@/src/components/ui/Spinner';

import { isBudgetWarning, isBudgetExceeded, formatCurrency } from '@fiaka/shared';
import type { Category } from '@fiaka/shared';

import { BudgetService } from '@/src/services/budget.service';
import type { BudgetRow } from '@/src/services/budget.service';
import { CategoryService } from '@/src/services/category.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

export default function PresupuestosScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal crear
  const [showModal, setShowModal] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [limitAmount, setLimitAmount] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isAdmin = currentHousehold?.admin_user_id === user?.id;
  const currency = user?.moneda_preferida ?? 'ARS';

  const loadBudgets = useCallback(async () => {
    if (!currentHousehold) {
      setIsLoading(false);
      return;
    }
    try {
      const data = await BudgetService.getForHousehold(currentHousehold.id);
      setBudgets(data);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar los presupuestos');
    } finally {
      setIsLoading(false);
    }
  }, [currentHousehold]);

  useEffect(() => {
    setIsLoading(true);
    loadBudgets();
  }, [loadBudgets]);
  useFocusEffect(useCallback(() => { loadBudgets(); }, [loadBudgets]));

  async function openCreateModal() {
    if (!user) return;
    // Load egreso categories for the picker
    if (categories.length === 0) {
      try {
        const cats = await CategoryService.getForUser(user.id, 'egreso');
        setCategories(cats);
      } catch {
        Alert.alert('Error', 'No se pudieron cargar las categorías');
        return;
      }
    }
    setSelectedCategoryId(null);
    setLimitAmount('');
    setShowModal(true);
  }

  async function handleCreate() {
    if (!selectedCategoryId || !limitAmount || !currentHousehold) return;
    const amount = parseFloat(limitAmount.replace(',', '.'));
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Error', 'Ingresá un monto válido mayor a cero');
      return;
    }

    setIsSaving(true);
    try {
      await BudgetService.create({
        household_id: currentHousehold.id,
        category_id: selectedCategoryId,
        monto_limite: amount,
        periodo: 'mensual',
      });
      setShowModal(false);
      await loadBudgets();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'No se pudo crear el presupuesto');
    } finally {
      setIsSaving(false);
    }
  }

  function handleDeactivate(budgetId: string, categoryName: string) {
    Alert.alert(
      'Eliminar presupuesto',
      `¿Eliminar el presupuesto de "${categoryName}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await BudgetService.deactivate(budgetId);
              await loadBudgets();
            } catch {
              Alert.alert('Error', 'No se pudo eliminar el presupuesto');
            }
          },
        },
      ]
    );
  }

  const s = useMemo(() => styles(colors), [colors]);

  if (!currentHousehold) {
    return (
      <View style={s.empty}>
        <Ionicons name="trophy-outline" size={48} color={colors.textTertiary} />
        <Text style={[Typography.headingMedium, { color: colors.textPrimary, textAlign: 'center' }]}>
          Los presupuestos son del hogar
        </Text>
        <Text style={[Typography.bodyMedium, { color: colors.textSecondary, textAlign: 'center' }]}>
          Primero necesitás crear o unirte a un hogar desde la pestaña Hogar
        </Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={s.container}
        contentContainerStyle={s.content}
      >
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>Presupuestos</Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              {currentHousehold.nombre}
            </Text>
          </View>
          {isAdmin && (
            <Pressable
              style={[s.addBtn, { backgroundColor: colors.primary }]}
              onPress={openCreateModal}
            >
              <Text style={[Typography.label, { color: '#fff' }]}>+ Nuevo</Text>
            </Pressable>
          )}
        </View>

        {!isAdmin && (
          <View style={[s.infoBox, { backgroundColor: colors.primaryLight }]}>
            <Text style={[Typography.bodySmall, { color: colors.primary }]}>
              Solo el admin del hogar puede crear y editar presupuestos
            </Text>
          </View>
        )}

        {isLoading ? (
          <Spinner color={colors.primary} style={{ marginTop: 60 }} />
        ) : budgets.length === 0 ? (
          <View style={s.emptyInline}>
            <Ionicons name="trophy-outline" size={44} color={colors.textTertiary} />
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Sin presupuestos activos
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
              {isAdmin
                ? 'Creá un presupuesto para controlar los gastos del hogar por categoría'
                : 'El admin del hogar todavía no configuró presupuestos'}
            </Text>
            {isAdmin && (
              <Pressable
                style={[s.addBtn, { backgroundColor: colors.primary, marginTop: Spacing[2] }]}
                onPress={openCreateModal}
              >
                <Text style={[Typography.label, { color: '#fff' }]}>+ Crear presupuesto</Text>
              </Pressable>
            )}
          </View>
        ) : (
          budgets.map((budget) => {
            const isWarning = isBudgetWarning(budget.porcentaje);
            const isExceeded = isBudgetExceeded(budget.porcentaje);
            const barColor = isExceeded ? colors.error : isWarning ? colors.warning : colors.income;
            const remaining = budget.monto_limite - budget.gastado;

            return (
              <View key={budget.id} style={[s.budgetCard, { backgroundColor: colors.surface }]}>
                <View style={s.budgetHeader}>
                  <View style={s.budgetTitle}>
                    <View style={[s.catIcon, { backgroundColor: budget.category.color + '25' }]}>
                      <Text style={{ fontSize: 16 }}>{budget.category.icono}</Text>
                    </View>
                    <View>
                      <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                        {budget.category.nombre}
                      </Text>
                      <Text style={[Typography.caption, { color: colors.textTertiary }]}>Mensual</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    {isExceeded && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="warning-outline" size={14} color={colors.error} />
                        <Text style={[Typography.label, { color: colors.error }]}>Excedido</Text>
                      </View>
                    )}
                    {isWarning && !isExceeded && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="flash-outline" size={14} color={colors.warning} />
                        <Text style={[Typography.label, { color: colors.warning }]}>Alerta</Text>
                      </View>
                    )}
                    <Text style={[Typography.headingSmall, { color: barColor }]}>
                      {budget.porcentaje}%
                    </Text>
                  </View>
                </View>

                {/* Barra de progreso */}
                <View style={[s.progressTrack, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      s.progressFill,
                      { width: `${Math.min(budget.porcentaje, 100)}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>

                {/* Montos */}
                <View style={s.budgetAmounts}>
                  <View>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>Gastado</Text>
                    <Text style={[Typography.amountSmall, { color: barColor }]}>
                      {formatCurrency(budget.gastado, currency)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>Límite</Text>
                    <Text style={[Typography.amountSmall, { color: colors.textPrimary }]}>
                      {formatCurrency(budget.monto_limite, currency)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[Typography.caption, { color: colors.textTertiary }]}>Disponible</Text>
                    <Text style={[Typography.amountSmall, { color: remaining >= 0 ? colors.income : colors.expense }]}>
                      {formatCurrency(Math.abs(remaining), currency)}
                      {remaining < 0 ? ' extra' : ''}
                    </Text>
                  </View>
                </View>

                {/* Eliminar (solo admin) */}
                {isAdmin && (
                  <Pressable
                    style={[s.deactivateBtn, { borderTopColor: colors.border }]}
                    onPress={() => handleDeactivate(budget.id, budget.category.nombre)}
                  >
                    <Text style={[Typography.caption, { color: colors.error }]}>Eliminar presupuesto</Text>
                  </Pressable>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal crear presupuesto */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>
              Nuevo presupuesto
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Límite mensual de gastos por categoría
            </Text>

            {/* Selector de categoría */}
            <View>
              <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
                Categoría
              </Text>
              <FlatList
                data={categories}
                keyExtractor={(item) => item.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: Spacing[2] }}
                renderItem={({ item }) => {
                  const isSelected = selectedCategoryId === item.id;
                  return (
                    <Pressable
                      style={[
                        s.catChip,
                        {
                          backgroundColor: isSelected ? item.color : item.color + '20',
                          borderColor: item.color,
                        },
                      ]}
                      onPress={() => setSelectedCategoryId(item.id)}
                    >
                      <Text style={{ fontSize: 14 }}>{item.icono}</Text>
                      <Text style={[Typography.label, { color: isSelected ? '#fff' : item.color }]}>
                        {item.nombre}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>

            {/* Monto límite */}
            <View>
              <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
                Límite mensual ({currency})
              </Text>
              <TextInput
                style={[s.amountInput, { borderColor: selectedCategoryId ? colors.primary : colors.border, color: colors.textPrimary, backgroundColor: colors.background }]}
                placeholder="0"
                placeholderTextColor={colors.textTertiary}
                value={limitAmount}
                onChangeText={setLimitAmount}
                keyboardType="decimal-pad"
            onBlur={() => {}}
              />
            </View>

            {/* Período (informativo) */}
            <View style={[s.periodoInfo, { backgroundColor: colors.primaryLight, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <Ionicons name="calendar-outline" size={16} color={colors.primary} />
              <Text style={[Typography.bodySmall, { color: colors.primary, flex: 1 }]}>
                Los presupuestos se reinician automáticamente cada mes
              </Text>
            </View>

            {/* Botones */}
            <View style={s.modalActions}>
              <Pressable
                style={[s.modalBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }]}
                onPress={() => setShowModal(false)}
              >
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[
                  s.modalBtn,
                  { backgroundColor: colors.primary },
                  (!selectedCategoryId || !limitAmount || isSaving) && { opacity: 0.5 },
                ]}
                onPress={handleCreate}
                disabled={!selectedCategoryId || !limitAmount || isSaving}
              >
                {isSaving
                  ? <Spinner color="#fff" />
                  : <Text style={[Typography.label, { color: '#fff' }]}>Crear</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], gap: Spacing[4], paddingBottom: 40 },

    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    addBtn: {
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
    },
    infoBox: {
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },

    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[4],
      padding: Spacing[6],
    },
    emptyInline: {
      alignItems: 'center',
      paddingTop: 60,
      gap: Spacing[3],
    },

    budgetCard: {
      borderRadius: BorderRadius.xl,
      padding: Spacing[4],
      gap: Spacing[3],
      ...Shadow.sm,
    },
    budgetHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    budgetTitle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
    },
    catIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progressTrack: {
      height: 10,
      borderRadius: 5,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 5,
    },
    budgetAmounts: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    deactivateBtn: {
      paddingTop: Spacing[3],
      borderTopWidth: 1,
      alignItems: 'center',
    },

    // Modal
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end',
    },
    modalCard: {
      borderTopLeftRadius: BorderRadius['2xl'],
      borderTopRightRadius: BorderRadius['2xl'],
      padding: Spacing[5],
      paddingBottom: Spacing[8],
      gap: Spacing[4],
    },
    catChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[1],
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.full,
      borderWidth: 1,
    },
    amountInput: {
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      padding: Spacing[3],
      fontSize: 20,
      fontWeight: '700',
    },
    periodoInfo: {
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
    },
    modalActions: {
      flexDirection: 'row',
      gap: Spacing[3],
    },
    modalBtn: {
      flex: 1,
      padding: Spacing[3],
      borderRadius: BorderRadius.md,
      alignItems: 'center',
    },
  });


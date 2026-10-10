import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';

import { isBudgetWarning, isBudgetExceeded, formatCurrency, resolveCategoryIcon, iconContrastColor } from '@fiaka/shared';
import type { Category } from '@fiaka/shared';

import { BudgetService } from '@/src/services/budget.service';
import type { BudgetRow } from '@/src/services/budget.service';
import { GoalService } from '@/src/services/goal.service';
import type { GoalRow } from '@/src/services/goal.service';
import { CategoryService } from '@/src/services/category.service';
import { QuickCategoryCreate } from '@/src/components/categories/QuickCategoryCreate';
import { GoalModal } from '@/src/components/goals/GoalModal';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow, FontSize, FontFamily } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';
import { Toast } from '@/src/components/ui/Toast';

// Auto-inserts "." as a thousands separator while the user types; "," (decimals) stays manual.
function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intDigits = rawInt.replace(/\D/g, '');
  const intFormatted = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

// Meses de calendario entre hoy y la fecha objetivo (puede dar negativo si ya pasó).
function monthsUntilGoal(fechaObjetivo: string): number {
  const target = new Date(fechaObjetivo + 'T00:00:00');
  const today = new Date();
  return (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth());
}

export default function PresupuestosScreen() {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { currentHousehold, isHouseholdContext, setHouseholdContext } = useHouseholdStore();

  const [view, setView] = useState<'presupuestos' | 'objetivos'>('presupuestos');
  // Desde Ahorros (Inicio) se entra directo a Objetivos (?vista=objetivos), y
  // "Nuevo" abre además el alta (&nuevo=1). Se limpian los parámetros después
  // para que volver a la pestaña por la barra no repita la acción.
  const router = useRouter();
  const params = useLocalSearchParams<{ vista?: string; nuevo?: string }>();
  useEffect(() => {
    if (params.vista !== 'objetivos') return;
    setView('objetivos');
    if (params.nuevo === '1') { setEditingGoal(null); setShowGoalModal(true); }
    router.setParams({ vista: undefined, nuevo: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.vista, params.nuevo]);

  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [goals, setGoals] = useState<GoalRow[]>([]);
  // Ahorro general: lo guardado en Ahorro sin objetivo (solo en modo personal).
  const [generalSaved, setGeneralSaved] = useState(0);
  const [isLoadingGoals, setIsLoadingGoals] = useState(true);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalRow | null>(null);
  const [archiveGoalTarget, setArchiveGoalTarget] = useState<{ id: string; nombre: string } | null>(null);
  const [isArchivingGoal, setIsArchivingGoal] = useState(false);

  // Modal crear/editar
  const [showModal, setShowModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetRow | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [limitAmount, setLimitAmount] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Personal siempre es dueño de sus propios presupuestos; en hogar manda el admin.
  const isAdmin = isHouseholdContext ? currentHousehold?.admin_user_id === user?.id : true;
  const currency = user?.moneda_preferida ?? 'ARS';

  const loadBudgets = useCallback(async () => {
    if (!user) { setIsLoading(false); return; }
    if (isHouseholdContext && !currentHousehold) { setIsLoading(false); setBudgets([]); return; }
    try {
      const data = isHouseholdContext
        ? await BudgetService.getForHousehold(currentHousehold!.id)
        : await BudgetService.getForUser(user.id);
      setBudgets(data);
    } catch {
      notifyError('No se pudieron cargar los presupuestos');
    } finally {
      setIsLoading(false);
    }
  }, [user, currentHousehold, isHouseholdContext]);

  useEffect(() => {
    setIsLoading(true);
    loadBudgets();
  }, [loadBudgets]);
  useFocusEffect(useCallback(() => { loadBudgets(); }, [loadBudgets]));

  const loadGoals = useCallback(async () => {
    if (!user) { setIsLoadingGoals(false); return; }
    if (isHouseholdContext && !currentHousehold) { setIsLoadingGoals(false); setGoals([]); return; }
    try {
      const [data, general] = await Promise.all([
        isHouseholdContext
          ? GoalService.getForHousehold(currentHousehold!.id)
          : GoalService.getForUser(user.id),
        isHouseholdContext ? Promise.resolve(0) : GoalService.getGeneralSaved(user.id).catch(() => 0),
      ]);
      setGoals(data);
      setGeneralSaved(general);
    } catch {
      notifyError('No se pudieron cargar los objetivos');
    } finally {
      setIsLoadingGoals(false);
    }
  }, [user, currentHousehold, isHouseholdContext]);

  useEffect(() => {
    setIsLoadingGoals(true);
    loadGoals();
  }, [loadGoals]);
  useFocusEffect(useCallback(() => { loadGoals(); }, [loadGoals]));

  async function ensureCategoriesLoaded(): Promise<boolean> {
    if (!user) return false;
    if (categories.length > 0) return true;
    try {
      const cats = await CategoryService.getForUser(user.id, 'egreso');
      const sorted = [...cats].sort((a, b) => {
        const aOther = a.nombre.trim().toUpperCase() === 'OTRO';
        const bOther = b.nombre.trim().toUpperCase() === 'OTRO';
        if (aOther === bOther) return 0;
        return aOther ? 1 : -1;
      });
      setCategories(sorted);
      return true;
    } catch {
      notifyError('No se pudieron cargar las categorías');
      return false;
    }
  }

  async function openCreateModal() {
    if (!(await ensureCategoriesLoaded())) return;
    setEditingBudget(null);
    setSelectedCategoryId(null);
    setLimitAmount('');
    setShowModal(true);
  }

  async function openEditModal(budget: BudgetRow) {
    if (!(await ensureCategoriesLoaded())) return;
    setEditingBudget(budget);
    setSelectedCategoryId(budget.category_id);
    setLimitAmount(formatAmountInput(String(budget.monto_limite).replace('.', ',')));
    setShowModal(true);
  }

  async function handleCreate() {
    if (!selectedCategoryId || !limitAmount || !user) return;
    const amount = parseFloat(limitAmount.replace(/\./g, '').replace(',', '.'));
    if (isNaN(amount) || amount <= 0) {
      notifyError('Ingresá un monto válido mayor a cero');
      return;
    }

    setIsSaving(true);
    try {
      if (editingBudget) {
        await BudgetService.update(editingBudget.id, { monto_limite: amount, category_id: selectedCategoryId });
      } else if (isHouseholdContext && currentHousehold) {
        await BudgetService.create({
          household_id: currentHousehold.id,
          category_id: selectedCategoryId,
          monto_limite: amount,
          periodo: 'mensual',
        });
      } else {
        await BudgetService.create({
          user_id: user.id,
          category_id: selectedCategoryId,
          monto_limite: amount,
          periodo: 'mensual',
        });
      }
      setShowModal(false);
      await loadBudgets();
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'No se pudo guardar el presupuesto');
    } finally {
      setIsSaving(false);
    }
  }

  const [deactivateTarget, setDeactivateTarget] = useState<{ id: string; categoryName: string } | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  function handleDeactivate(budgetId: string, categoryName: string) {
    setDeactivateTarget({ id: budgetId, categoryName });
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setIsDeactivating(true);
    try {
      await BudgetService.deactivate(deactivateTarget.id);
      await loadBudgets();
      setDeactivateTarget(null);
    } catch {
      notifyError('No se pudo eliminar el presupuesto');
    } finally {
      setIsDeactivating(false);
    }
  }

  function openCreateGoalModal() {
    setEditingGoal(null);
    setShowGoalModal(true);
  }

  function openEditGoalModal(goal: GoalRow) {
    setEditingGoal(goal);
    setShowGoalModal(true);
  }

  function handleArchiveGoal(goalId: string, nombre: string) {
    setArchiveGoalTarget({ id: goalId, nombre });
  }

  async function confirmArchiveGoal() {
    if (!archiveGoalTarget) return;
    setIsArchivingGoal(true);
    try {
      await GoalService.archive(archiveGoalTarget.id);
      await loadGoals();
      setArchiveGoalTarget(null);
    } catch {
      notifyError('No se pudo eliminar el objetivo');
    } finally {
      setIsArchivingGoal(false);
    }
  }

  const s = useMemo(() => styles(colors), [colors]);

  return (
    <>
      <ScrollView
        style={s.container}
        contentContainerStyle={s.content}
      >
        {/* Header */}
        <View style={s.header}>
          <Text style={[Typography.headingLarge, { color: colors.textPrimary }]}>
            {view === 'presupuestos' ? 'Presupuestos' : 'Objetivos'}
          </Text>
          {isAdmin && (
            <Pressable
              style={[s.addBtn, { backgroundColor: colors.primary }]}
              onPress={view === 'presupuestos' ? openCreateModal : openCreateGoalModal}
            >
              <Text style={[Typography.label, { color: '#fff' }]}>+ Nuevo</Text>
            </Pressable>
          )}
        </View>

        {/* Toggle Presupuestos/Objetivos */}
        <View style={s.viewToggle}>
          <Pressable
            style={[s.viewToggleBtn, view === 'presupuestos' && { backgroundColor: colors.primary }]}
            onPress={() => setView('presupuestos')}
          >
            <Text style={[s.viewToggleLabel, { color: view === 'presupuestos' ? '#fff' : colors.textSecondary }]}>
              Presupuestos
            </Text>
          </Pressable>
          <Pressable
            style={[s.viewToggleBtn, view === 'objetivos' && { backgroundColor: colors.primary }]}
            onPress={() => setView('objetivos')}
          >
            <Text style={[s.viewToggleLabel, { color: view === 'objetivos' ? '#fff' : colors.textSecondary }]}>
              Objetivos
            </Text>
          </Pressable>
        </View>

        {/* Toggle Personal/Hogar — mismo patrón que Inicio y Movimientos */}
        {currentHousehold && (
          <View style={[s.switcher, { borderColor: colors.textTertiary }]}>
            <Pressable
              style={[s.switcherBtn, !isHouseholdContext && { backgroundColor: colors.primary }]}
              onPress={() => setHouseholdContext(false)}
            >
              <Text style={[s.switcherLabel, { color: !isHouseholdContext ? '#fff' : colors.textPrimary }]}>
                Personal
              </Text>
            </Pressable>
            <Pressable
              style={[s.switcherBtn, isHouseholdContext && { backgroundColor: colors.primary }]}
              onPress={() => setHouseholdContext(true)}
            >
              <Text style={[s.switcherLabel, { color: isHouseholdContext ? '#fff' : colors.textPrimary }]}>
                {currentHousehold.nombre}
              </Text>
            </Pressable>
          </View>
        )}

        {isHouseholdContext && !isAdmin && (
          <View style={[s.infoBox, { backgroundColor: colors.primaryLight }]}>
            <Text style={[Typography.bodySmall, { color: colors.primary }]}>
              Solo el admin del hogar puede crear y editar {view === 'presupuestos' ? 'presupuestos' : 'objetivos'}
            </Text>
          </View>
        )}

        {view === 'presupuestos' ? (
        isLoading ? (
          <ScreenLoader />
        ) : budgets.length === 0 ? (
          <View style={s.emptyInline}>
            <Ionicons name="trophy-outline" size={44} color={colors.textTertiary} />
            <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
              Sin presupuestos activos
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
              {isAdmin
                ? `Creá un presupuesto para controlar tus gastos ${isHouseholdContext ? 'del hogar' : 'personales'} por categoría`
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
                      <Ionicons name={resolveCategoryIcon(budget.category.icono)} size={16} color={iconContrastColor(budget.category.color)} />
                    </View>
                    <View>
                      <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                        {budget.category.nombre}
                      </Text>
                      <Text style={[Typography.label, { color: colors.textSecondary }]}>Mensual</Text>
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
                    {/* Pasado el 100% el número deja de ser informativo (podés ver
                        "25000%" con un límite chico) — mostramos el tope en vez
                        del porcentaje real, que ya queda claro por el badge de arriba. */}
                    {!isExceeded && (
                      <Text style={[Typography.headingSmall, { color: barColor }]}>
                        {budget.porcentaje}%
                      </Text>
                    )}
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

                {/* Montos — cada columna es flex:1 para que ninguna pueda
                    empujar a las otras fuera de la tarjeta cuando el número
                    es largo (p. ej. un excedente grande). */}
                <View style={s.budgetAmounts}>
                  <View style={s.budgetAmountCol}>
                    <Text style={[Typography.label, { color: colors.textSecondary }]}>Gastado</Text>
                    <Text style={[Typography.amountSmall, { color: barColor }]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatCurrency(budget.gastado, currency)}
                    </Text>
                  </View>
                  <View style={[s.budgetAmountCol, { alignItems: 'center' }]}>
                    <Text style={[Typography.label, { color: colors.textSecondary }]}>Límite</Text>
                    <Text style={[Typography.amountSmall, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatCurrency(budget.monto_limite, currency)}
                    </Text>
                  </View>
                  <View style={[s.budgetAmountCol, { alignItems: 'flex-end' }]}>
                    <Text style={[Typography.label, { color: colors.textSecondary }]}>
                      {remaining < 0 ? 'Excedido por' : 'Disponible'}
                    </Text>
                    <Text
                      style={[Typography.amountSmall, { color: remaining >= 0 ? colors.income : colors.expense }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatCurrency(Math.abs(remaining), currency)}
                    </Text>
                  </View>
                </View>

                {/* Editar / Eliminar (solo admin) */}
                {isAdmin && (
                  <View style={[s.cardActions, { borderTopColor: colors.border }]}>
                    <Pressable onPress={() => openEditModal(budget)} hitSlop={8}>
                      <Text style={[Typography.label, { color: colors.primary }]}>Editar</Text>
                    </Pressable>
                    <Pressable onPress={() => handleDeactivate(budget.id, budget.category.nombre)} hitSlop={8}>
                      <Text style={[Typography.label, { color: colors.error }]}>Eliminar presupuesto</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )
        ) : (
          isLoadingGoals ? (
            <ScreenLoader />
          ) : (<>
          {generalSaved > 0 && (
            <Pressable
              onPress={() => router.push('/savings/general' as Parameters<typeof router.push>[0])}
              style={({ pressed }) => [s.budgetCard, { backgroundColor: colors.surface }, pressed && { opacity: 0.8 }]}
            >
              <View style={s.budgetHeader}>
                <View style={[s.budgetTitle, { flex: 1 }]}>
                  <View style={[s.catIcon, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="wallet-outline" size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>Ahorro general</Text>
                    <Text style={[Typography.label, { color: colors.textSecondary }]}>Guardado en Ahorro sin elegir objetivo</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </View>
              <View style={s.budgetAmountCol}>
                <Text style={[Typography.label, { color: colors.textSecondary }]}>Ahorrado</Text>
                <Text style={[Typography.amountSmall, { color: colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatCurrency(generalSaved, currency)}
                </Text>
              </View>
            </Pressable>
          )}
          {goals.length === 0 ? (
            <View style={s.emptyInline}>
              <Ionicons name="flag-outline" size={44} color={colors.textTertiary} />
              <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                Sin objetivos activos
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary, textAlign: 'center' }]}>
                {isAdmin
                  ? `Creá un objetivo para juntar plata${isHouseholdContext ? ' entre todo el hogar' : ''} con un propósito`
                  : 'El admin del hogar todavía no configuró objetivos'}
              </Text>
              {isAdmin && (
                <Pressable
                  style={[s.addBtn, { backgroundColor: colors.primary, marginTop: Spacing[2] }]}
                  onPress={openCreateGoalModal}
                >
                  <Text style={[Typography.label, { color: '#fff' }]}>+ Crear objetivo</Text>
                </Pressable>
              )}
            </View>
          ) : (
            goals.map((goal) => {
              const barColor = colors.income;
              const remaining = Math.max(goal.monto_objetivo - goal.ahorrado, 0);

              // Ritmo sugerido: solo tiene sentido si falta plata y la fecha límite no pasó.
              let paceLabel: string | null = null;
              if (remaining > 0 && goal.fecha_objetivo) {
                const monthsLeft = monthsUntilGoal(goal.fecha_objetivo);
                if (monthsLeft >= 0) {
                  const perMonth = remaining / Math.max(monthsLeft, 1);
                  paceLabel = `Ahorrá ${formatCurrency(perMonth, currency)} por mes para llegar a tiempo`;
                }
              }

              return (
                <View key={goal.id} style={[s.budgetCard, { backgroundColor: colors.surface }]}>
                  <Pressable
                    onPress={() => router.push(`/savings/${goal.id}` as Parameters<typeof router.push>[0])}
                    style={({ pressed }) => [s.budgetHeader, pressed && { opacity: 0.7 }]}
                  >
                    <View style={s.budgetTitle}>
                      <View style={[s.catIcon, { backgroundColor: goal.color + '25' }]}>
                        <Ionicons name={resolveCategoryIcon(goal.icono)} size={16} color={iconContrastColor(goal.color)} />
                      </View>
                      <View>
                        <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                          {goal.nombre}
                        </Text>
                        {goal.fecha_objetivo && (
                          <Text style={[Typography.label, { color: colors.textSecondary }]}>
                            Meta: {new Date(goal.fecha_objetivo + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </Text>
                        )}
                      </View>
                    </View>
                    <Text style={[Typography.headingSmall, { color: barColor }]}>
                      {Math.min(goal.porcentaje, 100)}%
                    </Text>
                  </Pressable>

                  <View style={[s.progressTrack, { backgroundColor: colors.border }]}>
                    <View
                      style={[
                        s.progressFill,
                        { width: `${Math.min(goal.porcentaje, 100)}%`, backgroundColor: barColor },
                      ]}
                    />
                  </View>

                  <View style={s.budgetAmounts}>
                    <View style={s.budgetAmountCol}>
                      <Text style={[Typography.label, { color: colors.textSecondary }]}>Ahorrado</Text>
                      <Text style={[Typography.amountSmall, { color: barColor }]} numberOfLines={1} adjustsFontSizeToFit>
                        {formatCurrency(goal.ahorrado, currency)}
                      </Text>
                    </View>
                    <View style={[s.budgetAmountCol, { alignItems: 'center' }]}>
                      <Text style={[Typography.label, { color: colors.textSecondary }]}>Meta</Text>
                      <Text style={[Typography.amountSmall, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                        {formatCurrency(goal.monto_objetivo, currency)}
                      </Text>
                    </View>
                    <View style={[s.budgetAmountCol, { alignItems: 'flex-end' }]}>
                      <Text style={[Typography.label, { color: colors.textSecondary }]}>Falta</Text>
                      <Text style={[Typography.amountSmall, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                        {formatCurrency(remaining, currency)}
                      </Text>
                    </View>
                  </View>

                  {paceLabel && (
                    <Text style={[Typography.bodySmall, { color: colors.textSecondary, marginTop: Spacing[1] }]}>
                      {paceLabel}
                    </Text>
                  )}

                  {isAdmin && (
                    <View style={[s.cardActions, { borderTopColor: colors.border }]}>
                      <Pressable onPress={() => openEditGoalModal(goal)} hitSlop={8}>
                        <Text style={[Typography.label, { color: colors.primary }]}>Editar</Text>
                      </Pressable>
                      <Pressable onPress={() => handleArchiveGoal(goal.id, goal.nombre)} hitSlop={8}>
                        <Text style={[Typography.label, { color: colors.error }]}>Eliminar objetivo</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })
          )}
          </>)
        )}
      </ScrollView>

      {/* Modal crear presupuesto */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardPaddingView style={s.modalOverlay}>
          <View style={[s.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.headingMedium, { color: colors.textPrimary }]}>
              {editingBudget ? 'Editar presupuesto' : 'Nuevo presupuesto'}
            </Text>
            <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
              Límite mensual de gastos por categoría
            </Text>

            {/* Selector de categoría — al editar queda fija, no se puede cambiar
                (cambiarla haría de esto otro presupuesto distinto). */}
            <View>
              <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
                Categoría
              </Text>
              <View style={s.catGrid}>
                {categories.map((item) => {
                  const isSelected = selectedCategoryId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={[
                        s.catChip,
                        {
                          backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                          borderColor: isSelected ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => setSelectedCategoryId(item.id)}
                    >
                      <Ionicons name={resolveCategoryIcon(item.icono)} size={14} color={isSelected ? colors.primary : colors.textSecondary} />
                      <Text style={[Typography.label, { color: isSelected ? colors.primary : colors.textSecondary }]}>
                        {item.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
                {/* Crear una categoría sin salir de acá; queda elegida. */}
                {!editingBudget && (
                  <QuickCategoryCreate
                    tipo="egreso"
                    onCreated={(cat) => {
                      setCategories((prev) => {
                        const others = prev.filter((c) => c.nombre.trim().toUpperCase() === 'OTRO');
                        const rest = prev.filter((c) => c.nombre.trim().toUpperCase() !== 'OTRO');
                        return [...rest, cat, ...others];
                      });
                      setSelectedCategoryId(cat.id);
                    }}
                  />
                )}
              </View>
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
                onChangeText={(t) => setLimitAmount(formatAmountInput(t))}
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
                  : <Text style={[Typography.label, { color: '#fff' }]}>{editingBudget ? 'Guardar' : 'Crear'}</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardPaddingView>
        {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
        <Toast />
      </Modal>

      <ConfirmDialog
        visible={!!deactivateTarget}
        title="Eliminar presupuesto"
        message={`¿Eliminar el presupuesto de "${deactivateTarget?.categoryName ?? ''}"?`}
        confirmLabel="Eliminar"
        destructive
        loading={isDeactivating}
        onConfirm={confirmDeactivate}
        onCancel={() => setDeactivateTarget(null)}
      />

      {/* Modal crear/editar objetivo */}
      <GoalModal
        visible={showGoalModal}
        editingGoal={editingGoal}
        currency={currency}
        householdId={isHouseholdContext ? currentHousehold?.id ?? null : null}
        userId={user?.id ?? null}
        onClose={() => setShowGoalModal(false)}
        onSaved={loadGoals}
      />

      <ConfirmDialog
        visible={!!archiveGoalTarget}
        title="Eliminar objetivo"
        message={`¿Eliminar el objetivo "${archiveGoalTarget?.nombre ?? ''}"? Las transacciones que ya cargaste no se borran.`}
        confirmLabel="Eliminar"
        destructive
        loading={isArchivingGoal}
        onConfirm={confirmArchiveGoal}
        onCancel={() => setArchiveGoalTarget(null)}
      />
    </>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: Spacing[4], paddingTop: Spacing[12], gap: Spacing[4], paddingBottom: 40 },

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
    switcher: { flexDirection: 'row', borderWidth: 1.5, borderRadius: 8, overflow: 'hidden', alignSelf: 'flex-start' },
    switcherBtn: { paddingHorizontal: 18, paddingVertical: 10 },
    switcherLabel: { fontSize: FontSize.md, fontFamily: FontFamily.semiBold },

    viewToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceElevated,
      borderRadius: BorderRadius.lg,
      padding: 4,
      gap: 4,
    },
    viewToggleBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: BorderRadius.md,
    },
    viewToggleLabel: { ...Typography.label, fontSize: 15 },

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
      gap: Spacing[3],
    },
    budgetAmountCol: { flex: 1 },
    cardActions: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: Spacing[5],
      paddingTop: Spacing[3],
      borderTopWidth: 1,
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
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing[2] },
    catChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[1],
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[2],
      borderRadius: BorderRadius.md,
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


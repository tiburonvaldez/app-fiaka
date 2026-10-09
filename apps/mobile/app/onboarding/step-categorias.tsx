import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import * as Haptics from 'expo-haptics';

import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { CategoryService } from '@/src/services/category.service';
import { BudgetService } from '@/src/services/budget.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { DEFAULT_CATEGORY_ICON, resolveCategoryIcon } from '@fiaka/shared';
import type { Category } from '@fiaka/shared';

type Props = { onNext: () => void; onBack: () => void };

type BudgetDraft = { id: string; categoryId: string | null; monto: string };

function parseAmount(raw: string): number {
  return parseFloat(raw.replace(/\./g, '').replace(',', '.'));
}

function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intDigits = rawInt.replace(/\D/g, '');
  const intFormatted = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

export default function OnboardingStepCategorias({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoadingCats, setIsLoadingCats] = useState(true);
  const [newCatName, setNewCatName] = useState('');
  const [isAddingCat, setIsAddingCat] = useState(false);

  const [budgets, setBudgets] = useState<BudgetDraft[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    CategoryService.getForUser(user.id, 'egreso')
      .then(setCategories)
      .catch(() => {})
      .finally(() => setIsLoadingCats(false));
  }, [user]);

  async function handleAddCategory() {
    const nombre = newCatName.trim();
    if (!nombre || !user) return;
    setIsAddingCat(true);
    try {
      const created = await CategoryService.create(
        { nombre, color: '#6B7280', icono: DEFAULT_CATEGORY_ICON, tipo: 'egreso' },
        user.id
      );
      setCategories((prev) => [...prev, created]);
      setNewCatName('');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // best effort
    } finally {
      setIsAddingCat(false);
    }
  }

  function addBudgetRow() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBudgets((prev) => [...prev, { id: `${Date.now()}`, categoryId: null, monto: '' }]);
  }

  function updateBudget(id: string, patch: Partial<BudgetDraft>) {
    setBudgets((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function removeBudget(id: string) {
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  }

  async function handleContinue() {
    if (!user || !currentHousehold) { onNext(); return; }
    setIsSaving(true);
    try {
      const jobs = budgets
        .filter((b) => b.categoryId && parseAmount(b.monto) > 0)
        .map((b) => BudgetService.create({
          household_id: currentHousehold.id,
          category_id: b.categoryId!,
          monto_limite: parseAmount(b.monto),
          periodo: 'mensual',
        }));
      if (jobs.length > 0) await Promise.allSettled(jobs);
    } catch {
      // best effort
    } finally {
      setIsSaving(false);
      onNext();
    }
  }

  const s = styles(colors);

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Ionicons name="pricetag-outline" size={48} color={colors.primary} style={s.emoji} />
      <Text style={s.title}>Tus categorías</Text>
      <Text style={s.subtitle}>
        Ya tenés estas disponibles. Agregá las que te falten — podés editarlas después cuando quieras.
      </Text>

      <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={s.chipGrid}>
          {categories.map((c) => (
            <View key={c.id} style={[s.chip, { borderColor: colors.border, backgroundColor: colors.background }]}>
              <Ionicons name={resolveCategoryIcon(c.icono)} size={14} color={colors.textSecondary} />
              <Text style={[Typography.bodySmall, { color: colors.textPrimary }]}>{c.nombre}</Text>
            </View>
          ))}
          {isLoadingCats && (
            <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Cargando…</Text>
          )}
        </View>

        <View style={[s.addRow, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <TextInput
            style={[s.addInput, { color: colors.textPrimary }]}
            placeholder="Nueva categoría (ej: Mascotas)"
            placeholderTextColor={colors.textTertiary}
            value={newCatName}
            onChangeText={setNewCatName}
            onBlur={() => {}}
            onSubmitEditing={handleAddCategory}
          />
          <Pressable onPress={handleAddCategory} disabled={!newCatName.trim() || isAddingCat} hitSlop={8}>
            <Text style={[Typography.label, { color: newCatName.trim() ? colors.primary : colors.textTertiary }]}>
              Agregar
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Presupuesto — solo si ya tiene hogar, porque los presupuestos son del hogar */}
      {currentHousehold && (
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary, marginBottom: Spacing[3] }]}>
            Presupuesto mensual (opcional)
          </Text>

          {budgets.map((b) => (
            <View key={b.id} style={s.budgetRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catPicker}>
                {categories.map((c) => {
                  const selected = b.categoryId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      style={[
                        s.miniChip,
                        { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.background },
                      ]}
                      onPress={() => updateBudget(b.id, { categoryId: c.id })}
                    >
                      <Ionicons name={resolveCategoryIcon(c.icono)} size={12} color={selected ? '#fff' : colors.textSecondary} />
                      <Text style={[Typography.caption, { color: selected ? '#fff' : colors.textSecondary }]}>{c.nombre}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={s.budgetAmountRow}>
                <TextInput
                  style={[s.budgetAmountInput, { borderColor: colors.border, backgroundColor: colors.background, color: colors.textPrimary }]}
                  placeholder="Límite $"
                  placeholderTextColor={colors.textTertiary}
                  value={b.monto}
                  onChangeText={(t) => updateBudget(b.id, { monto: formatAmountInput(t) })}
                  keyboardType="decimal-pad"
                  onBlur={() => {}}
                />
                <Pressable onPress={() => removeBudget(b.id)} hitSlop={10} style={s.removeBtn}>
                  <Text style={{ color: colors.error, fontSize: 20, lineHeight: 20 }}>×</Text>
                </Pressable>
              </View>
            </View>
          ))}

          <Pressable style={[s.addBudgetBtn, { borderColor: colors.primary }]} onPress={addBudgetRow}>
            <Text style={[Typography.label, { color: colors.primary }]}>+ Agregar presupuesto</Text>
          </Pressable>
        </View>
      )}

      <Pressable
        style={[s.button, { backgroundColor: colors.primary }, isSaving && { opacity: 0.6 }]}
        onPress={handleContinue}
        disabled={isSaving}
      >
        <Text style={s.buttonText}>{isSaving ? 'Guardando…' : 'Continuar'}</Text>
      </Pressable>

      <Pressable style={s.backButton} onPress={onBack} disabled={isSaving}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Volver</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    scroll: { flex: 1 },
    container: { padding: Spacing[6], alignItems: 'center', paddingBottom: Spacing[8] },
    emoji: { alignSelf: 'center', marginBottom: Spacing[3] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },

    card: {
      width: '100%',
      borderWidth: 1,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      marginBottom: Spacing[4],
    },
    chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: Spacing[3] },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
    },
    addRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[3],
    },
    addInput: { flex: 1, paddingVertical: Spacing[3], fontSize: 14 },

    budgetRow: { marginBottom: Spacing[3] },
    catPicker: { marginBottom: Spacing[2] },
    miniChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      marginRight: 6,
    },
    budgetAmountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    budgetAmountInput: {
      flex: 1,
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing[3],
      paddingVertical: Spacing[3],
      fontSize: 14,
    },
    removeBtn: { padding: 4 },
    addBudgetBtn: {
      borderWidth: 1,
      borderStyle: 'dashed',
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing[3],
      alignItems: 'center',
    },

    button: {
      width: '100%',
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { padding: Spacing[3] },
  });

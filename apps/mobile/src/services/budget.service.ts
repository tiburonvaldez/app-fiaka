import type { CreateBudgetInput } from '@fiaka/shared';

import { supabase } from './supabase';

export type BudgetRow = {
  id: string;
  household_id: string | null;
  category_id: string;
  monto_limite: number;
  periodo: 'mensual';
  activo: boolean;
  gastado: number;
  porcentaje: number;
  category: { nombre: string; color: string; icono: string };
};

export const BudgetService = {
  async getForHousehold(householdId: string): Promise<BudgetRow[]> {
    const { data, error } = await supabase
      .from('budgets')
      .select('*, categories(nombre, color, icono)')
      .eq('household_id', householdId)
      .eq('activo', true);

    if (error) throw error;

    const enriched = await Promise.all(
      (data ?? []).map(async (b) => {
        const { data: spentData } = await supabase.rpc('get_budget_spent', { p_budget_id: b.id });
        const gastado = (spentData as number) ?? 0;
        const porcentaje = b.monto_limite > 0 ? Math.round((gastado / b.monto_limite) * 100) : 0;
        const cat = b.categories as { nombre: string; color: string; icono: string } | null;
        return {
          ...b,
          gastado,
          porcentaje,
          category: cat ?? { nombre: 'Sin categoría', color: '#94A3B8', icono: '❓' },
        };
      })
    );

    return enriched as BudgetRow[];
  },

  async create(input: CreateBudgetInput): Promise<void> {
    const { error } = await supabase.from('budgets').insert({ ...input, activo: true });
    if (error) throw error;
  },

  async deactivate(budgetId: string): Promise<void> {
    const { error } = await supabase
      .from('budgets')
      .update({ activo: false })
      .eq('id', budgetId);
    if (error) throw error;
  },
};

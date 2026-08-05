import type { CreateBudgetInput, UpdateBudgetInput } from '@fiaka/shared';

import { supabase } from './supabase';

export type BudgetRow = {
  id: string;
  household_id: string | null;
  user_id: string | null;
  category_id: string;
  monto_limite: number;
  periodo: 'mensual';
  activo: boolean;
  gastado: number;
  porcentaje: number;
  category: { nombre: string; color: string; icono: string };
};

// get_budget_spent ya sabe sumar tanto por household_id como por user_id
// (ver migración personal_budgets), así que enriquecer una fila es idéntico
// sin importar el scope — se comparte entre getForHousehold y getForUser.
async function enrich(rows: Record<string, unknown>[]): Promise<BudgetRow[]> {
  const enriched = await Promise.all(
    rows.map(async (b) => {
      const { data: spentData } = await supabase.rpc('get_budget_spent', { p_budget_id: b.id as string });
      const gastado = (spentData as number) ?? 0;
      const monto = b.monto_limite as number;
      const porcentaje = monto > 0 ? Math.round((gastado / monto) * 100) : 0;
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
}

export const BudgetService = {
  async getForHousehold(householdId: string): Promise<BudgetRow[]> {
    const { data, error } = await supabase
      .from('budgets')
      .select('*, categories(nombre, color, icono)')
      .eq('household_id', householdId)
      .eq('activo', true);

    if (error) throw error;
    return enrich(data ?? []);
  },

  /** Presupuestos personales: sin hogar, scoped a un usuario. */
  async getForUser(userId: string): Promise<BudgetRow[]> {
    const { data, error } = await supabase
      .from('budgets')
      .select('*, categories(nombre, color, icono)')
      .is('household_id', null)
      .eq('user_id', userId)
      .eq('activo', true);

    if (error) throw error;
    return enrich(data ?? []);
  },

  async create(input: CreateBudgetInput): Promise<void> {
    const { error } = await supabase.from('budgets').insert({ ...input, activo: true });
    if (error) throw error;
  },

  async update(budgetId: string, input: UpdateBudgetInput): Promise<void> {
    const { error } = await supabase.from('budgets').update(input).eq('id', budgetId);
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

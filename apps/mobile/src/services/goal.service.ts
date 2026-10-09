import type { CreateGoalInput, UpdateGoalInput } from '@fiaka/shared';

import { supabase } from './supabase';

export type GoalRow = {
  id: string;
  nombre: string;
  color: string;
  icono: string;
  household_id: string | null;
  user_id: string | null;
  monto_objetivo: number;
  fecha_objetivo: string | null;
  ahorrado: number;
  porcentaje: number;
};

let ahorroCategoryId: string | null = null;

/** La categoría de sistema "Ahorro" es fija — se resuelve una sola vez por sesión. */
async function getAhorroCategoryId(): Promise<string> {
  if (ahorroCategoryId) return ahorroCategoryId;
  const { data, error } = await supabase
    .from('categories')
    .select('id')
    .eq('nombre', 'Ahorro')
    .eq('es_sistema', true)
    .single();

  if (error || !data) throw error ?? new Error('Categoría "Ahorro" no encontrada');
  ahorroCategoryId = data.id;
  return data.id;
}

async function enrich(rows: Record<string, unknown>[]): Promise<GoalRow[]> {
  const enriched = await Promise.all(
    rows.map(async (g) => {
      const { data: savedData } = await supabase.rpc('get_goal_saved', { p_category_id: g.id as string });
      const ahorrado = (savedData as number) ?? 0;
      const monto = g.monto_objetivo as number;
      const porcentaje = monto > 0 ? Math.round((ahorrado / monto) * 100) : 0;
      return { ...g, ahorrado, porcentaje };
    })
  );
  return enriched as GoalRow[];
}

export const GoalService = {
  async getForUser(userId: string): Promise<GoalRow[]> {
    const ahorroId = await getAhorroCategoryId();
    const { data, error } = await supabase
      .from('categories')
      .select('id, nombre, color, icono, household_id, user_id, monto_objetivo, fecha_objetivo')
      .eq('parent_id', ahorroId)
      .eq('user_id', userId)
      .is('household_id', null)
      .eq('archivada', false);

    if (error) throw error;
    return enrich(data ?? []);
  },

  async getForHousehold(householdId: string): Promise<GoalRow[]> {
    const ahorroId = await getAhorroCategoryId();
    const { data, error } = await supabase
      .from('categories')
      .select('id, nombre, color, icono, household_id, user_id, monto_objetivo, fecha_objetivo')
      .eq('parent_id', ahorroId)
      .eq('household_id', householdId)
      .eq('archivada', false);

    if (error) throw error;
    return enrich(data ?? []);
  },

  async create(input: CreateGoalInput): Promise<void> {
    const ahorroId = await getAhorroCategoryId();
    const { error } = await supabase.from('categories').insert({
      nombre: input.nombre,
      color: input.color,
      icono: input.icono,
      monto_objetivo: input.monto_objetivo,
      fecha_objetivo: input.fecha_objetivo ?? null,
      household_id: input.household_id ?? null,
      user_id: input.user_id ?? null,
      parent_id: ahorroId,
      tipo: 'egreso',
      scope: input.household_id ? 'hogar' : 'personal',
      es_sistema: false,
      archivada: false,
    });
    if (error) throw error;
  },

  async update(goalId: string, input: UpdateGoalInput): Promise<void> {
    const { error } = await supabase
      .from('categories')
      .update(input)
      .eq('id', goalId)
      .eq('es_sistema', false);
    if (error) throw error;
  },

  /** Soft-delete: mismo criterio que categorías normales. */
  async archive(goalId: string): Promise<void> {
    const { error } = await supabase
      .from('categories')
      .update({ archivada: true })
      .eq('id', goalId)
      .eq('es_sistema', false);
    if (error) throw error;
  },
};

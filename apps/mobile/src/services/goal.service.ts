import { formatCurrency, type CreateGoalInput, type UpdateGoalInput } from '@fiaka/shared';

import { supabase } from './supabase';

export type GoalRow = {
  id: string;
  nombre: string;
  color: string;
  icono: string;
  household_id: string | null;
  user_id: string | null;
  /** 0 en los ahorros (no tienen meta). */
  monto_objetivo: number;
  fecha_objetivo: string | null;
  /** true = ahorro (plata guardada, sin meta); false = objetivo (meta con monto). */
  es_ahorro: boolean;
  ahorrado: number;
  porcentaje: number;
};

export type GoalContribution = {
  id: string;
  /** 'aporte' = movimiento en la categoría; 'ajuste' = monto inicial, edición o retiro (no es gasto). */
  kind: 'aporte' | 'ajuste';
  fecha: string;
  /** En un ajuste puede ser negativo (se bajó lo ahorrado o se retiró). */
  monto: number;
  descripcion: string | null;
  metodo: string | null;
  /** Quién aportó (objetivos del hogar). */
  persona: string | null;
  esMio: boolean;
};

const GOAL_COLUMNS = 'id, nombre, color, icono, household_id, user_id, monto_objetivo, fecha_objetivo, es_ahorro';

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
      const ahorrado = Number(savedData ?? 0);
      const monto = Number(g.monto_objetivo ?? 0);
      const porcentaje = monto > 0 ? Math.round((ahorrado / monto) * 100) : 0;
      return { ...g, monto_objetivo: monto, es_ahorro: !!g.es_ahorro, ahorrado, porcentaje };
    })
  );
  return enriched as GoalRow[];
}

/** Subcategorías de Ahorro del usuario: ahorros (esAhorro) u objetivos personales. */
async function listPersonal(userId: string, esAhorro: boolean): Promise<GoalRow[]> {
  const ahorroId = await getAhorroCategoryId();
  const { data, error } = await supabase
    .from('categories')
    .select(GOAL_COLUMNS)
    .eq('parent_id', ahorroId)
    .eq('user_id', userId)
    .is('household_id', null)
    .eq('es_ahorro', esAhorro)
    .eq('archivada', false)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return enrich(data ?? []);
}

export const GoalService = {
  /** Id de la categoría de sistema "Ahorro" (padre de ahorros y objetivos). */
  getAhorroCategoryId,

  /** Objetivos personales (metas con monto). No incluye los ahorros. */
  getForUser(userId: string): Promise<GoalRow[]> {
    return listPersonal(userId, false);
  },

  /**
   * Fija cuánto hay ahorrado: la diferencia queda como ajuste con historial
   * (no es gasto ni ingreso). Devuelve la diferencia registrada.
   */
  async adjust(goalId: string, saldoReal: number, motivo?: string): Promise<number> {
    const { data, error } = await supabase.rpc('adjust_savings', {
      p_goal_id: goalId,
      p_saldo_real: saldoReal,
      ...(motivo ? { p_motivo: motivo } : {}),
    });
    if (error) throw error;
    return Number(data);
  },

  /** Un ahorro u objetivo con lo ahorrado y su porcentaje (pantalla de detalle). */
  async getById(goalId: string): Promise<GoalRow | null> {
    const { data, error } = await supabase
      .from('categories')
      .select(GOAL_COLUMNS)
      .eq('id', goalId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const [goal] = await enrich([data]);
    return goal ?? null;
  },

  /** Aportes (gastos) y ajustes (monto inicial, ediciones, retiros) de un ahorro u objetivo. Más nuevos primero. */
  async getContributions(goalId: string, userId: string): Promise<GoalContribution[]> {
    const [{ data, error }, { data: adj, error: adjError }] = await Promise.all([
      supabase
        .from('transactions')
        .select('id, fecha, monto, descripcion, created_at, user_id, payment_methods(nombre), users(nombre)')
        .eq('categoria_id', goalId)
        .eq('tipo', 'egreso')
        .is('deleted_at', null)
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('savings_adjustments')
        .select('id, fecha, monto, saldo_anterior, saldo_nuevo, motivo, created_at')
        .eq('user_id', userId)
        .eq('goal_id', goalId),
    ]);
    if (error) throw error;
    if (adjError) throw adjError;

    const aportes = (data ?? []).map((r) => ({
      id: r.id,
      kind: 'aporte' as const,
      fecha: r.fecha,
      createdAt: r.created_at,
      monto: Number(r.monto),
      descripcion: r.descripcion,
      metodo: (r.payment_methods as { nombre: string } | null)?.nombre ?? null,
      persona: (r.users as { nombre: string } | null)?.nombre ?? null,
      esMio: r.user_id === userId,
    }));
    const ajustes = (adj ?? []).map((a) => ({
      id: a.id,
      kind: 'ajuste' as const,
      fecha: a.fecha,
      createdAt: a.created_at,
      monto: Number(a.monto),
      descripcion: a.motivo ?? `De ${formatCurrency(Number(a.saldo_anterior), 'ARS')} a ${formatCurrency(Number(a.saldo_nuevo), 'ARS')}`,
      metodo: null,
      persona: null,
      esMio: true,
    }));
    // Más nuevos primero (por fecha y, dentro del mismo día, por hora de carga).
    return [...aportes, ...ajustes]
      .sort((x, y) => (x.fecha === y.fecha ? y.createdAt.localeCompare(x.createdAt) : y.fecha.localeCompare(x.fecha)))
      .map(({ createdAt: _createdAt, ...rest }) => rest);
  },

  async getForHousehold(householdId: string): Promise<GoalRow[]> {
    const ahorroId = await getAhorroCategoryId();
    const { data, error } = await supabase
      .from('categories')
      .select(GOAL_COLUMNS)
      .eq('parent_id', ahorroId)
      .eq('household_id', householdId)
      .eq('es_ahorro', false)
      .eq('archivada', false);

    if (error) throw error;
    return enrich(data ?? []);
  },

  /** Crea el objetivo y devuelve su id (para cargarle lo que ya estaba ahorrado). */
  async create(input: CreateGoalInput): Promise<string> {
    const ahorroId = await getAhorroCategoryId();
    const { data, error } = await supabase.from('categories').insert({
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
    }).select('id').single();
    if (error) throw error;
    return data.id;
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

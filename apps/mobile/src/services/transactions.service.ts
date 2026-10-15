import type { CreateTransactionInput } from '@fiaka/shared';
import { calculateEqualSplits } from '@fiaka/shared';

import { supabase } from './supabase';

export type LocalTransaction = {
  id: string;
  tipo: 'ingreso' | 'egreso';
  monto: number;
  moneda: string;
  fecha: string;
  descripcion: string | null;
  es_compartida: boolean;
  categories: { nombre: string; icono: string; color: string } | null;
};

type InstallmentAware = { installment_plan_id: string | null; cuota_numero: number | null };

/**
 * Una compra en cuotas inserta hasta 12 transacciones de una — sin esto,
 * "Últimos movimientos" quedaba tapado con varias cuotas de la MISMA compra
 * en vez de mostrar actividad realmente distinta. Se queda con la cuota 1
 * como representante de toda la compra (posición fija, no depende de en qué
 * orden hayan vuelto las filas de Supabase).
 */
function dedupeInstallments<T extends InstallmentAware>(rows: T[]): T[] {
  const bestForPlan = new Map<string, T>();
  for (const row of rows) {
    if (!row.installment_plan_id) continue;
    const current = bestForPlan.get(row.installment_plan_id);
    if (!current || (row.cuota_numero ?? Infinity) < (current.cuota_numero ?? Infinity)) {
      bestForPlan.set(row.installment_plan_id, row);
    }
  }
  const seenPlans = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (row.installment_plan_id) {
      if (seenPlans.has(row.installment_plan_id)) continue;
      seenPlans.add(row.installment_plan_id);
      result.push(bestForPlan.get(row.installment_plan_id)!);
    } else {
      result.push(row);
    }
  }
  return result;
}

export const TransactionsService = {
  async getPersonal(userId: string, params?: { from?: string; to?: string; limit?: number }) {
    let query = supabase
      .from('transactions')
      // installment_plans se trae para poder mostrar el progreso "3/12" en la lista;
      // payment_methods para el filtro por medio de pago en Movimientos.
      .select('*, categories(nombre, icono, color), installment_plans(cantidad_cuotas), payment_methods(nombre, tipo, banco, color)')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('fecha', { ascending: false });

    if (params?.from) query = query.gte('fecha', params.from);
    if (params?.to) query = query.lte('fecha', params.to);
    if (params?.limit) query = query.limit(params.limit);

    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  },

  /** `paymentMethodIds`: si viene, solo movimientos de esos métodos (las pestañas de cuentas de Inicio). */
  async getRecent(userId: string, limit = 5, paymentMethodIds?: string[]) {
    // Ordenado por created_at, no por fecha: una compra en cuotas inserta de
    // una las N transacciones futuras del plan, y esas fechas le ganaban
    // siempre a lo recién cargado hoy — "Últimos movimientos" quedaba
    // trabado mostrando cuotas de meses que todavía no llegaron.
    let query = supabase
      .from('transactions')
      .select('id, tipo, monto, moneda, descripcion, fecha, created_at, categoria_id, payment_method_id, installment_plan_id, cuota_numero, categories(nombre, icono, color), payment_methods(nombre), installment_plans(cantidad_cuotas)')
      .eq('user_id', userId)
      .is('deleted_at', null);
    if (paymentMethodIds) query = query.in('payment_method_id', paymentMethodIds);

    const { data, error } = await query
      // Desempate por fecha: una compra en cuotas inserta varias transacciones
      // con el mismo created_at (mismo lote), y sin este segundo criterio
      // Postgres las devuelve en orden arbitrario entre sí — los meses
      // aparecían salteados sin ninguna lógica.
      .order('created_at', { ascending: false })
      .order('fecha', { ascending: false })
      // Sobrepedimos: una sola compra en cuotas puede aportar hasta 12 filas,
      // así que pedimos de más para que, después de deduplicar por plan,
      // todavía queden `limit` movimientos realmente distintos.
      .limit(limit * 8);

    if (error) throw error;
    return dedupeInstallments(data ?? []).slice(0, limit);
  },

  async getHousehold(householdId: string, params?: { from?: string; to?: string }) {
    let query = supabase
      .from('transactions')
      .select('*, users!inner(nombre, avatar_url), categories(nombre, icono, color)')
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .order('fecha', { ascending: false });

    if (params?.from) query = query.gte('fecha', params.from);
    if (params?.to) query = query.lte('fecha', params.to);

    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  },

  async getById(id: string) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async create(input: CreateTransactionInput, userId: string) {
    const { miembros_split, ...transactionData } = input;

    const { data: transaction, error } = await supabase
      .from('transactions')
      .insert({
        ...transactionData,
        user_id: userId,
        estado_sync: 'synced',
      })
      .select()
      .single();

    if (error) throw error;

    if (input.es_compartida && miembros_split && miembros_split.length > 0) {
      const splits = calculateEqualSplits(input.monto, miembros_split);
      const { error: splitError } = await supabase.from('transaction_splits').insert(
        splits.map((s) => ({ ...s, transaction_id: transaction.id }))
      );
      if (splitError) throw splitError;
    }

    return transaction;
  },

  async update(id: string, input: Partial<CreateTransactionInput>) {
    const { miembros_split: _splits, ...updateData } = input;
    const { data, error } = await supabase
      .from('transactions')
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async softDelete(id: string) {
    const { error } = await supabase
      .from('transactions')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw error;
  },

  async restore(id: string) {
    const { error } = await supabase
      .from('transactions')
      .update({ deleted_at: null })
      .eq('id', id);

    if (error) throw error;
  },

  async getTrash(userId: string) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data, error } = await supabase
      .from('transactions')
      .select('*, categories(nombre, icono, color)')
      .eq('user_id', userId)
      .not('deleted_at', 'is', null)
      .gte('deleted_at', thirtyDaysAgo.toISOString())
      .order('deleted_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
  },

  async permanentDelete(id: string) {
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },

  async emptyTrash(userId: string) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('user_id', userId)
      .not('deleted_at', 'is', null)
      .gte('deleted_at', thirtyDaysAgo.toISOString());

    if (error) throw error;
  },

  async getLocalRecent(userId: string, limit = 5): Promise<LocalTransaction[]> {
    return TransactionsService.getRecent(userId, limit) as unknown as Promise<LocalTransaction[]>;
  },

  async getLocalPersonal(userId: string, params?: { from?: string; to?: string; limit?: number }): Promise<LocalTransaction[]> {
    return TransactionsService.getPersonal(userId, params) as Promise<LocalTransaction[]>;
  },

  async searchLocal(userId: string, term: string): Promise<LocalTransaction[]> {
    const lower = term.toLowerCase();
    const data = (await TransactionsService.getPersonal(userId)) as LocalTransaction[];
    return data.filter((t) => {
      const desc = t.descripcion?.toLowerCase() ?? '';
      const cat = t.categories?.nombre?.toLowerCase() ?? '';
      const amount = String(t.monto);
      return desc.includes(lower) || cat.includes(lower) || amount.includes(lower);
    }) as LocalTransaction[];
  },

  async getLocalCount(userId: string): Promise<number> {
    const { count, error } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null);

    if (error) throw error;
    return count ?? 0;
  },

  async getCategoryBreakdown(userId: string, year: number, month: number, tipo: 'ingreso' | 'egreso') {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('monto, categories(id, nombre, icono, color)')
      .eq('user_id', userId)
      .eq('tipo', tipo)
      .is('deleted_at', null)
      .eq('moneda', 'ARS') // los dólares van aparte: nunca se suman a pesos
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;

    return groupByCategory(data ?? []);
  },

  async getHouseholdCategoryBreakdown(householdId: string, year: number, month: number, tipo: 'ingreso' | 'egreso') {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('monto, categories(id, nombre, icono, color)')
      .eq('household_id', householdId)
      .eq('tipo', tipo)
      .is('deleted_at', null)
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;

    return groupByCategory(data ?? []);
  },

  async getMonthSummary(userId: string, year: number, month: number) {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('tipo, monto')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .eq('moneda', 'ARS') // los dólares van aparte: nunca se suman a pesos
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;

    return summarize(data ?? []);
  },

  async getHouseholdMonthSummary(householdId: string, year: number, month: number) {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('tipo, monto')
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .eq('moneda', 'ARS') // los dólares van aparte: nunca se suman a pesos
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;

    return summarize(data ?? []);
  },

  /**
   * Cuánto lleva el usuario en una categoría (egresos, en pesos) en el mes de
   * `fecha`. Lo usa la confirmación al guardar un gasto ("Llevás $X en Súper
   * este mes").
   */
  async getCategoryMonthTotal(userId: string, categoriaId: string, fecha: string): Promise<number> {
    const [y, m] = fecha.slice(0, 10).split('-').map(Number);
    const from = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(y!, m!, 0).getDate();
    const to = `${y}-${String(m).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('monto')
      .eq('user_id', userId)
      .eq('categoria_id', categoriaId)
      .eq('tipo', 'egreso')
      .eq('moneda', 'ARS')
      .is('deleted_at', null)
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;
    return (data ?? []).reduce((acc, r) => acc + Number(r.monto), 0);
  },

  /** Lo que gastó cada miembro del hogar en el mes (egresos del hogar, en pesos). */
  async getHouseholdSpendByMember(householdId: string, year: number, month: number): Promise<{ user_id: string; total: number }[]> {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('user_id, monto')
      .eq('household_id', householdId)
      .eq('tipo', 'egreso')
      .eq('moneda', 'ARS')
      .is('deleted_at', null)
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;
    const totals = new Map<string, number>();
    for (const row of data ?? []) totals.set(row.user_id, (totals.get(row.user_id) ?? 0) + Number(row.monto));
    return [...totals.entries()].map(([user_id, total]) => ({ user_id, total })).sort((a, b) => b.total - a.total);
  },

  async getHouseholdRecent(householdId: string, limit = 5) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, tipo, monto, moneda, descripcion, fecha, created_at, installment_plan_id, cuota_numero, categories(nombre, icono, color), installment_plans(cantidad_cuotas)')
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('fecha', { ascending: false })
      .limit(limit * 8);

    if (error) throw error;
    return dedupeInstallments(data ?? []).slice(0, limit);
  },
};

type CategoryBreakdownRow = {
  monto: number;
  categories: { id: string; nombre: string; icono: string; color: string } | null;
};

function groupByCategory(rows: CategoryBreakdownRow[]) {
  // Postgres devuelve `numeric` como string vía PostgREST (para no perder
  // precisión) — sumar con += sin convertir hacía concatenación de texto en
  // vez de suma apenas había 2+ transacciones de la misma categoría.
  const map = new Map<string, { nombre: string; icono: string; color: string; total: number }>();
  for (const t of rows) {
    const cat = t.categories;
    const key = cat?.id ?? 'sin-categoria';
    const monto = Number(t.monto);
    const existing = map.get(key);
    if (existing) {
      existing.total += monto;
    } else {
      map.set(key, {
        nombre: cat?.nombre ?? 'Sin categoría',
        icono: cat?.icono ?? '❓',
        color: cat?.color ?? '#94A3B8',
        total: monto,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

function summarize(rows: Array<{ tipo: string; monto: number }>) {
  // Mismo motivo que groupByCategory: t.monto es string en runtime aunque el
  // tipo diga number, así que se castea antes de acumular con +=.
  const summary = rows.reduce(
    (acc, t) => {
      const monto = Number(t.monto);
      if (t.tipo === 'ingreso') acc.totalIngresos += monto;
      else acc.totalEgresos += monto;
      return acc;
    },
    { totalIngresos: 0, totalEgresos: 0 }
  );

  return {
    ...summary,
    balance: summary.totalIngresos - summary.totalEgresos,
  };
}

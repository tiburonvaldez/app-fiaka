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

export const TransactionsService = {
  async getPersonal(userId: string, params?: { from?: string; to?: string; limit?: number }) {
    let query = supabase
      .from('transactions')
      // installment_plans se trae para poder mostrar el progreso "3/12" en la lista.
      .select('*, categories(nombre, icono, color), installment_plans(cantidad_cuotas)')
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

  async getRecent(userId: string, limit = 5) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, tipo, monto, moneda, descripcion, fecha, categories(nombre, icono, color)')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('fecha', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data ?? [];
  },

  async getHousehold(householdId: string, params?: { from?: string; to?: string }) {
    let query = supabase
      .from('transactions')
      .select('*, users!inner(nombre, avatar_url)')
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
    return TransactionsService.getRecent(userId, limit) as Promise<LocalTransaction[]>;
  },

  async getLocalPersonal(userId: string, params?: { from?: string; to?: string; limit?: number }): Promise<LocalTransaction[]> {
    return TransactionsService.getPersonal(userId, params) as Promise<LocalTransaction[]>;
  },

  async searchLocal(userId: string, term: string): Promise<LocalTransaction[]> {
    const lower = term.toLowerCase();
    const data = await TransactionsService.getPersonal(userId);
    return data.filter((t: LocalTransaction) => {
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
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;

    return summarize(data ?? []);
  },

  async getHouseholdRecent(householdId: string, limit = 5) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, tipo, monto, moneda, descripcion, fecha, categories(nombre, icono, color)')
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .order('fecha', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data ?? [];
  },
};

type CategoryBreakdownRow = {
  monto: number;
  categories: { id: string; nombre: string; icono: string; color: string } | null;
};

function groupByCategory(rows: CategoryBreakdownRow[]) {
  const map = new Map<string, { nombre: string; icono: string; color: string; total: number }>();
  for (const t of rows) {
    const cat = t.categories;
    const key = cat?.id ?? 'sin-categoria';
    const existing = map.get(key);
    if (existing) {
      existing.total += t.monto;
    } else {
      map.set(key, {
        nombre: cat?.nombre ?? 'Sin categoría',
        icono: cat?.icono ?? '❓',
        color: cat?.color ?? '#94A3B8',
        total: t.monto,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

function summarize(rows: Array<{ tipo: string; monto: number }>) {
  const summary = rows.reduce(
    (acc, t) => {
      if (t.tipo === 'ingreso') acc.totalIngresos += t.monto;
      else acc.totalEgresos += t.monto;
      return acc;
    },
    { totalIngresos: 0, totalEgresos: 0 }
  );

  return {
    ...summary,
    balance: summary.totalIngresos - summary.totalEgresos,
  };
}

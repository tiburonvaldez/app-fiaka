import type { CreateTransactionInput } from '@fiaka/shared';
import { calculateEqualSplits } from '@fiaka/shared';

import { supabase } from './supabase';

export const TransactionsService = {
  async getPersonal(userId: string, params?: { from?: string; to?: string; limit?: number }) {
    let query = supabase
      .from('transactions')
      .select('*')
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
      .select('*')
      .eq('user_id', userId)
      .not('deleted_at', 'is', null)
      .gte('deleted_at', thirtyDaysAgo.toISOString())
      .order('deleted_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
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

    const summary = (data ?? []).reduce(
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
  },
};

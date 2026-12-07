import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './supabase';

// "Primeros pasos" del Inicio (2026-12-06): reemplaza al recorrido de pantallas
// del onboarding. Cada paso se da por hecho mirando los datos reales, así se
// tacha solo cuando el usuario lo hace por su cuenta.

export type FirstStepsProgress = {
  saldo: boolean;
  gasto: boolean;
  presupuesto: boolean;
  hogar: boolean;
  /** Cuenta a abrir para cargar el saldo: Efectivo o, si no hay, la primera que no sea tarjeta. */
  cashAccountId: string | null;
};

const hiddenKey = (userId: string) => `fiaka_first_steps_hidden_${userId}`;

export const FirstStepsService = {
  async getProgress(userId: string, householdId: string | null): Promise<FirstStepsProgress> {
    const budgets = supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('activo', true);
    const [methods, adjustments, txs, budgetCount] = await Promise.all([
      supabase.from('payment_methods').select('id, tipo, saldo_inicial').eq('user_id', userId).eq('archivado', false),
      supabase.from('balance_adjustments').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('deleted_at', null),
      householdId ? budgets.or(`user_id.eq.${userId},household_id.eq.${householdId}`) : budgets.eq('user_id', userId),
    ]);
    for (const r of [methods, adjustments, txs, budgetCount]) if (r.error) throw r.error;

    const accounts = (methods.data ?? []).filter((m) => m.tipo !== 'credito');
    return {
      saldo: accounts.some((m) => Number(m.saldo_inicial) !== 0) || (adjustments.count ?? 0) > 0,
      gasto: (txs.count ?? 0) > 0,
      presupuesto: (budgetCount.count ?? 0) > 0,
      hogar: !!householdId,
      cashAccountId: (accounts.find((m) => m.tipo === 'efectivo') ?? accounts[0])?.id ?? null,
    };
  },

  async isHidden(userId: string): Promise<boolean> {
    return (await AsyncStorage.getItem(hiddenKey(userId)).catch(() => null)) === '1';
  },

  hide(userId: string): Promise<void> {
    return AsyncStorage.setItem(hiddenKey(userId), '1').catch(() => {});
  },
};

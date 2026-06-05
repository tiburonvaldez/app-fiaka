import { supabase } from './supabase';

export type RecurringTransaction = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  categoria_id: string;
  payment_method_id: string | null;
  recurrencia_config: { frecuencia: 'mensual' | 'anual'; dia_del_mes: number } | null;
  categories: { nombre: string; icono: string; color: string } | null;
};

function daysUntilThisMonth(diaDelMes: number): number {
  const today = new Date();
  const targetThisMonth = new Date(today.getFullYear(), today.getMonth(), diaDelMes);

  if (diaDelMes < today.getDate()) {
    // Ya pasó este mes — calcular días hasta el mes que viene
    const targetNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, diaDelMes);
    return Math.ceil((targetNextMonth.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  return Math.ceil((targetThisMonth.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getRecurringStatus(diaDelMes: number): 'overdue' | 'today' | 'soon' | 'upcoming' {
  const today = new Date().getDate();
  const diff = diaDelMes - today;

  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= 7) return 'soon';
  return 'upcoming';
}

export const RecurringService = {
  async getAll(userId: string): Promise<RecurringTransaction[]> {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, tipo, monto, moneda, descripcion, categoria_id, payment_method_id, recurrencia_config, categories(nombre, icono, color)')
      .eq('user_id', userId)
      .eq('es_recurrente', true)
      .is('deleted_at', null);

    if (error) throw error;

    // Ordenar por día del mes
    return ((data ?? []) as RecurringTransaction[]).sort((a, b) => {
      const dayA = a.recurrencia_config?.dia_del_mes ?? 31;
      const dayB = b.recurrencia_config?.dia_del_mes ?? 31;
      return dayA - dayB;
    });
  },

  async getUpcomingDays(userId: string, days = 7): Promise<RecurringTransaction[]> {
    const all = await RecurringService.getAll(userId);
    const today = new Date().getDate();

    return all.filter((t) => {
      const dia = t.recurrencia_config?.dia_del_mes;
      if (!dia) return false;
      const diff = dia - today;
      return diff >= 0 && diff <= days;
    });
  },

  // Crea una copia no-recurrente para hoy (procesa el egreso/ingreso)
  async process(tx: RecurringTransaction, userId: string): Promise<void> {
    const today = new Date();
    const fecha = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const { error } = await supabase.from('transactions').insert({
      user_id: userId,
      tipo: tx.tipo,
      monto: tx.monto,
      moneda: tx.moneda,
      descripcion: tx.descripcion,
      categoria_id: tx.categoria_id,
      payment_method_id: tx.payment_method_id,
      fecha,
      es_recurrente: false,
      es_compartida: false,
      estado_sync: 'synced',
    });

    if (error) throw error;
  },
};

export { daysUntilThisMonth };

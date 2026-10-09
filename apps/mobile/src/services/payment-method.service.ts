import type { PaymentMethod, PaymentMethodType } from '@fiaka/shared';

import { supabase } from './supabase';

type CreatePaymentMethodInput = {
  nombre: string;
  tipo: PaymentMethodType;
  // Solo se envían cuando tipo === 'credito'.
  banco?: string | null;
  marca?: string | null;
  dia_cierre?: number | null;
  dia_vencimiento?: number | null;
  limite?: number | null;
  alerta_porcentaje?: number | null;
  color?: string | null;
  saldo_inicial?: number;
};

export const PaymentMethodService = {
  async getForUser(userId: string): Promise<PaymentMethod[]> {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('*')
      .eq('user_id', userId)
      .eq('archivado', false)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data as PaymentMethod[]) ?? [];
  },

  async create(input: CreatePaymentMethodInput, userId: string): Promise<PaymentMethod> {
    const { data, error } = await supabase
      .from('payment_methods')
      .insert({ ...input, user_id: userId })
      .select()
      .single();

    if (error) throw error;
    return data as PaymentMethod;
  },

  async update(id: string, input: Partial<CreatePaymentMethodInput>): Promise<PaymentMethod> {
    const { data, error } = await supabase
      .from('payment_methods')
      .update(input)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as PaymentMethod;
  },

  /** Solo las tarjetas de crédito, para la vista de resumen por tarjeta. */
  async getCards(userId: string): Promise<PaymentMethod[]> {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('*')
      .eq('user_id', userId)
      .eq('tipo', 'credito')
      .eq('archivado', false)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data as PaymentMethod[]) ?? [];
  },

  /**
   * Los métodos no se borran: borrar uno arrastraría en cascada sus planes de
   * cuotas, y los movimientos lo necesitan (es obligatorio). Se archiva: deja
   * de aparecer en listas y formularios, pero el historial queda intacto.
   */
  async archive(id: string): Promise<void> {
    const { error } = await supabase
      .from('payment_methods')
      .update({ archivado: true })
      .eq('id', id);

    if (error) throw error;
  },

  /**
   * "Ajustar saldo": el usuario dice cuánto tiene de verdad y movemos el saldo
   * inicial por la diferencia. No se crea ningún movimiento, así el ajuste no
   * aparece como gasto ni ingreso en gráficos ni presupuestos.
   */
  async adjustBalance(id: string, saldoActual: number, saldoReal: number): Promise<void> {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('saldo_inicial')
      .eq('id', id)
      .single();
    if (error) throw error;

    const nuevoInicial = Number(data.saldo_inicial) + (saldoReal - saldoActual);
    const { error: updateError } = await supabase
      .from('payment_methods')
      .update({ saldo_inicial: nuevoInicial })
      .eq('id', id);
    if (updateError) throw updateError;
  },
};

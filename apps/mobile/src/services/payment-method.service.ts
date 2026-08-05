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
};

export const PaymentMethodService = {
  async getForUser(userId: string): Promise<PaymentMethod[]> {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('*')
      .eq('user_id', userId)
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
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data as PaymentMethod[]) ?? [];
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from('payment_methods')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },
};

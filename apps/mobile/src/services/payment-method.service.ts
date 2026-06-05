import type { PaymentMethod, PaymentMethodType } from '@fiaka/shared';

import { supabase } from './supabase';

type CreatePaymentMethodInput = {
  nombre: string;
  tipo: PaymentMethodType;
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

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from('payment_methods')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },
};

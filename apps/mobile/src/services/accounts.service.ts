import type { PaymentMethodType } from '@fiaka/shared';

import { supabase } from './supabase';

/** Una fila por método de pago activo — ver `get_account_balances` en la migración 20261002000001. */
export type AccountBalance = {
  payment_method_id: string;
  nombre: string;
  tipo: PaymentMethodType;
  banco: string | null;
  color: string | null;
  limite: number | null;
  saldo_inicial: number;
  /** Plata disponible hoy. Null en tarjetas de crédito (tienen deuda, no saldo). */
  saldo: number | null;
  mes_ingresos: number;
  /** En tarjetas: lo que vence este mes. */
  mes_egresos: number;
  mes_transfer_in: number;
  mes_transfer_out: number;
  /** Solo tarjetas: todo lo cargado (incluye cuotas futuras) menos lo pagado. */
  deuda_total: number | null;
  /** Solo tarjetas: lo que hay que pagar en el próximo vencimiento. */
  a_pagar_proximo: number | null;
  proximo_vencimiento: string | null;
};

export type Transfer = {
  id: string;
  from_payment_method_id: string;
  to_payment_method_id: string;
  monto: number;
  fecha: string;
  descripcion: string | null;
  created_at: string;
};

type CreateTransferInput = {
  from_payment_method_id: string;
  to_payment_method_id: string;
  monto: number;
  fecha: string;
  descripcion?: string | null;
};

const toNumber = (v: unknown): number => Number(v ?? 0);
const toNullableNumber = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const AccountsService = {
  /** Saldos de todas las cuentas del usuario logueado, en pesos. */
  async getBalances(): Promise<AccountBalance[]> {
    const { data, error } = await supabase.rpc('get_account_balances');
    if (error) throw error;

    // numeric de Postgres llega como string por PostgREST — normalizamos.
    return (data ?? []).map((r) => ({
      payment_method_id: r.payment_method_id,
      nombre: r.nombre,
      tipo: r.tipo as PaymentMethodType,
      banco: r.banco,
      color: r.color,
      limite: toNullableNumber(r.limite),
      saldo_inicial: toNumber(r.saldo_inicial),
      saldo: toNullableNumber(r.saldo),
      mes_ingresos: toNumber(r.mes_ingresos),
      mes_egresos: toNumber(r.mes_egresos),
      mes_transfer_in: toNumber(r.mes_transfer_in),
      mes_transfer_out: toNumber(r.mes_transfer_out),
      deuda_total: toNullableNumber(r.deuda_total),
      a_pagar_proximo: toNullableNumber(r.a_pagar_proximo),
      proximo_vencimiento: r.proximo_vencimiento,
    }));
  },

  /**
   * Mover plata entre cuentas propias: extraer del cajero, pasar a Mercado
   * Pago, o pagar el resumen de la tarjeta (destino = la tarjeta). No es
   * ingreso ni egreso, así que no aparece en gráficos ni presupuestos.
   */
  async createTransfer(input: CreateTransferInput, userId: string): Promise<Transfer> {
    if (input.from_payment_method_id === input.to_payment_method_id) {
      throw new Error('El origen y el destino tienen que ser distintos');
    }
    if (!(input.monto > 0)) throw new Error('El monto tiene que ser mayor a cero');

    const { data, error } = await supabase
      .from('transfers')
      .insert({ ...input, user_id: userId, moneda: 'ARS' })
      .select('id, from_payment_method_id, to_payment_method_id, monto, fecha, descripcion, created_at')
      .single();

    if (error) throw error;
    return { ...data, monto: Number(data.monto) };
  },

  async getTransfers(userId: string, limit = 30): Promise<Transfer[]> {
    const { data, error } = await supabase
      .from('transfers')
      .select('id, from_payment_method_id, to_payment_method_id, monto, fecha, descripcion, created_at')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('fecha', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? []).map((t) => ({ ...t, monto: Number(t.monto) }));
  },

  async deleteTransfer(id: string): Promise<void> {
    const { error } = await supabase
      .from('transfers')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw error;
  },
};

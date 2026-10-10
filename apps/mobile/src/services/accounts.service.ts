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

/** Una fila del historial de una cuenta — ver `get_account_ledger` (migración 20261009000001). */
export type LedgerRow = {
  id: string;
  /** movimiento = ingreso/egreso; transferencia = "Ya pagué" la tarjeta, etc.; ajuste = "Ajustar saldo". */
  kind: 'movimiento' | 'transferencia' | 'ajuste';
  fecha: string;
  created_at: string;
  /** Con signo: + entra a la cuenta, − sale. */
  monto: number;
  tipo: 'ingreso' | 'egreso' | null;
  descripcion: string | null;
  categoria: string | null;
  categoria_icono: string | null;
  categoria_color: string | null;
  cuota_numero: number | null;
  cantidad_cuotas: number | null;
  /** Transferencias: la otra cuenta. */
  contraparte: string | null;
  /** Saldo de la cuenta después de esta fila (calculado acá). */
  saldo: number;
};

export type Ledger = {
  /** Saldo al arrancar el período. */
  opening: number;
  /** Saldo al terminar el período. */
  closing: number;
  entro: number;
  salio: number;
  /** En orden cronológico. */
  rows: LedgerRow[];
};

type RawLedgerRow = Omit<LedgerRow, 'saldo' | 'monto'> & { monto: number | string };

const toNumber = (v: unknown): number => Number(v ?? 0);
const toNullableNumber = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const AccountsService = {
  /**
   * Historial de una cuenta (efectivo / banco / ahorro) entre dos fechas
   * YYYY-MM-DD, con el saldo después de cada fila. Los ajustes de saldo y
   * los pagos de tarjeta mueven el saldo, pero no son ingreso ni egreso:
   * por eso entro/salio solo suman movimientos.
   */
  async getLedger(paymentMethodId: string, from: string, to: string): Promise<Ledger> {
    const { data, error } = await supabase.rpc('get_account_ledger', {
      p_payment_method_id: paymentMethodId,
      p_from: from,
      p_to: to,
    });
    if (error) throw error;

    const raw = (data ?? {}) as { opening?: number | string; rows?: RawLedgerRow[] };
    const opening = toNumber(raw.opening);
    let saldo = opening;
    let entro = 0;
    let salio = 0;
    const rows = (raw.rows ?? []).map((r): LedgerRow => {
      const monto = toNumber(r.monto);
      saldo += monto;
      if (r.kind === 'movimiento') {
        if (monto >= 0) entro += monto;
        else salio += -monto;
      }
      return { ...r, monto, saldo };
    });
    return { opening, closing: saldo, entro, salio, rows };
  },

  /**
   * "Ajustar saldo": registra la diferencia entre lo que calcula Fiaka y el
   * saldo real como una fila de ajuste con fecha de hoy (queda en el
   * historial). Devuelve la diferencia aplicada.
   */
  async adjustBalance(paymentMethodId: string, saldoReal: number): Promise<number> {
    const { data, error } = await supabase.rpc('adjust_account_balance', {
      p_payment_method_id: paymentMethodId,
      p_saldo_real: saldoReal,
    });
    if (error) throw error;
    return toNumber(data);
  },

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

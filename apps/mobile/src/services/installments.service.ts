import { buildInstallmentPlan, financedTotal } from '@fiaka/shared';

import { supabase } from './supabase';

export type CreateInstallmentPlanInput = {
  payment_method_id: string;
  categoria_id: string;
  descripcion: string | null;
  moneda: string;
  monto_total: number;
  monto_final: number | null;
  cantidad_cuotas: number;
  sin_interes: boolean;
  tasa_cft: number | null;
  fecha_compra: string;
  /** Día de cierre de la tarjeta; define a qué ciclo pertenece la compra. */
  dia_cierre: number | null;
  /** Día de vencimiento; es el mes que realmente se le asigna a cada cuota. */
  dia_vencimiento: number | null;
};

export type InstallmentPlanRow = {
  id: string;
  descripcion: string | null;
  monto_total: number;
  monto_final: number | null;
  cantidad_cuotas: number;
  sin_interes: boolean;
  tasa_cft: number | null;
  fecha_compra: string;
  primera_cuota_fecha: string;
  moneda: string;
  payment_method_id: string;
};

export const InstallmentsService = {
  /**
   * Crea el plan y materializa UNA TRANSACCIÓN POR CUOTA.
   *
   * Se generan como transacciones normales (con installment_plan_id y
   * cuota_numero) a propósito: así los resúmenes mensuales, gráficos y
   * presupuestos —que ya agregan sobre `transactions`— las toman sin cambios.
   */
  async create(input: CreateInstallmentPlanInput, userId: string) {
    const cuotas = buildInstallmentPlan({
      montoTotal: input.monto_total,
      cantidad: input.cantidad_cuotas,
      sinInteres: input.sin_interes,
      montoFinal: input.monto_final,
      tasaAnual: input.tasa_cft,
      fechaCompra: input.fecha_compra,
      diaCierre: input.dia_cierre,
      diaVencimiento: input.dia_vencimiento,
    });

    // Se persiste el total financiado ya calculado desde la tasa, para no tener
    // que recalcularlo en cada pantalla que muestre la deuda.
    const totalFinanciado = financedTotal(
      input.monto_total,
      input.sin_interes,
      input.monto_final,
      input.tasa_cft,
      input.cantidad_cuotas,
    );

    const { data: plan, error: planError } = await supabase
      .from('installment_plans')
      .insert({
        user_id: userId,
        payment_method_id: input.payment_method_id,
        categoria_id: input.categoria_id,
        descripcion: input.descripcion,
        moneda: input.moneda,
        monto_total: input.monto_total,
        monto_final: input.sin_interes ? null : totalFinanciado,
        cantidad_cuotas: input.cantidad_cuotas,
        sin_interes: input.sin_interes,
        tasa_cft: input.tasa_cft,
        fecha_compra: input.fecha_compra,
        primera_cuota_fecha: cuotas[0]!.fecha,
      })
      .select()
      .single();

    if (planError) throw planError;

    const filas = cuotas.map((c) => ({
      user_id: userId,
      tipo: 'egreso',
      monto: c.monto,
      moneda: input.moneda,
      categoria_id: input.categoria_id,
      payment_method_id: input.payment_method_id,
      fecha: c.fecha,
      descripcion: input.descripcion,
      es_recurrente: false,
      es_compartida: false,
      estado_sync: 'synced',
      installment_plan_id: plan.id,
      cuota_numero: c.numero,
    }));

    const { error: txError } = await supabase.from('transactions').insert(filas);
    if (txError) {
      // Sin las cuotas el plan queda huérfano y mostraría deuda que no existe.
      await supabase.from('installment_plans').delete().eq('id', plan.id);
      throw txError;
    }

    return plan as InstallmentPlanRow;
  },

  async getForCard(paymentMethodId: string): Promise<InstallmentPlanRow[]> {
    const { data, error } = await supabase
      .from('installment_plans')
      .select('*')
      .eq('payment_method_id', paymentMethodId)
      .order('fecha_compra', { ascending: false });

    if (error) throw error;
    return (data as InstallmentPlanRow[]) ?? [];
  },

  /** Cuotas de un plan, para ver cuáles ya pasaron y cuáles faltan. */
  async getInstallments(planId: string) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, monto, fecha, cuota_numero')
      .eq('installment_plan_id', planId)
      .is('deleted_at', null)
      .order('cuota_numero', { ascending: true });

    if (error) throw error;
    return data ?? [];
  },

  /**
   * Total a pagar en un mes por una tarjeta (suma de las cuotas que caen ahí).
   * Es lo que se muestra como "resumen del mes" de la tarjeta.
   */
  async getMonthTotalForCard(paymentMethodId: string, year: number, month: number) {
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const { data, error } = await supabase
      .from('transactions')
      .select('monto')
      .eq('payment_method_id', paymentMethodId)
      .is('deleted_at', null)
      .gte('fecha', from)
      .lte('fecha', to);

    if (error) throw error;
    return (data ?? []).reduce((acc, t) => acc + Number(t.monto), 0);
  },

  /**
   * Cuánto hay que pagar en el PRÓXIMO resumen: la suma de todo lo que ya
   * tiene `fecha` (de vencimiento) igual o posterior a hoy, agrupado en el
   * primer mes con movimientos. Es el número accionable para el usuario —
   * "cuánta plata necesito tener" — no un total genérico del mes calendario.
   */
  async getNextStatementTotal(paymentMethodId: string, fromDate: string) {
    const { data, error } = await supabase
      .from('transactions')
      .select('monto, fecha')
      .eq('payment_method_id', paymentMethodId)
      .is('deleted_at', null)
      .gte('fecha', fromDate)
      .order('fecha', { ascending: true });

    if (error) throw error;
    const rows = data ?? [];
    if (rows.length === 0) return { total: 0, fecha: null as string | null };

    const primerMes = rows[0]!.fecha.slice(0, 7);
    const total = rows
      .filter((r) => r.fecha.slice(0, 7) === primerMes)
      .reduce((acc, r) => acc + Number(r.monto), 0);

    return { total, fecha: rows[0]!.fecha };
  },

  /** Deuda comprometida: cuotas futuras todavía no vencidas. */
  async getPendingDebt(paymentMethodId: string, fromDate: string) {
    const { data, error } = await supabase
      .from('transactions')
      .select('monto')
      .eq('payment_method_id', paymentMethodId)
      .not('installment_plan_id', 'is', null)
      .is('deleted_at', null)
      .gt('fecha', fromDate);

    if (error) throw error;
    return (data ?? []).reduce((acc, t) => acc + Number(t.monto), 0);
  },

  async delete(planId: string): Promise<void> {
    // Las transacciones de las cuotas caen solas por el ON DELETE CASCADE.
    const { error } = await supabase.from('installment_plans').delete().eq('id', planId);
    if (error) throw error;
  },
};

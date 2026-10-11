import { installmentDates, type CreateRecurringTemplateInput, type UpdateRecurringTemplateInput } from '@fiaka/shared';

import { supabase } from './supabase';

export type RecurringTemplateRow = {
  id: string;
  household_id: string | null;
  user_id: string | null;
  tipo: 'ingreso' | 'egreso';
  monto: number;
  moneda: string;
  categoria_id: string;
  payment_method_id: string | null;
  descripcion: string | null;
  frecuencia: 'mensual' | 'anual';
  dia_del_mes: number;
  mes_del_anio: number | null;
  monto_variable: boolean;
  activa: boolean;
  categories: { nombre: string; icono: string; color: string } | null;
};

export type OccurrenceRow = {
  id: string;
  template_id: string;
  periodo: string;
  estado: 'pendiente' | 'confirmada' | 'omitida';
  monto_confirmado: number | null;
  transaction_id: string | null;
  template: RecurringTemplateRow;
  /**
   * Monto con el que se precarga una pendiente: para plantillas de monto
   * variable, lo último que el usuario confirmó (la luz del mes pasado es mejor
   * estimación que el número que cargó el día que creó la plantilla); si no hay
   * ninguna confirmada todavía, el de la plantilla. Solo lo setea
   * `getPendingOccurrences`.
   */
  suggested_monto?: number;
};

const TEMPLATE_SELECT =
  'id, household_id, user_id, tipo, monto, moneda, categoria_id, payment_method_id, descripcion, frecuencia, dia_del_mes, mes_del_anio, monto_variable, activa, categories(nombre, icono, color)';

const OCCURRENCE_WITH_TEMPLATE_SELECT =
  `id, template_id, periodo, estado, monto_confirmado, transaction_id, template:recurring_templates(${TEMPLATE_SELECT})`;

function periodDate(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

// El período "actual" de una plantilla: para mensual, el mes en curso. Para
// anual, el año en curso si ya llegamos a su mes, si no el año pasado (recién
// cumplido) — igual que mensual nunca genera el mes que viene antes de tiempo.
function currentPeriodFor(template: Pick<RecurringTemplateRow, 'frecuencia' | 'mes_del_anio'>, today: Date): string {
  if (template.frecuencia === 'anual') {
    const mes = template.mes_del_anio ?? 1;
    const year = today.getMonth() + 1 >= mes ? today.getFullYear() : today.getFullYear() - 1;
    return periodDate(year, mes);
  }
  return periodDate(today.getFullYear(), today.getMonth() + 1);
}

function nextPeriod(period: string, frecuencia: 'mensual' | 'anual'): string {
  const parts = period.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (frecuencia === 'anual') return periodDate(y + 1, m);
  return m === 12 ? periodDate(y + 1, 1) : periodDate(y, m + 1);
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Fecha de vencimiento si la plantilla se paga con una tarjeta de crédito propia; si no, undefined (hoy). */
async function cardDueDateFor(occurrenceId: string): Promise<string | undefined> {
  const { data: occ } = await supabase
    .from('recurring_occurrences')
    .select('template:recurring_templates(payment_method_id)')
    .eq('id', occurrenceId)
    .maybeSingle();
  const pmId = (occ?.template as { payment_method_id: string | null } | null)?.payment_method_id;
  if (!pmId) return undefined;
  const [{ data: pm }, { data: auth }] = await Promise.all([
    supabase.from('payment_methods').select('tipo, user_id, dia_cierre, dia_vencimiento').eq('id', pmId).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (!pm || pm.tipo !== 'credito' || pm.user_id !== auth.user?.id) return undefined;
  return installmentDates(todayISO(), pm.dia_cierre, pm.dia_vencimiento, 1)[0];
}

export const RecurringService = {
  async getTemplates(userId: string | null, householdId: string | null): Promise<RecurringTemplateRow[]> {
    let query = supabase.from('recurring_templates').select(TEMPLATE_SELECT).eq('activa', true);
    query = householdId ? query.eq('household_id', householdId) : query.eq('user_id', userId!).is('household_id', null);

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as RecurringTemplateRow[];
  },

  async createTemplate(input: CreateRecurringTemplateInput): Promise<void> {
    const { error } = await supabase.from('recurring_templates').insert({
      household_id: input.household_id ?? null,
      user_id: input.household_id ? null : input.user_id,
      tipo: input.tipo,
      monto: input.monto,
      moneda: input.moneda,
      categoria_id: input.categoria_id,
      payment_method_id: input.payment_method_id ?? null,
      descripcion: input.descripcion ?? null,
      frecuencia: input.frecuencia,
      dia_del_mes: input.dia_del_mes,
      mes_del_anio: input.frecuencia === 'anual' ? input.mes_del_anio : null,
      monto_variable: input.monto_variable,
    });
    if (error) throw error;
  },

  async updateTemplate(id: string, input: UpdateRecurringTemplateInput): Promise<void> {
    const { error } = await supabase.from('recurring_templates').update(input).eq('id', id);
    if (error) throw error;
  },

  async archiveTemplate(id: string): Promise<void> {
    const { error } = await supabase.from('recurring_templates').update({ activa: false }).eq('id', id);
    if (error) throw error;
  },

  // Genera las ocurrencias pendientes que falten, desde la última generada
  // (o desde el período actual si la plantilla es nueva) hasta hoy. Se llama
  // al entrar a Home/Recurrentes — no depende de ningún cron.
  async ensureOccurrencesForCurrentPeriod(userId: string | null, householdId: string | null): Promise<void> {
    const templates = await RecurringService.getTemplates(userId, householdId);
    if (templates.length === 0) return;

    const templateIds = templates.map((t) => t.id);
    const { data: existing, error: existingError } = await supabase
      .from('recurring_occurrences')
      .select('template_id, periodo')
      .in('template_id', templateIds);
    if (existingError) throw existingError;

    const lastPeriodByTemplate = new Map<string, string>();
    for (const occ of existing ?? []) {
      const prev = lastPeriodByTemplate.get(occ.template_id);
      if (!prev || occ.periodo > prev) lastPeriodByTemplate.set(occ.template_id, occ.periodo);
    }

    const today = new Date();
    const rows: { template_id: string; periodo: string }[] = [];

    for (const tpl of templates) {
      const current = currentPeriodFor(tpl, today);
      const last = lastPeriodByTemplate.get(tpl.id);

      if (!last) {
        rows.push({ template_id: tpl.id, periodo: current });
        continue;
      }
      let cursor = last;
      while (cursor < current) {
        cursor = nextPeriod(cursor, tpl.frecuencia);
        rows.push({ template_id: tpl.id, periodo: cursor });
      }
    }

    if (rows.length === 0) return;
    const { error } = await supabase
      .from('recurring_occurrences')
      .upsert(rows, { onConflict: 'template_id,periodo', ignoreDuplicates: true });
    if (error) throw error;
  },

  async getPendingOccurrences(userId: string | null, householdId: string | null): Promise<OccurrenceRow[]> {
    const templates = await RecurringService.getTemplates(userId, householdId);
    if (templates.length === 0) return [];

    const { data, error } = await supabase
      .from('recurring_occurrences')
      .select(OCCURRENCE_WITH_TEMPLATE_SELECT)
      .in('template_id', templates.map((t) => t.id))
      .eq('estado', 'pendiente')
      .order('periodo', { ascending: true });

    if (error) throw error;
    const pending = (data ?? []) as unknown as OccurrenceRow[];

    // Último monto confirmado por plantilla, solo para las de monto variable.
    // Una sola consulta ordenada de más reciente a más vieja: la primera fila
    // que aparece de cada plantilla es la última confirmación.
    const variableIds = [...new Set(pending.filter((o) => o.template.monto_variable).map((o) => o.template_id))];
    const lastConfirmed = new Map<string, number>();
    if (variableIds.length > 0) {
      const { data: confirmed, error: confirmedError } = await supabase
        .from('recurring_occurrences')
        .select('template_id, monto_confirmado')
        .in('template_id', variableIds)
        .eq('estado', 'confirmada')
        .not('monto_confirmado', 'is', null)
        .order('periodo', { ascending: false });
      if (confirmedError) throw confirmedError;
      for (const row of confirmed ?? []) {
        if (!lastConfirmed.has(row.template_id)) lastConfirmed.set(row.template_id, Number(row.monto_confirmado));
      }
    }

    return pending.map((o) => ({
      ...o,
      suggested_monto: o.template.monto_variable ? lastConfirmed.get(o.template_id) ?? o.template.monto : o.template.monto,
    }));
  },

  async getHistory(userId: string | null, householdId: string | null, limit = 30): Promise<OccurrenceRow[]> {
    const templates = await RecurringService.getTemplates(userId, householdId);
    if (templates.length === 0) return [];

    const { data, error } = await supabase
      .from('recurring_occurrences')
      .select(OCCURRENCE_WITH_TEMPLATE_SELECT)
      .in('template_id', templates.map((t) => t.id))
      .in('estado', ['confirmada', 'omitida'])
      .order('periodo', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as unknown as OccurrenceRow[];
  },

  // Devuelve el id de la transacción creada — confirmar/deshacer viven en
  // funciones de Postgres (no dos statements sueltos acá) para que sea
  // atómico: si falla el insert de la transacción, la ocurrencia no queda
  // marcada como confirmada sin nada detrás.
  async confirmOccurrence(occurrenceId: string, monto: number, fecha?: string): Promise<string> {
    // Pagada con TU tarjeta de crédito: se cuenta en el mes en que vence el
    // resumen, igual que una compra con tarjeta (las compras con tarjeta se
    // guardan con fecha de vencimiento). Si la tarjeta es de otro miembro,
    // la base usa tu Efectivo y no se corre la fecha.
    if (!fecha) fecha = await cardDueDateFor(occurrenceId);
    const { data, error } = await supabase.rpc('confirm_recurring_occurrence', {
      p_occurrence_id: occurrenceId,
      p_monto: monto,
      ...(fecha ? { p_fecha: fecha } : {}),
    });
    if (error) throw error;
    return data as string;
  },

  async undoOccurrence(occurrenceId: string): Promise<void> {
    const { error } = await supabase.rpc('undo_recurring_occurrence', { p_occurrence_id: occurrenceId });
    if (error) throw error;
  },

  async skipOccurrence(occurrenceId: string): Promise<void> {
    const { error } = await supabase
      .from('recurring_occurrences')
      .update({ estado: 'omitida' })
      .eq('id', occurrenceId);
    if (error) throw error;
  },
};

import type { Currency } from '../types';
import { formatCurrency } from './currency';
import { addDays, formatDate, parseYMD } from './dates';

// Informe semanal (2026-12-06). Semana cerrada de lunes a domingo; personal y
// hogar se calculan por separado con esta misma función. Reglas acordadas:
// cada moneda va aparte (nunca se suman dólares a pesos), las cuotas cuentan en
// su fecha, y transferencias / recurrentes pendientes / papelera ya no llegan
// acá porque no son transacciones vivas.

export type WeeklyTx = {
  id: string;
  tipo: 'ingreso' | 'egreso';
  /** PostgREST devuelve `numeric` como string: se castea siempre antes de sumar. */
  monto: number | string;
  moneda: string;
  fecha: string;
  descripcion: string | null;
  categoria_id: string;
  category: { nombre: string; icono: string; color: string } | null;
  payment_method: { id: string; nombre: string; color: string | null } | null;
  installment_plan_id: string | null;
  cuota_numero: number | null;
  cantidad_cuotas: number | null;
};

export type WeeklyBudgetInput = {
  id: string;
  category_id: string;
  monto_limite: number | string;
  category: { nombre: string; icono: string; color: string } | null;
};

export type WeeklyRecurringInput = {
  id: string;
  tipo: 'ingreso' | 'egreso';
  monto: number | string;
  moneda: string;
  descripcion: string | null;
  frecuencia: 'mensual' | 'anual';
  dia_del_mes: number;
  mes_del_anio: number | null;
  category: { nombre: string; icono: string; color: string } | null;
};

export type Totals = { ingresos: number; egresos: number; balance: number; count: number };
export type Slice = { key: string; nombre: string; icono: string; color: string; total: number; pct: number };

export type CurrencyReport = {
  currency: string;
  totals: Totals;
  prevTotals: Totals;
  /** Egresos por categoría, de mayor a menor. */
  categories: Slice[];
  /** Egresos por categoría de la semana anterior (para comparar). */
  prevCategories: Slice[];
  topExpenses: { id: string; descripcion: string; categoria: string; icono: string; color: string; fecha: string; monto: number; cuota: string | null }[];
  /** Lunes a domingo, siempre 7 entradas. */
  byDay: { fecha: string; ingresos: number; egresos: number }[];
  /** Egresos por medio de pago, de mayor a menor. */
  byPaymentMethod: Slice[];
};

export type WeeklyReport = {
  weekStart: string;
  weekEnd: string;
  hasActivity: boolean;
  /** Monedas con movimientos esta semana; la preferida del usuario primero. */
  currencies: CurrencyReport[];
  budgets: { id: string; nombre: string; icono: string; color: string; limite: number; gastado: number; pct: number }[];
  /** Mes de los presupuestos: el del domingo que cierra la semana (R5). */
  budgetMonth: string;
  upcoming: { key: string; fecha: string; descripcion: string; tipo: 'ingreso' | 'egreso'; monto: number; moneda: string; detalle: string }[];
};

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Lunes de la semana de `ymd` (YYYY-MM-DD). */
export function weekStartOf(ymd: string): string {
  const day = parseYMD(ymd).getDay(); // 0 = domingo
  return addDays(ymd, day === 0 ? -6 : 1 - day);
}

/** Lunes de la última semana ya cerrada (la que termina el domingo anterior a hoy). */
export function lastClosedWeekStart(todayYmd: string): string {
  return addDays(weekStartOf(todayYmd), -7);
}

/** "1 al 7 de diciembre" · "29 de diciembre al 4 de enero". */
export function formatWeekLabel(weekStart: string): string {
  const a = parseYMD(weekStart);
  const b = parseYMD(addDays(weekStart, 6));
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} al ${b.getDate()} de ${MONTHS[b.getMonth()]}`;
  return `${a.getDate()} de ${MONTHS[a.getMonth()]} al ${b.getDate()} de ${MONTHS[b.getMonth()]}`;
}

export function weekdayName(ymd: string): string {
  return WEEKDAYS[parseYMD(ymd).getDay()]!;
}

/** Próximo lunes a las 8:00 (hora del celular) estrictamente después de `now`. */
export function nextWeeklyReportAt(now: Date): Date {
  const d = new Date(now);
  d.setHours(8, 0, 0, 0);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7));
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 7);
  return d;
}

function monthBounds(ymd: string): { start: string; end: string } {
  const d = parseYMD(ymd);
  return { start: formatDate(new Date(d.getFullYear(), d.getMonth(), 1)), end: formatDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

/** Rango de fechas que hay que traer para armar el informe de `weekStart`. */
export function weeklyReportRange(weekStart: string): { from: string; to: string } {
  const month = monthBounds(addDays(weekStart, 6));
  const prevStart = addDays(weekStart, -7);
  const nextEnd = addDays(weekStart, 13);
  return { from: prevStart < month.start ? prevStart : month.start, to: nextEnd > month.end ? nextEnd : month.end };
}

const inRange = (fecha: string, from: string, to: string) => fecha >= from && fecha <= to;

function totalsOf(rows: WeeklyTx[]): Totals {
  let ingresos = 0;
  let egresos = 0;
  for (const t of rows) {
    if (t.tipo === 'ingreso') ingresos += Number(t.monto);
    else egresos += Number(t.monto);
  }
  return { ingresos, egresos, balance: ingresos - egresos, count: rows.length };
}

function slices(rows: WeeklyTx[], keyOf: (t: WeeklyTx) => { key: string; nombre: string; icono: string; color: string }): Slice[] {
  const map = new Map<string, Slice>();
  let total = 0;
  for (const t of rows) {
    const k = keyOf(t);
    const monto = Number(t.monto);
    total += monto;
    const cur = map.get(k.key);
    if (cur) cur.total += monto;
    else map.set(k.key, { ...k, total: monto, pct: 0 });
  }
  const out = [...map.values()].sort((a, b) => b.total - a.total);
  for (const s of out) s.pct = total > 0 ? s.total / total : 0;
  return out;
}

const byCategory = (t: WeeklyTx) => ({
  key: t.categoria_id,
  nombre: t.category?.nombre ?? 'Sin categoría',
  icono: t.category?.icono ?? 'help-circle-outline',
  color: t.category?.color ?? '#94A3B8',
});

const byMethod = (t: WeeklyTx) => ({
  key: t.payment_method?.id ?? 'sin-medio',
  nombre: t.payment_method?.nombre ?? 'Sin medio de pago',
  icono: '',
  color: t.payment_method?.color ?? '#8C8570',
});

const cuotaLabel = (t: { cuota_numero: number | null; cantidad_cuotas: number | null }) =>
  t.cuota_numero && t.cantidad_cuotas ? `${t.cuota_numero}/${t.cantidad_cuotas}` : null;

/** Día del mes en que vence una recurrente en el mes de `ymd` (recorta al largo del mes). */
function recurringDueOn(r: WeeklyRecurringInput, ymd: string): boolean {
  const d = parseYMD(ymd);
  if (r.frecuencia === 'anual' && d.getMonth() + 1 !== (r.mes_del_anio ?? 1)) return false;
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === Math.min(r.dia_del_mes, lastDay);
}

/**
 * Arma el informe de la semana que empieza en `weekStart` (un lunes).
 * `txs` tiene que cubrir `weeklyReportRange(weekStart)`; lo que sobre se ignora.
 */
export function buildWeeklyReport(input: {
  weekStart: string;
  txs: WeeklyTx[];
  budgets: WeeklyBudgetInput[];
  recurring: WeeklyRecurringInput[];
  preferredCurrency?: string;
}): WeeklyReport {
  const { weekStart } = input;
  const weekEnd = addDays(weekStart, 6);
  const prevStart = addDays(weekStart, -7);
  const prevEnd = addDays(weekStart, -1);
  const nextStart = addDays(weekStart, 7);
  const nextEnd = addDays(weekStart, 13);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const week = input.txs.filter((t) => inRange(t.fecha, weekStart, weekEnd));
  const prev = input.txs.filter((t) => inRange(t.fecha, prevStart, prevEnd));

  const codes = [...new Set(week.map((t) => t.moneda))].sort((a, b) =>
    a === input.preferredCurrency ? -1 : b === input.preferredCurrency ? 1 : a.localeCompare(b));

  const currencies = codes.map((currency): CurrencyReport => {
    const w = week.filter((t) => t.moneda === currency);
    const p = prev.filter((t) => t.moneda === currency);
    const wExp = w.filter((t) => t.tipo === 'egreso');
    return {
      currency,
      totals: totalsOf(w),
      prevTotals: totalsOf(p),
      categories: slices(wExp, byCategory),
      prevCategories: slices(p.filter((t) => t.tipo === 'egreso'), byCategory),
      topExpenses: [...wExp]
        .sort((a, b) => Number(b.monto) - Number(a.monto))
        .slice(0, 5)
        .map((t) => ({
          id: t.id,
          descripcion: t.descripcion || t.category?.nombre || 'Sin descripción',
          categoria: t.category?.nombre ?? 'Sin categoría',
          icono: t.category?.icono ?? 'help-circle-outline',
          color: t.category?.color ?? '#94A3B8',
          fecha: t.fecha,
          monto: Number(t.monto),
          cuota: cuotaLabel(t),
        })),
      byDay: days.map((fecha) => {
        const t = totalsOf(w.filter((x) => x.fecha === fecha));
        return { fecha, ingresos: t.ingresos, egresos: t.egresos };
      }),
      byPaymentMethod: slices(wExp, byMethod),
    };
  });

  // Presupuestos: misma cuenta que get_budget_spent (egresos de la categoría en
  // el mes), pero para el mes del domingo de cierre y no el de hoy.
  // shortcut: suma todas las monedas igual que get_budget_spent, para no mostrar
  // otro número que la pantalla de Presupuestos; corregir los dos juntos.
  const month = monthBounds(weekEnd);
  const monthExp = input.txs.filter((t) => t.tipo === 'egreso' && inRange(t.fecha, month.start, month.end));
  const budgets = input.budgets
    .map((b) => {
      const gastado = monthExp.filter((t) => t.categoria_id === b.category_id).reduce((s, t) => s + Number(t.monto), 0);
      const limite = Number(b.monto_limite);
      return {
        id: b.id,
        nombre: b.category?.nombre ?? 'Sin categoría',
        icono: b.category?.icono ?? 'help-circle-outline',
        color: b.category?.color ?? '#94A3B8',
        limite,
        gastado,
        pct: limite > 0 ? gastado / limite : 0,
      };
    })
    .sort((a, b) => b.pct - a.pct);

  const cuotas = input.txs
    .filter((t) => t.installment_plan_id && t.tipo === 'egreso' && inRange(t.fecha, nextStart, nextEnd))
    .map((t) => ({
      key: `cuota-${t.id}`,
      fecha: t.fecha,
      descripcion: t.descripcion || t.category?.nombre || 'Cuota',
      tipo: t.tipo,
      monto: Number(t.monto),
      moneda: t.moneda,
      detalle: `Cuota ${cuotaLabel(t) ?? ''}`.trim(),
    }));
  const recurrentes = input.recurring.flatMap((r) => {
    const fecha = Array.from({ length: 7 }, (_, i) => addDays(nextStart, i)).find((d) => recurringDueOn(r, d));
    return fecha
      ? [{
          key: `rec-${r.id}-${fecha}`,
          fecha,
          descripcion: r.descripcion || r.category?.nombre || 'Recurrente',
          tipo: r.tipo,
          monto: Number(r.monto),
          moneda: r.moneda,
          detalle: r.frecuencia === 'anual' ? 'Recurrente anual' : 'Recurrente mensual',
        }]
      : [];
  });

  return {
    weekStart,
    weekEnd,
    hasActivity: week.length > 0,
    currencies,
    budgets,
    budgetMonth: MONTHS[parseYMD(weekEnd).getMonth()]!,
    upcoming: [...cuotas, ...recurrentes].sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}

export type Insight = { key: string; text: string };

/**
 * Frases del informe, con reglas fijas. Es el único punto a cambiar si más
 * adelante las redacta Haiku: recibe el mismo informe y devuelve frases.
 */
export function weeklyInsights(r: CurrencyReport): Insight[] {
  const money = (n: number) => formatCurrency(n, r.currency as Currency);
  const out: Insight[] = [];
  const { egresos, ingresos, balance } = r.totals;
  const prevEgresos = r.prevTotals.egresos;

  // R7: contra una semana en cero no hay porcentaje que tenga sentido.
  if (prevEgresos > 0 && egresos > 0) {
    const diff = (egresos - prevEgresos) / prevEgresos;
    const pct = Math.round(Math.abs(diff) * 100);
    if (pct === 0) out.push({ key: 'vs-prev', text: 'Gastaste lo mismo que la semana anterior.' });
    else out.push({ key: 'vs-prev', text: `Gastaste ${pct}% ${diff < 0 ? 'menos' : 'más'} que la semana anterior.` });
  }

  const top = r.categories[0];
  if (top && r.categories.length > 1) {
    out.push({ key: 'top-cat', text: `${top.nombre} fue tu mayor gasto: ${Math.round(top.pct * 100)}% del total.` });
  }

  const peak = r.byDay.reduce((best, d) => (d.egresos > best.egresos ? d : best), r.byDay[0]!);
  if (peak.egresos > 0 && r.byDay.filter((d) => d.egresos > 0).length > 1) {
    out.push({ key: 'peak-day', text: `El ${weekdayName(peak.fecha)} fue el día que más gastaste (${money(peak.egresos)}).` });
  }

  // La categoría que más creció contra la semana anterior, si el salto es notable.
  const prevByKey = new Map(r.prevCategories.map((c) => [c.key, c.total]));
  const grew = r.categories
    .map((c) => ({ c, delta: c.total - (prevByKey.get(c.key) ?? 0), before: prevByKey.get(c.key) ?? 0 }))
    .filter((x) => x.before > 0 && x.delta / x.before >= 0.3)
    .sort((a, b) => b.delta - a.delta)[0];
  if (grew) out.push({ key: 'grew', text: `${grew.c.nombre} subió ${money(grew.delta)} respecto de la semana anterior.` });

  if (ingresos > 0) {
    out.push(balance >= 0
      ? { key: 'balance', text: `Cerraste la semana con ${money(balance)} a favor.` }
      : { key: 'balance', text: `Gastaste ${money(-balance)} más de lo que ingresó.` });
  }

  return out;
}

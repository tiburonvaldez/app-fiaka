import { Platform } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import {
  addDays,
  buildWeeklyReport,
  formatDate,
  formatWeekLabel,
  lastClosedWeekStart,
  nextWeeklyReportAt,
  today,
  weekStartOf,
  weeklyReportRange,
  type User,
  type WeeklyReport,
  type WeeklyTx,
} from '@fiaka/shared';

import { RecurringService } from './recurring.service';
import { supabase } from './supabase';

// Informe semanal (2026-12-06): se calcula en vivo desde las transacciones
// (R6: si corregís un movimiento viejo, su semana se actualiza). El aviso del
// lunes se programa local, igual que el resto de los avisos de Fiaka: no hay
// servidor de push todavía.

export type ReportScope = { kind: 'personal'; userId: string } | { kind: 'hogar'; householdId: string };

const NOTIFICATION_ID = 'weekly-report';
const LEGACY_NOTIFICATION_ID = 'weekly-summary'; // el aviso fijo de las 9, sin datos
const SEEN_KEY = 'fiaka_weekly_report_seen';
const HISTORY_WEEKS = 52;

const TX_SELECT =
  'id, tipo, monto, moneda, fecha, descripcion, categoria_id, installment_plan_id, cuota_numero, categories(nombre, icono, color), payment_methods(id, nombre, color), installment_plans(cantidad_cuotas)';

type TxRow = {
  id: string; tipo: string; monto: number; moneda: string; fecha: string; descripcion: string | null; categoria_id: string;
  installment_plan_id: string | null; cuota_numero: number | null;
  categories: { nombre: string; icono: string; color: string } | null;
  payment_methods: { id: string; nombre: string; color: string | null } | null;
  installment_plans: { cantidad_cuotas: number } | null;
};

/** Movimientos del usuario o, si hay hogar, también los del hogar (cada fila una sola vez). */
function activityQuery(userId: string, householdId: string | null) {
  const q = supabase.from('transactions').select('tipo, monto, moneda, fecha, user_id', { count: 'exact' }).is('deleted_at', null);
  return householdId ? q.or(`user_id.eq.${userId},household_id.eq.${householdId}`) : q.eq('user_id', userId);
}

export const WeeklyReportService = {
  async getReport(scope: ReportScope, weekStart: string, preferredCurrency?: string): Promise<WeeklyReport> {
    const { from, to } = weeklyReportRange(weekStart);

    let txQuery = supabase.from('transactions').select(TX_SELECT).is('deleted_at', null).gte('fecha', from).lte('fecha', to);
    let budgetQuery = supabase.from('budgets').select('id, category_id, monto_limite, categories(nombre, icono, color)').eq('activo', true);
    if (scope.kind === 'personal') {
      txQuery = txQuery.eq('user_id', scope.userId);
      budgetQuery = budgetQuery.is('household_id', null).eq('user_id', scope.userId);
    } else {
      txQuery = txQuery.eq('household_id', scope.householdId);
      budgetQuery = budgetQuery.eq('household_id', scope.householdId);
    }

    const [txRes, budgetRes, templates] = await Promise.all([
      txQuery,
      budgetQuery,
      scope.kind === 'personal'
        ? RecurringService.getTemplates(scope.userId, null)
        : RecurringService.getTemplates(null, scope.householdId),
    ]);
    if (txRes.error) throw txRes.error;
    if (budgetRes.error) throw budgetRes.error;

    const txs: WeeklyTx[] = ((txRes.data ?? []) as unknown as TxRow[]).map((t) => ({
      id: t.id,
      tipo: t.tipo === 'ingreso' ? 'ingreso' : 'egreso',
      monto: t.monto,
      moneda: t.moneda,
      fecha: t.fecha,
      descripcion: t.descripcion,
      categoria_id: t.categoria_id,
      category: t.categories,
      payment_method: t.payment_methods,
      installment_plan_id: t.installment_plan_id,
      cuota_numero: t.cuota_numero,
      cantidad_cuotas: t.installment_plans?.cantidad_cuotas ?? null,
    }));

    return buildWeeklyReport({
      weekStart,
      txs,
      budgets: (budgetRes.data ?? []).map((b) => ({
        id: b.id,
        category_id: b.category_id,
        monto_limite: b.monto_limite,
        category: b.categories as { nombre: string; icono: string; color: string } | null,
      })),
      recurring: templates.map((r) => ({ ...r, category: r.categories ?? null })),
      preferredCurrency,
    });
  },

  /** ¿Hubo algún movimiento (propio o del hogar) en la semana que empieza en `weekStart`? */
  async hasActivity(userId: string, householdId: string | null, weekStart: string): Promise<boolean> {
    const { count, error } = await activityQuery(userId, householdId)
      .gte('fecha', weekStart)
      .lte('fecha', addDays(weekStart, 6))
      .limit(1);
    if (error) throw error;
    return (count ?? 0) > 0;
  },

  /**
   * Semanas cerradas con movimientos, de la más reciente a la más vieja, con
   * los egresos personales en pesos como referencia para la lista.
   * shortcut: trae el año entero de filas livianas; paginar si alguien carga miles por año.
   */
  async getHistory(userId: string, householdId: string | null): Promise<{ weekStart: string; egresos: number; count: number }[]> {
    const lastWeek = lastClosedWeekStart(today());
    const { data, error } = await activityQuery(userId, householdId)
      .gte('fecha', addDays(lastWeek, -7 * (HISTORY_WEEKS - 1)))
      .lte('fecha', addDays(lastWeek, 6));
    if (error) throw error;

    const weeks = new Map<string, { weekStart: string; egresos: number; count: number }>();
    for (const t of data ?? []) {
      const ws = weekStartOf(t.fecha);
      const w = weeks.get(ws) ?? { weekStart: ws, egresos: 0, count: 0 };
      w.count += 1;
      if (t.user_id === userId && t.tipo === 'egreso' && t.moneda === 'ARS') w.egresos += Number(t.monto);
      weeks.set(ws, w);
    }
    return [...weeks.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  },

  /** Semana para la tarjeta del Inicio: la última cerrada, si tuvo movimientos y todavía no se abrió. */
  async getUnseenWeek(userId: string, householdId: string | null): Promise<string | null> {
    const week = lastClosedWeekStart(today());
    const seen = await AsyncStorage.getItem(SEEN_KEY).catch(() => null);
    if (seen === week) return null;
    return (await WeeklyReportService.hasActivity(userId, householdId, week)) ? week : null;
  },

  markSeen(weekStart: string): Promise<void> {
    return AsyncStorage.setItem(SEEN_KEY, weekStart).catch(() => {});
  },

  /**
   * Programa el aviso del próximo lunes a las 8 (hora del celular) solo si la
   * semana que cierra ese día ya tiene movimientos; si no, lo cancela. Se
   * recalcula cada vez que se abre la app o se carga un movimiento.
   */
  async syncNotification(user: User, householdId: string | null): Promise<void> {
    if (Platform.OS === 'web') return;
    await Notifications.cancelScheduledNotificationAsync(LEGACY_NOTIFICATION_ID).catch(() => {});

    const at = nextWeeklyReportAt(new Date());
    const weekStart = addDays(formatDate(at), -7);
    const enabled = user.notificaciones_config?.resumen_semanal !== false;
    if (!enabled || !(await WeeklyReportService.hasActivity(user.id, householdId, weekStart))) {
      await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
      return;
    }
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: 'Tu semana en Fiaka',
        body: `Ya está tu informe del ${formatWeekLabel(weekStart)}.`,
        data: { route: `/weekly-report?week=${weekStart}` },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  },
};

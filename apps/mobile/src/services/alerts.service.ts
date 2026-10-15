import { Platform } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { Ionicons } from '@expo/vector-icons';

import { formatCurrency, parseYMD, type User } from '@fiaka/shared';

import { AccountsService, type AccountBalance } from './accounts.service';
import { BudgetService, type BudgetRow } from './budget.service';
import { NotificationService } from './notification.service';
import { RecurringService, type OccurrenceRow } from './recurring.service';

// Avisos de Fiaka (2026-10-15). Una sola fuente para tres cosas:
//  · la campanita (lista + número rojo de no vistos),
//  · los avisos que llegan solos al celular, programados localmente (no hay
//    servidor de push todavía; igual que los recordatorios diarios, se
//    reprograman al abrir la app y si no se abre por semanas se cortan),
//  · el resumen semanal.
// Respeta las preferencias de Perfil → Notificaciones.

export type AlertTone = 'error' | 'warning' | 'info';
export type AlertItem = {
  /** Estable dentro de su período: sirve para "visto" y para no avisar dos veces. */
  key: string;
  kind: 'budget' | 'recurrent' | 'card';
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone: AlertTone;
  title: string;
  body: string;
  route: string;
};

type Scheduled = { id: string; at: Date; title: string; body: string; route: string };

const CARD_DUE_DAYS = 7;
const ALERT_HOUR = 10;
const PREFIX = 'alert-';
const SEEN_KEY = 'fiaka_alerts_seen';
const NOTIFIED_KEY = 'fiaka_alerts_notified';

const money = (n: number) => formatCurrency(n, 'ARS');

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysUntil(ymd: string): number {
  return Math.round((parseYMD(ymd).getTime() - startOfToday().getTime()) / 86400000);
}

function at(date: Date, daysOffset: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + daysOffset);
  d.setHours(ALERT_HOUR, 0, 0, 0);
  return d;
}

/** Día en que toca una recurrente dentro de su período (YYYY-MM-01), recortado al largo del mes. */
export function occurrenceDate(o: Pick<OccurrenceRow, 'periodo'> & { template: Pick<OccurrenceRow['template'], 'dia_del_mes'> }): Date {
  const [y, m] = o.periodo.split('-').map(Number) as [number, number];
  const lastDay = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(o.template.dia_del_mes, lastDay));
}

async function readSet(key: string): Promise<Set<string> | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

async function writeSet(key: string, values: Iterable<string>): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify([...values])).catch(() => {});
}

async function load(user: User, householdId: string | null): Promise<{ items: AlertItem[]; scheduled: Scheduled[] }> {
  const prefs = user.notificaciones_config;
  const today = new Date();
  // Mes local (no toISOString: en UTC-3 cambia de mes 3 horas antes).
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  const [ownBudgets, hhBudgets, balances] = await Promise.all([
    BudgetService.getForUser(user.id).catch(() => [] as BudgetRow[]),
    householdId ? BudgetService.getForHousehold(householdId).catch(() => [] as BudgetRow[]) : Promise.resolve([] as BudgetRow[]),
    AccountsService.getBalances().catch(() => [] as AccountBalance[]),
  ]);

  // Recurrentes: generar las del período (igual que Inicio) y leer pendientes.
  const pending: OccurrenceRow[] = [];
  if (prefs?.egresos_recurrentes !== false) {
    for (const [u, h] of [[user.id, null], [null, householdId]] as const) {
      if (!u && !h) continue;
      try {
        await RecurringService.ensureOccurrencesForCurrentPeriod(u, h);
        pending.push(...(await RecurringService.getPendingOccurrences(u, h)));
      } catch { /* un plus: si falla, no bloquea el resto */ }
    }
  }

  const items: AlertItem[] = [];
  const scheduled: Scheduled[] = [];

  for (const b of [...ownBudgets, ...hhBudgets]) {
    const where = b.household_id ? ' (hogar)' : '';
    if (b.porcentaje >= 100 && prefs?.presupuesto_100 !== false) {
      items.push({
        key: `b100-${b.id}-${ym}`, kind: 'budget', icon: 'alert-circle-outline', tone: 'error',
        title: `Te pasaste del presupuesto de ${b.category.nombre}${where}`,
        body: `Gastaste ${money(b.gastado)} de ${money(b.monto_limite)} este mes.`,
        route: '/(tabs)/presupuestos',
      });
    } else if (b.porcentaje >= 80 && prefs?.presupuesto_80 !== false) {
      items.push({
        key: `b80-${b.id}-${ym}`, kind: 'budget', icon: 'warning-outline', tone: 'warning',
        title: `Cerca del límite en ${b.category.nombre}${where}`,
        body: `Llevás el ${b.porcentaje}%: ${money(b.gastado)} de ${money(b.monto_limite)}.`,
        route: '/(tabs)/presupuestos',
      });
    }
  }

  const now = Date.now();
  for (const o of pending) {
    const label = o.template.descripcion ?? o.template.categories?.nombre ?? 'Recurrente';
    const monto = money(Number(o.template.monto));
    items.push({
      key: `rec-${o.id}`, kind: 'recurrent', icon: 'repeat-outline', tone: 'info',
      title: `Pendiente de confirmar: ${label}`,
      body: `${monto} · día ${o.template.dia_del_mes}. Confirmalo desde Inicio.`,
      route: '/(tabs)',
    });
    const when = at(occurrenceDate(o), 0);
    if (when.getTime() > now) {
      scheduled.push({ id: `${PREFIX}rec-${o.id}`, at: when, title: `Hoy toca: ${label}`, body: `${monto}. Entrá a Fiaka y confirmalo.`, route: '/(tabs)' });
    }
  }

  for (const c of balances) {
    if (c.tipo !== 'credito' || !c.proximo_vencimiento || !(c.a_pagar_proximo && c.a_pagar_proximo > 0)) continue;
    const route = `/cards/${c.payment_method_id}`;
    const due = parseYMD(c.proximo_vencimiento);
    for (const before of [2, 0]) {
      const when = at(due, -before);
      if (when.getTime() <= now) continue;
      scheduled.push({
        id: `${PREFIX}card-${c.payment_method_id}-${c.proximo_vencimiento}-${before}`,
        at: when,
        title: before === 0 ? `Hoy vence ${c.nombre}` : `${c.nombre} vence en ${before} días`,
        body: `A pagar: ${money(c.a_pagar_proximo)}.`,
        route,
      });
    }
    const d = daysUntil(c.proximo_vencimiento);
    if (d < 0 || d > CARD_DUE_DAYS) continue;
    items.push({
      key: `card-${c.payment_method_id}-${c.proximo_vencimiento}`, kind: 'card', icon: 'card-outline', tone: d <= 2 ? 'warning' : 'info',
      title: `Vence ${c.nombre} ${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}`,
      body: `A pagar: ${money(c.a_pagar_proximo)}.`,
      route,
    });
  }

  const order: Record<AlertTone, number> = { error: 0, warning: 1, info: 2 };
  return { items: items.sort((a, b) => order[a.tone] - order[b.tone]), scheduled };
}

// Una sincronización a la vez: abrir la app y guardar un gasto pueden coincidir.
let queue: Promise<void> = Promise.resolve();

// Un ejemplo de cada aviso, con los mismos textos que los reales (Perfil →
// Notificaciones → "Enviarme un ejemplo de cada aviso").
const EXAMPLES: { title: string; body: string; route: string }[] = [
  { title: 'Fiaka', body: '¿Guardaste tus gastos de hoy?', route: '/transaction/new?tipo=egreso' },
  { title: 'Cerca del límite en Supermercado', body: `Llevás el 85%: ${money(42500)} de ${money(50000)}.`, route: '/(tabs)/presupuestos' },
  { title: 'Te pasaste del presupuesto de Salidas', body: `Gastaste ${money(61000)} de ${money(50000)} este mes.`, route: '/(tabs)/presupuestos' },
  { title: 'Hoy toca: Netflix', body: `${money(8999)}. Entrá a Fiaka y confirmalo.`, route: '/(tabs)' },
  { title: 'Visa vence en 2 días', body: `A pagar: ${money(185000)}.`, route: '/payment-methods' },
  { title: 'Hoy vence Visa', body: `A pagar: ${money(185000)}.`, route: '/payment-methods' },
  { title: '📊 Resumen semanal de Fiaka', body: 'Revisá cómo te fue esta semana con tus finanzas', route: '/(tabs)' },
];

export const AlertsService = {
  /** Manda ya un ejemplo de cada aviso. false si no hay permiso de notificaciones. */
  async sendExamples(): Promise<boolean> {
    if (Platform.OS === 'web' || !(await NotificationService.requestPermissions())) return false;
    for (const e of EXAMPLES) {
      await Notifications.scheduleNotificationAsync({
        content: { title: e.title, body: e.body, data: { route: e.route } },
        trigger: null,
      });
    }
    return true;
  },

  async getFeed(user: User, householdId: string | null): Promise<AlertItem[]> {
    return (await load(user, householdId)).items;
  },

  /** Cuántos avisos de la campanita todavía no se vieron. */
  async getUnreadCount(user: User, householdId: string | null): Promise<number> {
    const [items, seen] = await Promise.all([AlertsService.getFeed(user, householdId), readSet(SEEN_KEY)]);
    return items.filter((i) => !seen?.has(i.key)).length;
  },

  /** Claves ya vistas (para separar "nuevos" de "anteriores" en la campanita). */
  getSeen(): Promise<Set<string>> {
    return readSet(SEEN_KEY).then((s) => s ?? new Set());
  },

  /** Marca como vistos los avisos actuales (lo que ya no está se olvida). */
  markSeen(items: AlertItem[]): Promise<void> {
    return writeSet(SEEN_KEY, items.map((i) => i.key));
  },

  /**
   * Programa los avisos que llegan solos: presupuestos al cruzar el 80/100%
   * (al momento, una vez por mes), recurrentes el día que tocan y tarjetas 2
   * días antes y el día del vencimiento (a las 10), y el resumen semanal.
   */
  sync(user: User, householdId: string | null): Promise<void> {
    queue = queue.then(async () => {
      if (Platform.OS === 'web') return;
      if (!(await NotificationService.requestPermissions())) return;

      const { items, scheduled } = await load(user, householdId);

      const all = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        all.filter((n) => n.identifier.startsWith(PREFIX))
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
      );
      for (const s of scheduled) {
        await Notifications.scheduleNotificationAsync({
          identifier: s.id,
          content: { title: s.title, body: s.body, data: { route: s.route } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.at },
        });
      }

      // Presupuestos: avisar al momento los que crucen un umbral. La primera
      // vez solo se anotan los que ya estaban cruzados (no llega una ráfaga).
      const budgets = items.filter((i) => i.kind === 'budget');
      const notified = await readSet(NOTIFIED_KEY);
      if (notified) {
        for (const b of budgets.filter((i) => !notified.has(i.key))) {
          await Notifications.scheduleNotificationAsync({
            content: { title: b.title, body: b.body, data: { route: b.route } },
            trigger: null,
          });
        }
      }
      await writeSet(NOTIFIED_KEY, budgets.map((i) => i.key));

      if (user.notificaciones_config?.resumen_semanal !== false) await NotificationService.scheduleWeeklySummary();
      else await NotificationService.cancelByIdentifier('weekly-summary');
    }).catch(() => { /* best-effort: sin permisos o sin módulo nativo */ });
    return queue;
  },
};

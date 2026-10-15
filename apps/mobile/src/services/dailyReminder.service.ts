import { Platform } from 'react-native';

import * as Notifications from 'expo-notifications';

import type { NotificationsConfig } from '@fiaka/shared';

import { NotificationService } from './notification.service';
import { supabase } from './supabase';

// Recordatorios diarios para cargar los gastos (pedido del usuario, 2026-10-14,
// al estilo de Pasitos): a las 14 y a las 21, SOLO si ese día todavía no se
// cargó ningún movimiento.
//
// Una notificación local no puede consultar nada al momento de salir, así que
// se programan una por una para los próximos DAYS_AHEAD días y se reprograman
// al abrir la app, al volver a ella y al guardar un movimiento (ahí se saltea
// el resto del día). Si alguien deja de abrir la app, se cortan solas.
const PREFIX = 'daily-reminder-';
const HOURS = [14, 21];
const DAYS_AHEAD = 14;

// Siempre el mismo mensaje (entrá y anotá tus gastos) con tonos variados:
// directo, con humor, motivador y bien argentino (pedido del usuario, 2026-10-15).
const MESSAGES = [
  '¿Guardaste tus gastos de hoy?',
  '¿Cargaste lo de hoy? Entrá y anotalo en un minuto.',
  'Anotá tus gastos del día y cerrá tranquilo.',
  'Tu billetera pregunta qué hiciste hoy 👀 Contale a Fiaka.',
  'Si no lo anotás, ¿pasó? Entrá y cargá lo de hoy.',
  'Un café, el súper, la nafta... ¿ya está todo en Fiaka?',
  'Tu yo del mes que viene te lo va a agradecer: anotá lo de hoy.',
  'Un minuto hoy, un mes ordenado. ¿Cargamos tus gastos?',
  'Vas bien: sumá lo de hoy y seguí con el hábito.',
  'Che, ¿qué gastaste hoy? Dale, que en dos minutos lo dejás al día.',
  'Dale que es un toque: entrá y anotá lo de hoy.',
  '¿Pagaste con tarjeta hoy? Anotalo y el resumen no te sorprende.',
  'Lo que no se anota se olvida. ¿Cargamos lo de hoy?',
  'Fiaka tiene hambre de datos 🍽️ Pasale tus gastos de hoy.',
  'Cerrá el día en orden: ¿te falta cargar algún gasto?',
  'Hoy también cuenta: entrá y registrá tus gastos.',
  'Ojo que el mes se te escapa: anotá lo de hoy.',
  'Un gastito acá, otro allá... ¿los anotaste?',
  'Dos minutos ahora te ahorran sorpresas a fin de mes. Entrá y anotá.',
  'Tus gastos de hoy te están esperando en Fiaka.',
  'Mirá que después no te acordás: cargá lo de hoy.',
  'Pequeño hábito, gran diferencia. Anotá tus gastos de hoy.',
  '¿Ya le contaste a Fiaka en qué se fue la plata hoy?',
  'Último aviso del día (prometido 😅): ¿anotaste tus gastos?',
];

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Días desde 1970 en hora local: hace que el mensaje cambie de un día a otro. */
function dayNumber(d: Date): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

/** ¿El usuario cargó algún movimiento hoy? Cuenta por created_at (las compras con tarjeta se guardan con fecha de vencimiento). */
async function registeredToday(userId: string): Promise<boolean> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const { count, error } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('deleted_at', null)
    .gte('created_at', start.toISOString());
  if (error) return false; // ante la duda, recordar
  return (count ?? 0) > 0;
}

// Una reprogramación a la vez: abrir la app y guardar un gasto pueden coincidir.
let queue: Promise<void> = Promise.resolve();

export const DailyReminderService = {
  /** Activados por defecto: un usuario viejo no tiene la clave en su configuración. */
  isEnabled(config: Partial<NotificationsConfig> | null | undefined): boolean {
    return config?.recordatorio_diario ?? true;
  },

  /**
   * Borra los recordatorios programados y, si están activados, vuelve a
   * programar los próximos días. `registeredToday: true` evita la consulta
   * cuando se acaba de guardar un movimiento.
   */
  sync(userId: string, enabled: boolean, opts: { registeredToday?: boolean } = {}): Promise<void> {
    queue = queue.then(async () => {
      if (Platform.OS === 'web') return;

      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      await Promise.all(
        scheduled
          .filter((n) => n.identifier.startsWith(PREFIX))
          .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
      );
      if (!enabled) return;
      if (!(await NotificationService.requestPermissions())) return;

      const skipToday = opts.registeredToday ?? (await registeredToday(userId));
      const now = Date.now();
      for (let d = 0; d < DAYS_AHEAD; d++) {
        if (d === 0 && skipToday) continue;
        for (const [slot, hour] of HOURS.entries()) {
          const at = new Date();
          at.setDate(at.getDate() + d);
          at.setHours(hour, 0, 0, 0);
          if (at.getTime() <= now + 60_000) continue;
          await Notifications.scheduleNotificationAsync({
            identifier: `${PREFIX}${ymd(at)}-${hour}`,
            content: {
              title: 'Fiaka',
              body: MESSAGES[(dayNumber(at) * HOURS.length + slot) % MESSAGES.length],
              data: { route: '/transaction/new?tipo=egreso' },
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
          });
        }
      }
    }).catch(() => { /* best-effort: sin permisos o sin módulo nativo */ });
    return queue;
  },
};

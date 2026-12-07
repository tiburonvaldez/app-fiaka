import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

import { AlertsService } from '@/src/services/alerts.service';
import { DailyReminderService } from '@/src/services/dailyReminder.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';

// Respuestas ya atendidas: useLastNotificationResponse devuelve la última aunque
// ya se haya navegado, y no hay que abrir la pantalla dos veces. Va con la fecha
// porque el informe semanal repite el mismo identificador.
const handled = new Set<string>();

/**
 * Mantiene programados los avisos locales (recordatorios diarios y avisos de
 * presupuestos, recurrentes, tarjetas e informe semanal) y, al tocar uno, abre
 * la pantalla que trae en `data.route`. Va en (tabs)/_layout: solo corre con
 * sesión iniciada.
 */
export function useLocalNotifications() {
  const user = useAuthStore((s) => s.user);
  const householdId = useHouseholdStore((s) => s.currentHousehold?.id ?? null);
  const router = useRouter();
  // Re-sincroniza si cambian las preferencias de Perfil → Notificaciones.
  const prefsKey = JSON.stringify(user?.notificaciones_config ?? {});

  useEffect(() => {
    if (!user) return;
    const syncAll = () => {
      DailyReminderService.sync(user.id, DailyReminderService.isEnabled(user.notificaciones_config));
      AlertsService.sync(user, householdId);
    };
    syncAll();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncAll();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, householdId, prefsKey]);

  const last = Platform.OS === 'web' ? null : Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last) return;
    const { request, date } = last.notification;
    const route = (request.content.data as { route?: string } | undefined)?.route;
    const id = `${request.identifier}-${date}`;
    if (!route || handled.has(id)) return;
    handled.add(id);
    router.push(route as Parameters<typeof router.push>[0]);
  }, [last, router]);
}

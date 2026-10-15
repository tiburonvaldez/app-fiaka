import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

import { DailyReminderService } from '@/src/services/dailyReminder.service';
import { useAuthStore } from '@/src/stores/auth.store';

// Respuestas ya atendidas: useLastNotificationResponse devuelve la última aunque
// ya se haya navegado, y no hay que abrir el formulario dos veces.
const handled = new Set<string>();

/**
 * Mantiene programados los recordatorios diarios (ver dailyReminder.service) y
 * abre el formulario de gasto al tocar uno. Va en (tabs)/_layout: solo corre
 * con sesión iniciada.
 */
export function useDailyReminders() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const enabled = user ? DailyReminderService.isEnabled(user.notificaciones_config) : false;

  useEffect(() => {
    if (!user) return;
    DailyReminderService.sync(user.id, enabled);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') DailyReminderService.sync(user.id, enabled);
    });
    return () => sub.remove();
  }, [user?.id, enabled]);

  const last = Platform.OS === 'web' ? null : Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last) return;
    const { identifier, content } = last.notification.request;
    const data = content.data as { screen?: string } | undefined;
    if (data?.screen !== 'nuevo' || handled.has(identifier)) return;
    handled.add(identifier);
    router.push('/transaction/new?tipo=egreso' as Parameters<typeof router.push>[0]);
  }, [last, router]);
}

import { Platform } from 'react-native';

import * as Notifications from 'expo-notifications';

import { UserService } from './user.service';

// Configura cómo se muestran las notificaciones cuando la app está en primer plano
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
} catch { /* New Architecture puede no tener este módulo inicializado */ }

export const NotificationService = {
  async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'web') return false;

    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;

    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  },

  /**
   * Pide el permiso de avisos solo si nunca se pidió. Se llama al cargar el
   * primer movimiento (antes era un paso del onboarding, cuando el usuario
   * todavía no sabía para qué servían).
   */
  async askOnFirstUse(userId: string): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'undetermined') return;
      const { status: asked } = await Notifications.requestPermissionsAsync();
      // Sin await: getExpoPushTokenAsync puede colgarse sin red o sin proyecto de push.
      if (asked === 'granted') NotificationService.registerPushToken(userId).catch(() => {});
    } catch { /* sin permiso la app anda igual */ }
  },

  async registerPushToken(userId: string): Promise<void> {
    const granted = await NotificationService.requestPermissions();
    if (!granted) return;

    try {
      // getExpoPushTokenAsync requiere un projectId válido de EAS en producción
      // En desarrollo local puede fallar — lo ignoramos silenciosamente
      const tokenData = await Notifications.getExpoPushTokenAsync();
      const platform = Platform.OS as 'ios' | 'android';
      await UserService.savePushToken(userId, tokenData.data, platform);
    } catch {
      // Sin EAS project ID configurado — omitimos push tokens en desarrollo
    }
  },

  async scheduleWeeklySummary(): Promise<string> {
    // Cancela cualquier resumen semanal previo antes de programar uno nuevo
    await NotificationService.cancelByIdentifier('weekly-summary');

    return Notifications.scheduleNotificationAsync({
      identifier: 'weekly-summary',
      content: {
        title: '📊 Resumen semanal de Fiaka',
        body: 'Revisá cómo te fue esta semana con tus finanzas',
        data: { route: '/(tabs)' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2, // Lunes (1=Dom, 2=Lun, ..., 7=Sáb)
        hour: 9,
        minute: 0,
      },
    });
  },

  async scheduleBudgetWarning(categoryName: string, percentage: number): Promise<void> {
    const isExceeded = percentage >= 100;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: isExceeded ? '⚠️ Presupuesto superado' : '⚡ Presupuesto al 80%',
        body: isExceeded
          ? `Superaste el presupuesto de ${categoryName} este mes`
          : `Usaste el 80% del presupuesto de ${categoryName}`,
        data: { screen: 'presupuestos' },
      },
      trigger: null, // Inmediata
    });
  },

  async cancelByIdentifier(identifier: string): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  },

  async cancelAll(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },

  addNotificationResponseListener(
    handler: (response: Notifications.NotificationResponse) => void
  ) {
    return Notifications.addNotificationResponseReceivedListener(handler);
  },

  addNotificationReceivedListener(
    handler: (notification: Notifications.Notification) => void
  ) {
    return Notifications.addNotificationReceivedListener(handler);
  },
};

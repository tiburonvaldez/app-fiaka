import { useEffect, useRef } from 'react';

import { useRouter } from 'expo-router';

import { NotificationService } from '@/src/services/notification.service';
import { UserService } from '@/src/services/user.service';
import { useAuthStore } from '@/src/stores/auth.store';

export function useNotifications() {
  const { user, setUser } = useAuthStore();
  const router = useRouter();
  const tokenRegistered = useRef(false);

  // Registrar push token cuando el usuario está disponible
  useEffect(() => {
    if (!user || tokenRegistered.current) return;
    tokenRegistered.current = true;

    // Best-effort — puede fallar sin EAS project ID o sin permisos
    Promise.resolve().then(async () => {
      try {
        await NotificationService.registerPushToken(user.id);
      } catch { /* sin permisos o sin EAS project ID */ }
    });
  }, [user?.id]);

  // Navegar cuando el usuario toca una notificación
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    try {
      sub = NotificationService.addNotificationResponseListener((response) => {
        try {
          const data = response.notification.request.content.data as { screen?: string; id?: string };
          if (data.screen === 'graficos') {
            router.push('/(tabs)/graficos' as Parameters<typeof router.push>[0]);
          } else if (data.screen === 'presupuestos') {
            router.push('/(tabs)/presupuestos' as Parameters<typeof router.push>[0]);
          } else if (data.screen === 'transaction' && data.id) {
            router.push(`/transaction/${data.id}` as Parameters<typeof router.push>[0]);
          }
        } catch { /* ignore navigation errors */ }
      });
    } catch { /* expo-notifications no disponible en este entorno */ }

    return () => { try { sub?.remove(); } catch { } };
  }, [router]);

  async function updateNotificationConfig(
    field: keyof NonNullable<typeof user>['notificaciones_config'],
    value: boolean
  ) {
    if (!user) return;

    const newConfig = {
      ...user.notificaciones_config,
      [field]: value,
    };

    // Actualización optimista inmediata
    setUser({ ...user, notificaciones_config: newConfig });

    // Sincronizar con servidor en background
    try {
      const updated = await UserService.updateProfile(user.id, {
        nombre: user.nombre,
        moneda_preferida: user.moneda_preferida,
        biometrico_activo: user.biometrico_activo,
        notificaciones_config: newConfig,
      });
      setUser(updated as typeof user);
    } catch { /* sin conexión — el cambio quedó en estado local */ }

    // Programar/cancelar notificación local (best-effort)
    if (field === 'resumen_semanal') {
      try {
        if (value) {
          await NotificationService.scheduleWeeklySummary();
        } else {
          await NotificationService.cancelByIdentifier('weekly-summary');
        }
      } catch { /* sin permisos o no soportado */ }
    }
  }

  return { updateNotificationConfig };
}

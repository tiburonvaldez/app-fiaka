import { useEffect, useRef } from 'react';

import { NotificationService } from '@/src/services/notification.service';
import { UserService } from '@/src/services/user.service';
import { useAuthStore } from '@/src/stores/auth.store';

export function useNotifications() {
  const { user, setUser } = useAuthStore();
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
    // El resumen semanal y los demás avisos se reprograman solos al cambiar la
    // configuración (useLocalNotifications).
  }

  return { updateNotificationConfig };
}

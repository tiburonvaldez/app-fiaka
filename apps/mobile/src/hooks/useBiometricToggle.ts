import type { User } from '@fiaka/shared';

import { AuthService } from '@/src/services/auth.service';
import { UserService } from '@/src/services/user.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { notifyError, notifySuccess } from '@/src/utils/notify';

/**
 * Activar/desactivar el bloqueo con huella (users.biometrico_activo).
 * Para activarlo se pide la huella una vez, así no queda activado en un
 * celular sin huellas registradas (y el usuario afuera de su app).
 * El bloqueo en sí lo hace BiometricLock en el layout raíz.
 */
export function useBiometricToggle() {
  const { user, setUser } = useAuthStore();

  async function toggle() {
    if (!user) return;
    const newValue = !user.biometrico_activo;

    if (newValue) {
      const ok = await AuthService.authenticateWithBiometrics();
      if (!ok) {
        notifyError('Tu celular no tiene huellas registradas o no se pudo verificar');
        return;
      }
    }

    try {
      const updated = await UserService.updateProfile(user.id, { biometrico_activo: newValue });
      setUser(updated as User);
      if (newValue) notifySuccess('Listo: Fiaka te va a pedir la huella al entrar');
    } catch {
      notifyError('No se pudo actualizar la configuración');
    }
  }

  return { enabled: user?.biometrico_activo ?? false, toggle };
}

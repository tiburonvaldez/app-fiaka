import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '@/src/stores/settings.store';

/**
 * Vibraciones que respetan el ajuste "Vibraciones" (apagado por defecto: lo
 * activa el usuario). Para usar fuera de componentes o en handlers sueltos;
 * dentro de componentes también está useHaptics(). Nunca llamar a
 * expo-haptics directo: se saltea el ajuste.
 */
const on = () => useSettingsStore.getState().hapticsEnabled;

export const haptic = {
  light: () => { if (on()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  medium: () => { if (on()) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); },
  success: () => { if (on()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  warning: () => { if (on()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); },
  error: () => { if (on()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); },
};

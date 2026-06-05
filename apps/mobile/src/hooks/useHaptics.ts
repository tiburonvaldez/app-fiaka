import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '@/src/stores/settings.store';

export function useHaptics() {
  const enabled = useSettingsStore((s) => s.hapticsEnabled);

  return {
    light: () => {
      if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    },
    medium: () => {
      if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    },
    heavy: () => {
      if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    },
    success: () => {
      if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    },
    error: () => {
      if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    },
  };
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const KEY = 'fiaka_settings';

type SettingsState = {
  hapticsEnabled: boolean;
  setHapticsEnabled: (v: boolean) => void;
  hydrate: () => Promise<void>;
};

export const useSettingsStore = create<SettingsState>((set) => ({
  hapticsEnabled: true,

  setHapticsEnabled: (hapticsEnabled) => {
    set({ hapticsEnabled });
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const prev = raw ? JSON.parse(raw) : {};
        return AsyncStorage.setItem(KEY, JSON.stringify({ ...prev, hapticsEnabled }));
      })
      .catch(() => {});
  },

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.hapticsEnabled === 'boolean') {
          set({ hapticsEnabled: parsed.hapticsEnabled });
        }
      }
    } catch {}
  },
}));

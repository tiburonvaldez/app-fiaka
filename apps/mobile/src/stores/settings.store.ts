import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const KEY = 'fiaka_settings';

type SettingsState = {
  hapticsEnabled: boolean;
  setHapticsEnabled: (v: boolean) => void;
  hydrate: () => Promise<void>;
};

export const useSettingsStore = create<SettingsState>((set) => ({
  // Apagado por defecto: lo activa el usuario en Ajustes (pedido 2026-10-10).
  hapticsEnabled: false,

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

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import type { ColorScheme } from '@/src/theme';

const STORAGE_KEY = 'fiaka_color_scheme';

type ThemeState = {
  colorScheme: ColorScheme | 'system';
  setColorScheme: (scheme: ColorScheme | 'system') => void;
  hydrate: () => Promise<void>;
};

export const useThemeStore = create<ThemeState>((set) => ({
  colorScheme: 'system',

  setColorScheme: (colorScheme) => {
    set({ colorScheme });
    AsyncStorage.setItem(STORAGE_KEY, colorScheme).catch(() => {});
  },

  hydrate: async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        set({ colorScheme: saved });
      }
    } catch {
      // AsyncStorage no disponible — usamos 'system' por defecto
    }
  },
}));

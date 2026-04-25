import { create } from 'zustand';

import type { ColorScheme } from '@/src/theme';

type ThemeState = {
  colorScheme: ColorScheme | 'system';
  resolvedScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme | 'system') => void;
  setResolvedScheme: (scheme: ColorScheme) => void;
};

export const useThemeStore = create<ThemeState>((set) => ({
  colorScheme: 'system',
  resolvedScheme: 'light',
  setColorScheme: (colorScheme) => set({ colorScheme }),
  setResolvedScheme: (resolvedScheme) => set({ resolvedScheme }),
}));

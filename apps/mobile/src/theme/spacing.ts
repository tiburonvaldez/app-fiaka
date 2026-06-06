export const Spacing = {
  '0': 0,
  '1': 4,
  '2': 8,
  '3': 12,
  '4': 16,
  '5': 20,
  '6': 24,
  '8': 32,
  '10': 40,
  '12': 48,
  '16': 64,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;

import { Platform } from 'react-native';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const webShadow = (css: string): any => Platform.OS === 'web' ? { boxShadow: css } : undefined;

export const Shadow = {
  sm: webShadow('0 1px 2px rgba(0,0,0,0.05)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: webShadow('0 2px 6px rgba(0,0,0,0.08)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  lg: webShadow('0 4px 12px rgba(0,0,0,0.12)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
};

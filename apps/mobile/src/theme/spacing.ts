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
  sm: 3,
  md: 4,
  lg: 6,
  xl: 6,
  '2xl': 8,
  full: 9999,
} as const;

import { Platform } from 'react-native';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const webShadow = (css: string): any => Platform.OS === 'web' ? { boxShadow: css } : undefined;

export const Shadow = {
  sm: webShadow('0 1px 0px rgba(0,0,0,0.06)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 0,
    elevation: 0,
  },
  md: webShadow('0 1px 3px rgba(0,0,0,0.08)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  lg: webShadow('0 2px 8px rgba(0,0,0,0.10)') ?? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.10,
    shadowRadius: 4,
    elevation: 2,
  },
};

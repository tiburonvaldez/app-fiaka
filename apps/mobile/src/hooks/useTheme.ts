import { useColorScheme } from 'react-native';

import { Colors } from '@/src/theme';
import { useThemeStore } from '@/src/stores/theme.store';

export function useTheme() {
  const systemScheme = useColorScheme() ?? 'light';
  const { colorScheme } = useThemeStore();

  const resolvedScheme = colorScheme === 'system' ? systemScheme : colorScheme;
  const colors = Colors[resolvedScheme];

  return { colors, resolvedScheme, isDark: resolvedScheme === 'dark' };
}

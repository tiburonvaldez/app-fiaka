import { Switch, type SwitchProps } from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';

/**
 * Switch con los colores de Fiaka en los dos estados. Antes, apagado, quedaba
 * el círculo blanco sobre un riel casi blanco y "se veía en blanco".
 * Apagado: riel gris medio (textTertiary) para que el círculo se distinga.
 */
export function AppSwitch({ activeColor, ...props }: SwitchProps & { activeColor?: string }) {
  const { colors } = useTheme();
  const on = activeColor ?? colors.primary;
  return (
    <Switch
      trackColor={{ false: colors.textTertiary + '66', true: on }}
      thumbColor={props.value ? '#FFFFFF' : colors.surface}
      ios_backgroundColor={colors.textTertiary + '66'}
      {...props}
    />
  );
}

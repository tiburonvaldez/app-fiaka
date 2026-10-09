import { useState } from 'react';
import { View, TextInput, Pressable, StyleSheet, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = Omit<TextInputProps, 'secureTextEntry'> & {
  borderRadius?: number;
  borderWidth?: number;
};

export function PasswordInput({ borderRadius, borderWidth = 1, style, ...props }: Props) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);

  const s = styles(colors, borderRadius ?? BorderRadius.md, borderWidth);

  return (
    <View style={s.container}>
      <TextInput
        style={[s.input, style]}
        placeholderTextColor={colors.textTertiary}
        secureTextEntry={!visible}
        onBlur={() => {}}
        {...props}
      />
      <Pressable onPress={() => setVisible(v => !v)} hitSlop={10} style={s.btn}>
        <Ionicons
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={22}
          color={colors.textSecondary}
        />
      </Pressable>
    </View>
  );
}

const styles = (
  colors: ReturnType<typeof useTheme>['colors'],
  radius: number,
  borderWidth: number,
) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth,
      borderColor: colors.border,
      borderRadius: radius,
      overflow: 'hidden',
    },
    input: {
      flex: 1,
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
    },
    btn: {
      paddingHorizontal: Spacing[4],
      paddingVertical: Spacing[3],
    },
  });

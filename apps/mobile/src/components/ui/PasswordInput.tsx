import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, type TextInputProps } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = Omit<TextInputProps, 'secureTextEntry'> & {
  borderRadius?: number;
  borderWidth?: number;
};

export function PasswordInput({ borderRadius, borderWidth = 1, style, ...props }: Props) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const scale = useSharedValue(1);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  function toggle() {
    scale.value = withSequence(
      withTiming(0.4, { duration: 80 }),
      withSpring(1, { damping: 6, stiffness: 280 }),
    );
    setVisible(v => !v);
  }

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
      <Pressable onPress={toggle} hitSlop={10} style={s.btn}>
        <Animated.View style={iconStyle}>
          <Text style={s.icon}>{visible ? '👁️' : '🔒'}</Text>
        </Animated.View>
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
    icon: { fontSize: 18 },
  });

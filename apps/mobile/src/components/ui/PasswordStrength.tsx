import { Text, StyleSheet } from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing } from '@/src/theme';

function getMessage(password: string): { text: string; muted: boolean } | null {
  if (password.length === 0) return null;
  if (password.length < 8) return { text: 'Todavía es corta', muted: true };
  if (password.length < 12) return { text: 'Podría ser más larga', muted: true };
  return { text: 'Buena longitud', muted: false };
}

export function PasswordStrength({ password }: { password: string }) {
  const { colors } = useTheme();
  const message = getMessage(password);

  if (!message) return null;

  return (
    <Text style={[styles.text, { color: message.muted ? colors.textTertiary : colors.success }]}>
      {message.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { ...Typography.caption, marginTop: Spacing[2] },
});

import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';

import { useRouter } from 'expo-router';

import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleReset() {
    if (!email) {
      Alert.alert('Error', 'Ingresá tu email');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.resetPassword(email);
      setSent(true);
    } catch {
      Alert.alert('Error', 'No se pudo enviar el email de recuperación');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  if (sent) {
    return (
      <View style={s.container}>
        <Text style={s.title}>¡Email enviado!</Text>
        <Text style={s.message}>
          Revisá tu bandeja de entrada y seguí las instrucciones para recuperar tu contraseña.
        </Text>
        <TouchableOpacity style={s.button} onPress={() => router.back()}>
          <Text style={s.buttonText}>Volver al inicio</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>Recuperar contraseña</Text>
      <Text style={s.message}>
        Ingresá tu email y te enviamos un link para crear una nueva contraseña.
      </Text>
      <TextInput
        style={s.input}
        placeholder="Email"
        placeholderTextColor={colors.textTertiary}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <TouchableOpacity style={s.button} onPress={handleReset} disabled={isLoading}>
        {isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={s.buttonText}>Enviar link</Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity style={s.backButton} onPress={() => router.back()}>
        <Text style={s.backText}>Volver</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: Spacing[6], justifyContent: 'center' },
    title: { ...Typography.headingLarge, color: colors.textPrimary, marginBottom: Spacing[3] },
    message: { ...Typography.bodyMedium, color: colors.textSecondary, marginBottom: Spacing[6] },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[3],
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { alignItems: 'center', padding: Spacing[3] },
    backText: { ...Typography.bodyMedium, color: colors.textSecondary },
  });

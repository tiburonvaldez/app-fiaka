import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { Link } from 'expo-router';

import { LoginSchema } from '@fiaka/shared';

import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function LoginScreen() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogin() {
    const result = LoginSchema.safeParse({ email, password });
    if (!result.success) {
      Alert.alert('Error', result.error.errors[0]?.message ?? 'Datos inválidos');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.signIn(result.data);
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Error al iniciar sesión');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={s.content}>
        <Text style={s.logo}>Fiaka</Text>
        <Text style={s.subtitle}>Tu finanzas familiares, ordenadas</Text>

        <View style={s.form}>
          <TextInput
            style={s.input}
            placeholder="Email"
            placeholderTextColor={colors.textTertiary}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <TextInput
            style={s.input}
            placeholder="Contraseña"
            placeholderTextColor={colors.textTertiary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
          />

          <TouchableOpacity
            style={s.button}
            onPress={handleLogin}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.buttonText}>Ingresar</Text>
            )}
          </TouchableOpacity>

          <Link href="/(auth)/forgot-password" asChild>
            <TouchableOpacity style={s.link}>
              <Text style={s.linkText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
          </Link>
        </View>

        <View style={s.footer}>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            ¿No tenés cuenta?{' '}
          </Text>
          <Link href="/(auth)/register" asChild>
            <TouchableOpacity>
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                Registrate
              </Text>
            </TouchableOpacity>
          </Link>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      padding: Spacing[6],
    },
    logo: {
      ...Typography.displayLarge,
      color: colors.primary,
      textAlign: 'center',
      marginBottom: Spacing[1],
    },
    subtitle: {
      ...Typography.bodyMedium,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: Spacing[8],
    },
    form: {
      gap: Spacing[3],
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginTop: Spacing[2],
    },
    buttonText: {
      ...Typography.headingSmall,
      color: '#FFFFFF',
    },
    link: {
      alignItems: 'center',
      paddingVertical: Spacing[2],
    },
    linkText: {
      ...Typography.bodyMedium,
      color: colors.primary,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: Spacing[8],
    },
  });

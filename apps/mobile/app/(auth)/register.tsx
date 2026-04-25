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
  ScrollView,
} from 'react-native';

import { Link } from 'expo-router';

import { RegisterSchema } from '@fiaka/shared';

import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function RegisterScreen() {
  const { colors } = useTheme();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleRegister() {
    const result = RegisterSchema.safeParse({ nombre, email, password });
    if (!result.success) {
      Alert.alert('Error', result.error.errors[0]?.message ?? 'Datos inválidos');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.signUp(result.data);
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Error al registrarse');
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
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Crear cuenta</Text>
        <Text style={s.subtitle}>Empezá a gestionar tus finanzas</Text>

        <View style={s.form}>
          <TextInput
            style={s.input}
            placeholder="Tu nombre"
            placeholderTextColor={colors.textTertiary}
            value={nombre}
            onChangeText={setNombre}
            autoCapitalize="words"
            autoComplete="name"
          />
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
            placeholder="Contraseña (mínimo 8 caracteres)"
            placeholderTextColor={colors.textTertiary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
          />

          <TouchableOpacity
            style={s.button}
            onPress={handleRegister}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.buttonText}>Crear cuenta</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={s.footer}>
          <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
            ¿Ya tenés cuenta?{' '}
          </Text>
          <Link href="/(auth)/login" asChild>
            <TouchableOpacity>
              <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                Ingresá
              </Text>
            </TouchableOpacity>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { flexGrow: 1, justifyContent: 'center', padding: Spacing[6] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, marginBottom: Spacing[1] },
    subtitle: {
      ...Typography.bodyMedium,
      color: colors.textSecondary,
      marginBottom: Spacing[8],
    },
    form: { gap: Spacing[3] },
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
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing[8] },
  });

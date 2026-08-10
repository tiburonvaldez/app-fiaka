import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';

import { useRouter } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';

import { Spinner } from '@/src/components/ui/Spinner';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { LoginSchema } from '@fiaka/shared';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, registrationSuccess, setRegistrationSuccess } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    checkBiometric();
  }, []);

  useEffect(() => {
    if (!registrationSuccess) return;
    const t = setTimeout(() => setRegistrationSuccess(false), 4000);
    return () => clearTimeout(t);
  }, [registrationSuccess, setRegistrationSuccess]);

  useEffect(() => {
    if (!authError) return;
    const t = setTimeout(() => setAuthError(null), 5000);
    return () => clearTimeout(t);
  }, [authError]);

  async function checkBiometric() {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    setBiometricAvailable(hasHardware && isEnrolled && (user?.biometrico_activo ?? false));
  }

  async function handleLogin() {
    const result = LoginSchema.safeParse({ email, password });
    if (!result.success) {
      setAuthError(result.error.errors[0]?.message ?? 'Datos inválidos');
      return;
    }
    setIsLoading(true);
    setAuthError(null);
    try {
      await AuthService.signIn(result.data);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Email o contraseña incorrectos');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogle() {
    setIsGoogleLoading(true);
    setAuthError(null);
    try {
      await AuthService.signInWithGoogle();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'No se pudo continuar con Google');
    } finally {
      setIsGoogleLoading(false);
    }
  }

  async function handleBiometric() {
    const success = await AuthService.authenticateWithBiometrics();
    if (!success) {
      setAuthError('No se pudo verificar tu identidad');
    }
  }

  const s = styles(colors);

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {/* Banner de registro exitoso */}
      {registrationSuccess && (
        <View style={s.successBanner}>
          <Ionicons name="checkmark-circle" size={24} color={colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={[s.bannerTitle, { color: colors.success }]}>¡Cuenta creada!</Text>
            <Text style={[s.bannerMsg, { color: colors.success }]}>Ya podés iniciar sesión con tu email y contraseña.</Text>
          </View>
        </View>
      )}

      {/* Banner de error */}
      {authError && (
        <View style={s.errorBanner}>
          <Ionicons name="warning-outline" size={24} color={colors.error} />
          <View style={{ flex: 1 }}>
            <Text style={[s.bannerTitle, { color: colors.error }]}>Ups, algo salió mal</Text>
            <Text style={[s.bannerMsg, { color: colors.error }]}>{authError}</Text>
          </View>
          <Pressable onPress={() => setAuthError(null)} hitSlop={8}>
            <Text style={{ color: colors.error, fontSize: 20, fontWeight: '700' }}>×</Text>
          </Pressable>
        </View>
      )}

      {/* Header */}
      <View style={s.header}>
        <Text style={s.logo}>Fiaka</Text>
        <Text style={s.tagline}>Tus finanzas familiares, ordenadas</Text>
      </View>

      {/* Formulario */}
      <View style={s.form}>
        <Text style={s.formTitle}>Iniciar sesión</Text>

        <View style={s.inputGroup}>
          <Text style={s.label}>Email</Text>
          <TextInput
            style={s.input}
            placeholder="tucorreo@ejemplo.com"
            placeholderTextColor={colors.textTertiary}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            onBlur={() => {}}
          />
        </View>

        <View style={s.inputGroup}>
          <View style={s.labelRow}>
            <Text style={s.label}>Contraseña</Text>
            <Pressable onPress={() => router.navigate('/(auth)/forgot-password')} hitSlop={12}>
              <Text style={[Typography.bodySmall, { color: colors.primary }]}>
                ¿Olvidaste la tuya?
              </Text>
            </Pressable>
          </View>
          <PasswordInput
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
          />
        </View>

        <Pressable
          style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
          onPress={handleLogin}
          disabled={isLoading}
        >
          {isLoading ? (
            <Spinner color="#fff" />
          ) : (
            <Text style={s.btnPrimaryText}>Ingresar</Text>
          )}
        </Pressable>
      </View>

      {/* Divisor */}
      <View style={s.dividerRow}>
        <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
        <Text style={[Typography.caption, { color: colors.textTertiary, marginHorizontal: Spacing[3] }]}>
          o continuá con
        </Text>
        <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
      </View>

      {/* Google */}
      <Pressable
        style={({ pressed }) => [s.btnSocial, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.85 }]}
        onPress={handleGoogle}
        disabled={isGoogleLoading}
      >
        {isGoogleLoading ? (
          <Spinner color={colors.textPrimary} />
        ) : (
          <>
            <Text style={s.googleG}>G</Text>
            <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
              Continuar con Google
            </Text>
          </>
        )}
      </Pressable>

      {/* Biométrico */}
      {biometricAvailable && (
        <Pressable
          style={({ pressed }) => [s.btnSocial, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.85 }]}
          onPress={handleBiometric}
        >
          <Ionicons name="finger-print" size={20} color={colors.textPrimary} />
          <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
            Usar huella / Face ID
          </Text>
        </Pressable>
      )}

      {/* Footer */}
      <View style={s.footer}>
        <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>
          ¿No tenés cuenta?{' '}
        </Text>
        <Pressable onPress={() => router.push('/(auth)/register')}>
          <Text style={[Typography.bodyMedium, { color: colors.primary, fontFamily: 'Nunito_700Bold' }]}>
            Crear cuenta
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.background },
    content: {
      flexGrow: 1,
      padding: Spacing[6],
      paddingTop: Spacing[16],
      paddingBottom: Spacing[10],
    },
    header: {
      alignItems: 'center',
      marginBottom: Spacing[10],
    },
    logo: {
      ...Typography.displayLarge,
      color: colors.primary,
      marginBottom: Spacing[1],
    },
    tagline: {
      ...Typography.bodyMedium,
      color: colors.textSecondary,
    },
    form: { marginBottom: Spacing[6] },
    formTitle: {
      ...Typography.headingLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[6],
    },
    inputGroup: { marginBottom: Spacing[4] },
    labelRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing[2],
    },
    label: {
      ...Typography.label,
      color: colors.textSecondary,
      marginBottom: Spacing[2],
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
    },
    btnPrimary: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginTop: Spacing[2],
    },
    btnPrimaryText: { ...Typography.headingSmall, color: '#FFFFFF' },
    dividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing[4],
    },
    dividerLine: { flex: 1, height: 1 },
    btnSocial: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[3],
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      marginBottom: Spacing[3],
    },
    googleG: { fontSize: 18, fontWeight: '700', color: '#4285F4' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: Spacing[6],
    },
    successBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      backgroundColor: colors.successLight,
      borderWidth: 1,
      borderColor: colors.success,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      marginBottom: Spacing[6],
      ...Shadow.sm,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      backgroundColor: colors.errorLight,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      marginBottom: Spacing[6],
      ...Shadow.sm,
    },
    bannerTitle: {
      ...Typography.headingSmall,
    },
    bannerMsg: {
      ...Typography.bodySmall,
    },
  });

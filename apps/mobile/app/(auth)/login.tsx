import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';

import { LoginSchema } from '@fiaka/shared';
import { Divider, EntryButton, EntryField, EntryNotice, EntryScreen, SheetFooter, rise } from '@/src/components/entry/EntryUI';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { registrationSuccess, setRegistrationSuccess } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!registrationSuccess) return;
    const t = setTimeout(() => setRegistrationSuccess(false), 6000);
    return () => clearTimeout(t);
  }, [registrationSuccess, setRegistrationSuccess]);

  async function handleLogin() {
    const result = LoginSchema.safeParse({ email: email.trim(), password });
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

  return (
    <EntryScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'))}
      title="Hola de nuevo"
      lede="Tus cuentas te están esperando."
    >
      {registrationSuccess && <EntryNotice tone="success" text="Cuenta creada. Ya podés ingresar." />}
      {authError && <EntryNotice text={authError} />}

      <Animated.View entering={rise(0)}>
        <EntryButton variant="google" label="Continuar con Google" onPress={handleGoogle} loading={isGoogleLoading} />
      </Animated.View>

      <Animated.View entering={rise(1)}>
        <Divider label="o con tu mail" />
        <View style={s.fields}>
          <EntryField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="ana@mail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <EntryField
            label="Contraseña"
            secure
            value={password}
            onChangeText={setPassword}
            placeholder="Tu contraseña"
            autoComplete="current-password"
            onSubmitEditing={handleLogin}
          />
          <Pressable onPress={() => router.push('/(auth)/forgot-password')} style={s.forgot} hitSlop={8} accessibilityRole="link">
            <Text style={[s.link, { color: colors.primary }]}>¿Te olvidaste la contraseña?</Text>
          </Pressable>
        </View>
      </Animated.View>

      <SheetFooter>
        <EntryButton label="Ingresar" onPress={handleLogin} loading={isLoading} />
        <View style={s.switchRow}>
          <Text style={[s.switchText, { color: colors.textSecondary }]}>¿No tenés cuenta? </Text>
          <Pressable onPress={() => router.replace('/(auth)/register')} hitSlop={8} accessibilityRole="link">
            <Text style={[s.switchText, s.strong, { color: colors.primary }]}>Creala</Text>
          </Pressable>
        </View>
      </SheetFooter>
    </EntryScreen>
  );
}

const s = StyleSheet.create({
  fields: { gap: 16 },
  forgot: { alignSelf: 'flex-end', paddingVertical: 4 },
  link: { fontFamily: FontFamily.semiBold, fontSize: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 8 },
  switchText: { fontFamily: FontFamily.regular, fontSize: 15 },
  strong: { fontFamily: FontFamily.semiBold },
});

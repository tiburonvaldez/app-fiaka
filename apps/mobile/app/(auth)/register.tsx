import { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';

import { RegisterSchema } from '@fiaka/shared';
import { Divider, EntryButton, EntryField, EntryNotice, EntryScreen, SheetFooter, rise } from '@/src/components/entry/EntryUI';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';

/**
 * Registro en una sola pantalla (entrada v3): Google arriba, abajo nombre,
 * mail y contraseña. El apellido ya no se pide acá (se completa en Perfil) y
 * la contraseña se repite con "Ver" en vez de un segundo campo.
 */
export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { setIsRegistering, setRegistrationSuccess } = useAuthStore();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogle() {
    setIsGoogleLoading(true);
    setError(null);
    try {
      await AuthService.signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo continuar con Google');
    } finally {
      setIsGoogleLoading(false);
    }
  }

  async function handleRegister() {
    const result = RegisterSchema.safeParse({
      nombre: nombre.trim(),
      email: email.trim().toLowerCase(),
      password,
    });
    if (!result.success) {
      setError(result.error.errors[0]?.message ?? 'Revisá los datos');
      return;
    }
    setError(null);
    setIsLoading(true);
    setIsRegistering(true);
    try {
      await AuthService.signUp(result.data);
      // Limpia la sesión local sin llamada de red: hay que confirmar el mail.
      await AuthService.signOutLocal();
      setRegistrationSuccess(true);
      router.replace('/(auth)/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta');
    } finally {
      setIsLoading(false);
      setIsRegistering(false);
    }
  }

  return (
    <EntryScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(auth)/welcome'))}
      title="Creá tu cuenta"
      lede="Después son cuatro preguntas y listo."
    >
      {error && <EntryNotice text={error} />}

      <Animated.View entering={rise(0)} style={s.google}>
        <EntryButton variant="google" label="Continuar con Google" onPress={handleGoogle} loading={isGoogleLoading} />
        <Text style={[s.hint, { color: colors.textSecondary }]}>Con Google no hay mail que confirmar.</Text>
      </Animated.View>

      <Animated.View entering={rise(1)}>
        <Divider label="o con tu mail" />
        <View style={s.fields}>
          <EntryField label="Nombre" value={nombre} onChangeText={setNombre} placeholder="Ana" autoCapitalize="words" autoComplete="given-name" />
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
            hint="Mínimo 8 caracteres."
            value={password}
            onChangeText={setPassword}
            placeholder="Elegí una contraseña"
            autoComplete="new-password"
            onSubmitEditing={handleRegister}
          />
        </View>
      </Animated.View>

      <SheetFooter>
        <EntryButton label="Crear cuenta" onPress={handleRegister} loading={isLoading} />
        <View style={s.switchRow}>
          <Text style={[s.switchText, { color: colors.textSecondary }]}>¿Ya tenés cuenta? </Text>
          <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={8} accessibilityRole="link">
            <Text style={[s.switchText, s.strong, { color: colors.primary }]}>Ingresá</Text>
          </Pressable>
        </View>
      </SheetFooter>
    </EntryScreen>
  );
}

const s = StyleSheet.create({
  google: { gap: 8 },
  hint: { fontFamily: FontFamily.regular, fontSize: 13, textAlign: 'center' },
  fields: { gap: 16 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 8 },
  switchText: { fontFamily: FontFamily.regular, fontSize: 15 },
  strong: { fontFamily: FontFamily.semiBold },
});

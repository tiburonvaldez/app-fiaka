import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { FontFamily } from '@/src/theme';

import { useLocalSearchParams, useRouter } from 'expo-router';

import { exchangeOAuthCode } from '@/src/services/auth.service';
import { supabase } from '@/src/services/supabase';
import { useTheme } from '@/src/hooks/useTheme';

export default function AuthCallbackScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  // Expo Router extrae automáticamente los query params del deep link
  const params = useLocalSearchParams<{
    code?: string;
    access_token?: string;
    refresh_token?: string;
    type?: string;
  }>();

  // Si algo se traba (red, deadlock), no dejar al usuario mirando el loader para
  // siempre: a los 15 s se muestra qué pasó y cómo seguir. Si el ingreso sale
  // bien, useAuth navega antes y esta pantalla se desmonta.
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setStuck(true), 15000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    handleCallback();
  }, []);

  async function handleCallback() {
    try {
      // Flujo PKCE (Supabase SDK 2.x en mobile) — viene como ?code=xxx
      if (params.code) {
        // Mismo intercambio que AuthService.signInWithGoogle (una sola vez por código).
        await exchangeOAuthCode(params.code);
        // Con la sesión puesta, useAuth navega a inicio u onboarding
        // (o _layout.tsx a reset-password si es PASSWORD_RECOVERY).
        return;
      }

      // Fallback: tokens en URL (flujo no-PKCE)
      if (params.access_token && params.refresh_token) {
        await supabase.auth.setSession({
          access_token: params.access_token,
          refresh_token: params.refresh_token,
        });
        if (params.type === 'recovery') {
          router.replace('/(auth)/reset-password');
        }
        return;
      }

      router.replace('/(auth)/login');
    } catch {
      // Si igual quedó una sesión (la otra vía ganó el intercambio), no volver al login.
      const { data } = await supabase.auth.getSession();
      if (!data.session) router.replace('/(auth)/login');
    }
  }

  if (stuck) {
    return (
      <View style={[s.wrap, { backgroundColor: colors.background }]}>
        <Text style={[s.overline, { color: colors.textSecondary }]}>INGRESO</Text>
        <Text style={[s.title, { color: colors.textPrimary }]}>No pudimos completar el ingreso</Text>
        <Text style={[s.body, { color: colors.textSecondary }]}>
          Google respondió, pero la app no terminó de abrir tu sesión. Volvé a intentarlo; si sigue pasando, entrá con tu mail y contraseña.
        </Text>
        <Pressable
          onPress={() => router.replace('/(auth)/login')}
          style={[s.btn, { backgroundColor: colors.primary }]}
          accessibilityRole="button"
        >
          <Text style={s.btnLabel}>Volver al inicio de sesión</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <ScreenLoader />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  overline: { fontSize: 11, fontFamily: FontFamily.semiBold, letterSpacing: 1.4 },
  title: { fontSize: 22, fontFamily: FontFamily.bold, lineHeight: 28 },
  body: { fontSize: 14, fontFamily: FontFamily.regular, lineHeight: 21, marginBottom: 14 },
  btn: { borderRadius: 4, paddingVertical: 14, alignItems: 'center' },
  btnLabel: { color: '#FAF7F2', fontSize: 15, fontFamily: FontFamily.semiBold },
});

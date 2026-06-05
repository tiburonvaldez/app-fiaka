import { useEffect } from 'react';
import { View } from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import { useLocalSearchParams, useRouter } from 'expo-router';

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

  useEffect(() => {
    handleCallback();
  }, []);

  async function handleCallback() {
    try {
      // Flujo PKCE (Supabase SDK 2.x en mobile) — viene como ?code=xxx
      if (params.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(params.code);
        if (error) throw error;
        // onAuthStateChange en _layout.tsx detecta PASSWORD_RECOVERY y navega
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
      router.replace('/(auth)/login');
    }
  }

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <Spinner color={colors.primary} />
    </View>
  );
}

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Keyboard,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';

import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';

import { supabase } from '@/src/services/supabase';
import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

type ScreenState = 'loading' | 'form' | 'success' | 'error';

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<ScreenState>('loading');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    initSession();
  }, []);

  async function initSession() {
    try {
      const url = await Linking.getInitialURL();
      if (!url) { setState('error'); return; }

      const [base, fragment] = url.split('#');
      const queryString = base.includes('?') ? base.split('?')[1] : '';
      const fragmentString = fragment ?? '';
      const fromQuery = new URLSearchParams(queryString);
      const fromFragment = new URLSearchParams(fragmentString);

      const accessToken = fromQuery.get('access_token') ?? fromFragment.get('access_token');
      const refreshToken = fromQuery.get('refresh_token') ?? fromFragment.get('refresh_token');

      if (!accessToken || !refreshToken) { setState('error'); return; }

      await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      setState('form');
    } catch {
      setState('error');
    }
  }

  async function handleSubmit() {
    Keyboard.dismiss();
    if (password.length < 8) {
      notifyError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (password !== confirm) {
      notifyError('Las contraseñas no coinciden');
      return;
    }
    setIsLoading(true);
    try {
      await AuthService.updatePassword(password);
      setState('success');
    } catch {
      notifyError('No se pudo actualizar la contraseña');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  if (state === 'loading') {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Spinner color={colors.primary} size={32} />
      </View>
    );
  }

  if (state === 'error') {
    return (
      <View style={s.container}>
        <Text style={s.title}>Link inválido</Text>
        <Text style={s.message}>
          Este link ya expiró o no es válido. Solicitá uno nuevo desde la pantalla de inicio de sesión.
        </Text>
        <Pressable style={({ pressed }) => [s.button, pressed && { opacity: 0.8 }]} onPress={() => router.replace('/(auth)/login')}>
          <Text style={s.buttonText}>Ir al inicio</Text>
        </Pressable>
      </View>
    );
  }

  if (state === 'success') {
    return (
      <View style={s.container}>
        <Text style={s.title}>¡Contraseña actualizada!</Text>
        <Text style={s.message}>Ya podés ingresar con tu nueva contraseña.</Text>
        <Pressable style={({ pressed }) => [s.button, pressed && { opacity: 0.8 }]} onPress={() => router.replace('/(auth)/login')}>
          <Text style={s.buttonText}>Iniciar sesión</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>Nueva contraseña</Text>
      <Text style={s.message}>Elegí una contraseña segura de al menos 8 caracteres.</Text>
      <TextInput
        style={s.input}
        placeholder="Nueva contraseña"
        placeholderTextColor={colors.textTertiary}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        onBlur={() => {}}
      />
      <TextInput
        style={s.input}
        placeholder="Confirmar contraseña"
        placeholderTextColor={colors.textTertiary}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
        onBlur={() => {}}
      />
      <Pressable style={({ pressed }) => [s.button, pressed && { opacity: 0.8 }]} onPress={handleSubmit} disabled={isLoading}>
        {isLoading ? (
          <Spinner color="#fff" />
        ) : (
          <Text style={s.buttonText}>Guardar contraseña</Text>
        )}
      </Pressable>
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
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[3],
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
  });

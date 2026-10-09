import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spinner } from '@/src/components/ui/Spinner';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { PasswordStrength } from '@/src/components/ui/PasswordStrength';
import { useRouter } from 'expo-router';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const setIsResettingPassword = useAuthStore(s => s.setIsResettingPassword);

  // Garantiza que el flag se limpia sin importar cómo el usuario salga de esta pantalla
  // (botón Cancelar, back de Android, swipe de iOS, deep link, etc.)
  useEffect(() => {
    return () => { setIsResettingPassword(false); };
  }, [setIsResettingPassword]);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const s = styles(colors);

  async function handleSave() {
    Keyboard.dismiss();
    setErrorMsg(null);

    if (password.length < 8) {
      setErrorMsg('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (password !== confirm) {
      setErrorMsg('Las contraseñas no coinciden');
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.updatePasswordDirect(password);
      setDone(true);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'No se pudo actualizar la contraseña');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoToLogin() {
    setIsResettingPassword(false);
    try {
      await AuthService.signOut();
    } catch {
      // Ignorar errores de red — la sesión local ya quedó limpia con setIsResettingPassword(false)
    }
    router.replace('/(auth)/login');
  }

  if (done) {
    return (
      <View style={s.successContainer}>
        <Ionicons name="checkmark-circle-outline" size={56} color={colors.success} style={s.icon} />
        <Text style={s.title}>¡Contraseña actualizada!</Text>
        <Text style={s.subtitle}>Ya podés iniciar sesión con tu nueva contraseña.</Text>
        <Pressable style={s.btn} onPress={handleGoToLogin}>
          <Text style={s.btnText}>Ir al inicio de sesión</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Ionicons name="lock-closed-outline" size={56} color={colors.primary} style={s.icon} />
      <Text style={s.title}>Nueva contraseña</Text>
      <Text style={s.subtitle}>Elegí una contraseña segura de al menos 8 caracteres.</Text>

      {errorMsg && (
        <View style={s.errorBox}>
          <Text style={s.errorText}>{errorMsg}</Text>
        </View>
      )}

      <View style={s.inputGroup}>
        <Text style={s.label}>Nueva contraseña</Text>
        <PasswordInput
          placeholder="••••••••"
          value={password}
          onChangeText={setPassword}
        />
        <PasswordStrength password={password} />
      </View>

      <View style={s.inputGroup}>
        <Text style={s.label}>Confirmá la contraseña</Text>
        <PasswordInput
          placeholder="••••••••"
          value={confirm}
          onChangeText={setConfirm}
        />
      </View>

      <Pressable
        style={[s.btn, isLoading && { opacity: 0.7 }]}
        onPress={handleSave}
        disabled={isLoading}
      >
        {isLoading ? <Spinner color="#fff" /> : <Text style={s.btnText}>Guardar contraseña</Text>}
      </Pressable>

      <Pressable style={s.cancelBtn} onPress={handleGoToLogin}>
        <Text style={s.cancelText}>Cancelar</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.background },
    content: {
      padding: Spacing[6],
      paddingTop: Spacing[16],
      paddingBottom: 320, // espacio para que el contenido quede sobre el teclado
    },
    successContainer: {
      flex: 1,
      backgroundColor: colors.background,
      padding: Spacing[6],
      justifyContent: 'center',
      alignItems: 'center',
    },
    icon: { alignSelf: 'center', marginBottom: Spacing[4] },
    title: {
      ...Typography.headingLarge,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: Spacing[2],
    },
    subtitle: {
      ...Typography.bodyMedium,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: Spacing[6],
    },
    errorBox: {
      backgroundColor: colors.errorLight,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      marginBottom: Spacing[4],
    },
    errorText: {
      ...Typography.bodySmall,
      color: colors.error,
      textAlign: 'center',
    },
    inputGroup: { marginBottom: Spacing[4] },
    label: {
      ...Typography.label,
      color: colors.textSecondary,
      marginBottom: Spacing[2],
    },
    btn: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      marginTop: Spacing[2],
    },
    btnText: { ...Typography.headingSmall, color: '#fff' },
    cancelBtn: { alignItems: 'center', paddingTop: Spacing[5] },
    cancelText: { ...Typography.bodySmall, color: colors.textTertiary },
  });

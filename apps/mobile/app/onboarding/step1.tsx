import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { AuthService } from '@/src/services/auth.service';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = { onNext: () => void };

export default function OnboardingStep1({ onNext }: Props) {
  const { colors } = useTheme();
  const { user, session, setUser } = useAuthStore();
  const [apodo, setApodo] = useState(user?.apodo ?? user?.nombre ?? '');

  function handleContinue() {
    const trimmed = apodo.trim();
    const userId = user?.id ?? session?.user?.id;

    if (user && trimmed) setUser({ ...user, apodo: trimmed });
    onNext();

    if (!userId || !trimmed) return;
    UserService.updateProfile(userId, {
      nombre: user?.nombre ?? trimmed,
      apodo: trimmed,
      moneda_preferida: 'ARS', // por ahora solo pesos (ver spec de cuentas en CLAUDE.md)
      biometrico_activo: user?.biometrico_activo ?? false,
      notificaciones_config: user?.notificaciones_config ?? {
        egresos_recurrentes: true,
        presupuesto_80: true,
        presupuesto_100: true,
        gasto_compartido: true,
        resumen_semanal: true,
        limite_personalizado: false,
        recordatorio_diario: true,
      },
    }).then((updated) => setUser(updated as Parameters<typeof setUser>[0])).catch(() => {});
  }

  const s = styles(colors);
  const firstName = user?.nombre?.split(' ')[0] ?? '';

  return (
    <View style={s.container}>
      <Ionicons name="sparkles-outline" size={48} color={colors.primary} style={{ marginBottom: Spacing[3] }} />
      <Text style={s.title}>
        {firstName ? `Hola, ${firstName}!` : '¡Bienvenido!'}
      </Text>
      <Text style={s.subtitle}>
        ¿Con qué nombre querés que te llamemos en la app?
      </Text>

      <TextInput
        style={s.input}
        placeholder="Tu apodo o nombre preferido"
        placeholderTextColor={colors.textTertiary}
        value={apodo}
        onChangeText={setApodo}
        autoCapitalize="words"
        autoFocus
        onBlur={() => {}}
      />

      <Text style={[Typography.bodySmall, { color: colors.textTertiary, marginBottom: Spacing[8], textAlign: 'center' }]}>
        Este es el nombre que verán los demás en tu hogar
      </Text>

      <Pressable style={s.button} onPress={handleContinue}>
        <Text style={s.buttonText}>Continuar</Text>
      </Pressable>

      <Pressable onPress={() => AuthService.signOut()} hitSlop={12} style={s.signOut}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
          Usar otra cuenta
        </Text>
      </Pressable>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      flex: 1,
      padding: Spacing[6],
      alignItems: 'center',
      justifyContent: 'center',
    },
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
    input: {
      width: '100%',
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
      width: '100%',
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
    },
    buttonText: { ...Typography.headingSmall, color: '#FFFFFF' },
    signOut: {
      marginTop: Spacing[5],
      alignSelf: 'center',
    },
  });

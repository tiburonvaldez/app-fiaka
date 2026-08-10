import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Spinner } from '@/src/components/ui/Spinner';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

const STEPS = [
  {
    icon: 'happy-outline' as const,
    title: '¿Cómo te llamás?',
    subtitle: 'Solo tu nombre — nada de apellidos todavía',
    placeholder: 'Ej: Santiago',
    key: 'nombre' as const,
  },
  {
    icon: 'person-outline' as const,
    title: '¿Y tu apellido?',
    subtitle: 'Para identificarte en el hogar',
    placeholder: 'Tu apellido',
    key: 'apellido' as const,
  },
  {
    icon: 'mail-outline' as const,
    title: '¿Cuál es tu email?',
    subtitle: 'Lo usarás para iniciar sesión',
    placeholder: 'tucorreo@ejemplo.com',
    key: 'email' as const,
  },
  {
    icon: 'lock-closed-outline' as const,
    title: 'Creá tu contraseña',
    subtitle: 'Mínimo 8 caracteres',
    placeholder: 'Contraseña',
    key: 'password' as const,
  },
];

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { setIsRegistering, setRegistrationSuccess } = useAuthStore();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState({ nombre: '', apellido: '', email: '', password: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const s = styles(colors);
  const current = STEPS[step];

  function updateValue(text: string) {
    setValues(v => ({ ...v, [current.key]: text }));
  }

  async function handleNext() {
    const val = values[current.key].trim();

    if (step === 0) {
      if (!val) { setError('Ingresá tu nombre para continuar'); return; }
      setError(null);
      setStep(1);
    } else if (step === 1) {
      // apellido is optional — allow skip
      setError(null);
      setStep(2);
    } else if (step === 2) {
      if (!val || !val.includes('@') || !val.includes('.')) {
        setError('Ingresá un email válido');
        return;
      }
      setError(null);
      setStep(3);
    } else {
      if (values.password.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres');
        return;
      }
      setIsLoading(true);
      setIsRegistering(true);
      try {
        await AuthService.signUp({
          nombre: values.nombre.trim(),
          apellido: values.apellido.trim() || undefined,
          email: values.email.trim().toLowerCase(),
          password: values.password,
        });
        // Limpia sesión local instantáneamente sin llamada de red
        await AuthService.signOutLocal();
        setRegistrationSuccess(true);
        setIsLoading(false);
        setIsRegistering(false);
        router.replace('/(auth)/login');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta');
        setIsLoading(false);
        setIsRegistering(false);
      }
    }
  }

  return (
    <View style={s.container}>
      {/* Barra de progreso superior */}
      <View style={s.progressBar}>
        <View style={[s.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%`, backgroundColor: colors.primary }]} />
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Indicador de paso */}
        <Text style={s.stepIndicator}>
          Paso {step + 1} de {STEPS.length}
        </Text>

        {/* Ícono de paso */}
        <View style={s.stepIcon}>
          <Ionicons name={current.icon} size={64} color={colors.primary} />
        </View>

        {/* Título */}
        <Text style={s.title}>{current.title}</Text>
        <Text style={s.subtitle}>{current.subtitle}</Text>

        {/* Error banner */}
        {error && (
          <View style={s.errorBanner}>
            <Ionicons name="warning-outline" size={18} color={colors.error} />
            <Text style={[s.bannerMsg, { color: colors.error, flex: 1 }]}>{error}</Text>
            <Pressable onPress={() => setError(null)} hitSlop={8}>
              <Text style={{ color: colors.error, fontSize: 20, fontWeight: '700' }}>×</Text>
            </Pressable>
          </View>
        )}

        {/* Input */}
        {step === 3 ? (
          <PasswordInput
            key={step}
            placeholder={current.placeholder}
            value={values[current.key]}
            onChangeText={updateValue}
            autoFocus
            borderRadius={BorderRadius.lg}
            borderWidth={1.5}
          />
        ) : (
          <TextInput
            key={step}
            style={s.input}
            placeholder={current.placeholder}
            placeholderTextColor={colors.textTertiary}
            value={values[current.key]}
            onChangeText={updateValue}
            keyboardType={step === 2 ? 'email-address' : 'default'}
            autoCapitalize={step < 2 ? 'words' : 'none'}
            autoFocus
            onBlur={() => {}}
          />
        )}

        {step === 1 && (
          <Text style={s.hint}>Podés dejarlo vacío si querés</Text>
        )}

        {/* Botón principal */}
        <Pressable
          style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
          onPress={handleNext}
          disabled={isLoading}
        >
          {isLoading ? (
            <Spinner color="#fff" />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={s.btnPrimaryText}>
                {step === 3 ? 'Crear cuenta' : 'Continuar'}
              </Text>
              {step < 3 && <Ionicons name="arrow-forward" size={16} color="#fff" />}
            </View>
          )}
        </Pressable>

        {/* Volver */}
        {step > 0 && (
          <Pressable style={s.backButton} onPress={() => setStep(s => s - 1)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
              <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Volver</Text>
            </View>
          </Pressable>
        )}

        {/* Footer */}
        <View style={s.footer}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
            ¿Ya tenés cuenta?{' '}
          </Text>
          <Pressable onPress={() => router.replace('/(auth)/login')}>
            <Text style={[Typography.bodySmall, { color: colors.primary, fontFamily: 'Nunito_700Bold' }]}>
              Iniciá sesión
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    progressBar: {
      height: 3,
      backgroundColor: colors.border,
    },
    progressFill: {
      height: '100%',
      borderRadius: 2,
    },
    scroll: { flex: 1 },
    content: {
      flexGrow: 1,
      padding: Spacing[6],
      paddingTop: Spacing[12],
      paddingBottom: Spacing[10],
    },
    stepIndicator: {
      ...Typography.caption,
      color: colors.primary,
      textAlign: 'center',
      marginBottom: Spacing[6],
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    stepIcon: {
      alignItems: 'center',
      marginBottom: Spacing[6],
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
      marginBottom: Spacing[8],
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: BorderRadius.lg,
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[3],
    },
    hint: {
      ...Typography.bodySmall,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: Spacing[3],
    },
    btnPrimary: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      alignItems: 'center',
      marginTop: Spacing[2],
    },
    btnPrimaryText: { ...Typography.headingSmall, color: '#FFFFFF' },
    backButton: { alignItems: 'center', paddingVertical: Spacing[4] },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      backgroundColor: colors.errorLight,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: BorderRadius.md,
      padding: Spacing[3],
      marginBottom: Spacing[4],
      ...Shadow.sm,
    },
    bannerMsg: { ...Typography.bodySmall },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      paddingTop: Spacing[6],
    },
  });

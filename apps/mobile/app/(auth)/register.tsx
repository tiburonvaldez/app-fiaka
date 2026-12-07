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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PasswordInput } from '@/src/components/ui/PasswordInput';
import { PasswordStrength } from '@/src/components/ui/PasswordStrength';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, FontFamily } from '@/src/theme';
import { RegisterSchema } from '@fiaka/shared';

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
  const insets = useSafeAreaInsets();
  const { setIsRegistering, setRegistrationSuccess } = useAuthStore();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState({ nombre: '', apellido: '', email: '', password: '', confirmPassword: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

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

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const s = styles(colors);
  // step siempre está entre 0 y STEPS.length - 1 (lo acotan handleNext/back).
  const current = STEPS[step]!;

  function updateValue(text: string) {
    setValues(v => ({ ...v, [current.key]: text }));
  }

  async function handleNext() {
    const val = values[current.key].trim();

    if (step === 0) {
      const result = RegisterSchema.shape.nombre.safeParse(val);
      if (!result.success) { setError(result.error.errors[0]?.message ?? 'Ingresá tu nombre para continuar'); return; }
      setError(null);
      setStep(1);
    } else if (step === 1) {
      // apellido is optional — allow skip
      setError(null);
      setStep(2);
    } else if (step === 2) {
      const result = RegisterSchema.shape.email.safeParse(val);
      if (!result.success) { setError(result.error.errors[0]?.message ?? 'Ingresá un email válido'); return; }
      setError(null);
      setStep(3);
    } else {
      const passResult = RegisterSchema.shape.password.safeParse(values.password);
      if (!passResult.success) { setError(passResult.error.errors[0]?.message ?? 'Contraseña inválida'); return; }
      if (values.password !== values.confirmPassword) {
        setError('Las contraseñas no coinciden');
        return;
      }
      setError(null);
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
      <View style={[s.progressBarWrap, { paddingTop: insets.top + Spacing[3] }]}>
        <View style={s.progressBar}>
          <View style={[s.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%`, backgroundColor: colors.primary }]} />
        </View>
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

        {/* Google primero: es el camino más corto (no hay mail que confirmar) */}
        {step === 0 && (
          <>
            <Pressable
              style={({ pressed }) => [s.btnSocial, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.85 }]}
              onPress={handleGoogle}
              disabled={isGoogleLoading}
              accessibilityRole="button"
            >
              {isGoogleLoading ? (
                <Spinner color={colors.textPrimary} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color={colors.textPrimary} />
                  <Text style={s.socialText}>Continuar con Google</Text>
                </>
              )}
            </Pressable>
            <View style={s.dividerRow}>
              <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[Typography.caption, { color: colors.textSecondary, marginHorizontal: Spacing[3] }]}>o con tu mail</Text>
              <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
            </View>
          </>
        )}

        {/* Input */}
        {step === 3 ? (
          <>
            <PasswordInput
              key={step}
              placeholder={current.placeholder}
              value={values.password}
              onChangeText={(text) => setValues(v => ({ ...v, password: text }))}
              autoFocus
              borderRadius={BorderRadius.lg}
              borderWidth={1.5}
            />
            <PasswordStrength password={values.password} />
            <View style={{ marginTop: Spacing[3] }}>
              <PasswordInput
                placeholder="Confirmá tu contraseña"
                value={values.confirmPassword}
                onChangeText={(text) => setValues(v => ({ ...v, confirmPassword: text }))}
                borderRadius={BorderRadius.lg}
                borderWidth={1.5}
              />
            </View>
          </>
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

        {/* Error inline, pegado al campo que falló */}
        {error && (
          <View style={s.errorInline}>
            <Ionicons name="warning-outline" size={15} color={colors.error} />
            <Text style={[s.errorInlineText, { color: colors.error }]}>{error}</Text>
          </View>
        )}

        {step === 1 && !error && (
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
            <Text style={[Typography.bodyMedium, { color: colors.textSecondary }]}>Volver</Text>
          </Pressable>
        )}

        {/* Footer */}
        <View style={s.footer}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
            ¿Ya tenés cuenta?{' '}
          </Text>
          <Pressable onPress={() => router.replace('/(auth)/login')}>
            <Text style={[Typography.bodySmall, { color: colors.primary, fontFamily: FontFamily.bold }]}>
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
    progressBarWrap: {
      paddingHorizontal: Spacing[6],
      paddingBottom: Spacing[3],
    },
    progressBar: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 3,
    },
    scroll: { flex: 1 },
    btnSocial: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing[3],
      borderWidth: 1,
      borderRadius: BorderRadius.md,
      paddingVertical: 14,
    },
    socialText: { ...Typography.bodyMedium, fontSize: 16, color: colors.textPrimary },
    dividerRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', marginVertical: Spacing[5] },
    dividerLine: { flex: 1, height: 1 },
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
    errorInline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[2],
      marginTop: Spacing[2],
      marginBottom: Spacing[3],
    },
    errorInlineText: { ...Typography.bodySmall, flex: 1 },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      paddingTop: Spacing[6],
    },
  });

import { useRef, useState } from 'react';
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
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';

const CODE_LENGTH = 8;

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const setIsResettingPassword = useAuthStore(s => s.setIsResettingPassword);

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const hiddenRef = useRef<TextInput>(null);

  const s = styles(colors);

  async function handleSendOtp() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      notifyError('Ingresá un email válido');
      return;
    }
    setIsLoading(true);
    try {
      await AuthService.sendPasswordResetOtp(trimmed);
      setEmail(trimmed);
      setOtp('');
      setStep('otp');
      setTimeout(() => hiddenRef.current?.focus(), 300);
    } catch {
      notifyError('No encontramos una cuenta con ese email');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyOtp() {
    if (otp.length < CODE_LENGTH) return;
    setIsLoading(true);
    try {
      setIsResettingPassword(true);
      await AuthService.verifyPasswordResetOtp(email, otp);
      router.replace('/(auth)/reset-password');
    } catch {
      setIsResettingPassword(false);
      notifyError('Código incorrecto o expirado. Pedí uno nuevo.');
    } finally {
      setIsLoading(false);
    }
  }

  // ── OTP ────────────────────────────────────────────────────────────────────
  if (step === 'otp') {
    const digits = Array.from({ length: CODE_LENGTH }, (_, i) => i);

    return (
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.otpContent}
        keyboardShouldPersistTaps="always"
      >
        <TextInput
          ref={hiddenRef}
          value={otp}
          onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          keyboardType="number-pad"
          maxLength={CODE_LENGTH}
          style={s.hiddenInput}
          onBlur={() => {}}
          caretHidden
          autoFocus
        />

        <Pressable onPress={() => setStep('email')} style={s.backBtn}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
            <Text style={s.backText}>Volver</Text>
          </View>
        </Pressable>

        <View style={s.otpCenter}>
          <Ionicons name="mail-outline" size={52} color={colors.primary} style={s.stepIcon} />
          <Text style={s.title}>Revisá tu email</Text>
          <Text style={s.subtitle}>
            Enviamos un código a{'\n'}
            <Text style={{ color: colors.primary, fontFamily: 'Nunito_700Bold' }}>
              {email}
            </Text>
          </Text>

          {/* Toca cualquier parte del bloque para abrir el teclado */}
          <Pressable style={s.codeRow} onPress={() => hiddenRef.current?.focus()}>
            {digits.map((i) => (
              <View
                key={i}
                style={[
                  s.box,
                  i === 4 && s.boxGap,
                  {
                    borderColor: i === otp.length
                      ? colors.primary
                      : otp[i] ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={s.boxChar}>{otp[i] ?? ''}</Text>
              </View>
            ))}
          </Pressable>

          <Text style={s.hint}>Tocá las casillas para abrir el teclado</Text>

          <Pressable
            style={[s.btn, (isLoading || otp.length < CODE_LENGTH) && { opacity: 0.5 }]}
            onPress={handleVerifyOtp}
            disabled={isLoading || otp.length < CODE_LENGTH}
          >
            {isLoading
              ? <Spinner color="#fff" />
              : <Text style={s.btnText}>Verificar código</Text>}
          </Pressable>

          <Pressable style={s.resendBtn} onPress={handleSendOtp} disabled={isLoading}>
            <Text style={s.resendText}>¿No llegó? Reenviar</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  // ── Email ──────────────────────────────────────────────────────────────────
  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.scrollContent}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <Pressable onPress={() => router.back()} style={s.backBtn}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
          <Text style={s.backText}>Volver</Text>
        </View>
      </Pressable>

      <Ionicons name="key-outline" size={52} color={colors.primary} style={s.stepIcon} />
      <Text style={s.title}>Recuperar contraseña</Text>
      <Text style={s.subtitle}>
        Ingresá tu email y te mandamos un código para crear una nueva contraseña.
      </Text>

      <Text style={s.label}>Email</Text>
      <TextInput
        style={s.input}
        placeholder="tucorreo@ejemplo.com"
        placeholderTextColor={colors.textTertiary}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoFocus
        onBlur={() => {}}
      />

      <Pressable
        style={[s.btn, isLoading && { opacity: 0.7 }]}
        onPress={handleSendOtp}
        disabled={isLoading}
      >
        {isLoading
          ? <Spinner color="#fff" />
          : <Text style={s.btnText}>Enviar código</Text>}
      </Pressable>
    </ScrollView>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      padding: Spacing[6],
      paddingTop: Spacing[16],
      paddingBottom: Spacing[10],
    },
    otpContent: {
      flexGrow: 1,
      backgroundColor: colors.background,
    },
    hiddenInput: { position: 'absolute', top: -500, opacity: 0, width: 1, height: 1 },

    backBtn:  { padding: Spacing[6], paddingBottom: 0 },
    backText: { ...Typography.bodyMedium, color: colors.textSecondary },

    otpCenter: {
      alignItems: 'center',
      paddingHorizontal: Spacing[6],
      paddingTop: Spacing[8],
      paddingBottom: Spacing[10],
    },

    stepIcon: { textAlign: 'center', marginBottom: Spacing[4] },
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
      lineHeight: 24,
      marginBottom: Spacing[8],
    },
    hint: {
      ...Typography.caption,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: Spacing[4],
      marginTop: Spacing[2],
    },

    // 8 cajas en fila con separador visual en el medio
    codeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: Spacing[1],
    },
    box: {
      width: 34,
      height: 48,
      borderRadius: BorderRadius.sm,
      borderWidth: 2,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxGap: {
      marginLeft: 10, // separador visual entre grupo 1 y grupo 2
    },
    boxChar: {
      fontSize: 20,
      fontFamily: 'Nunito_700Bold',
      color: colors.textPrimary,
    },

    // Email form
    label: { ...Typography.label, color: colors.textSecondary, marginBottom: Spacing[2] },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing[5],
      ...Typography.bodyLarge,
      color: colors.textPrimary,
      marginBottom: Spacing[6],
    },

    btn: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.md,
      padding: Spacing[4],
      alignItems: 'center',
      width: '100%',
    },
    btnText:    { ...Typography.headingSmall, color: '#fff' },
    resendBtn:  { alignItems: 'center', paddingTop: Spacing[5] },
    resendText: { ...Typography.bodySmall, color: colors.primary },
  });

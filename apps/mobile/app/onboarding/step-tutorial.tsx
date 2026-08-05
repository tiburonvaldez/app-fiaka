import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Image,
} from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius, Shadow } from '@/src/theme';

type Props = { onNext: () => void; onBack: () => void };

// ─── Pasos — capturas reales de la app ────────────────────────────────────────

const TUTORIAL_STEPS = [
  {
    image: require('../../assets/onboarding/transaccion.png'),
    title: 'Cargá un gasto en 10 segundos',
    description: 'Monto, categoría y listo. Nada de formularios eternos — así de rápido es registrar algo en Fiaka.',
  },
  {
    image: require('../../assets/onboarding/home.png'),
    title: 'Tu plata, de un vistazo',
    description: 'Balance del mes, últimos movimientos y presupuestos, todo junto apenas abrís la app.',
  },
  {
    image: require('../../assets/onboarding/graficos.png'),
    title: 'Vas a ver en qué se te va la plata',
    description: 'Comparación mes a mes y por categoría, para detectar patrones antes de que te sorprendan.',
  },
  {
    image: require('../../assets/onboarding/presupuestos.png'),
    title: 'Ponele un límite a cada categoría',
    description: 'Te avisamos cuando te acercás o te pasás. Sin sorpresas a fin de mes.',
  },
  {
    image: require('../../assets/onboarding/hogar.png'),
    title: 'Compartí gastos sin planillas',
    description: 'Creá un hogar, invitá con un código y listo: todos ven los gastos comunes en tiempo real.',
  },
];

// ─── Componente principal ─────────────────────────────────────────────────────

export default function OnboardingStepTutorial({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);

  const s = styles(colors);

  if (!started) {
    return (
      <View style={s.container}>
        <Text style={s.emoji}>👋</Text>
        <Text style={s.title}>Antes de arrancar</Text>
        <Text style={s.subtitle}>
          Un recorrido de 5 pantallas reales de la app. Un minuto, nada más.
        </Text>

        <Pressable
          style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
          onPress={() => setStarted(true)}
        >
          <Text style={s.btnPrimaryText}>Ver el recorrido</Text>
        </Pressable>

        <Pressable style={s.skipBtn} onPress={onNext}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
            Omitir por ahora
          </Text>
        </Pressable>

        <Pressable style={s.backBtn} onPress={onBack}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  const current = TUTORIAL_STEPS[step];
  const isLast = step === TUTORIAL_STEPS.length - 1;

  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={s.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Progreso */}
      <View style={s.progressRow}>
        {TUTORIAL_STEPS.map((_, i) => (
          <View
            key={i}
            style={[
              s.progressDot,
              { backgroundColor: i <= step ? colors.primary : colors.border },
              i === step && { transform: [{ scale: 1.4 }] },
            ]}
          />
        ))}
        <Text style={[Typography.caption, { color: colors.textTertiary, marginLeft: Spacing[3] }]}>
          {step + 1}/{TUTORIAL_STEPS.length}
        </Text>
      </View>

      {/* Captura real */}
      <View style={[s.imageFrame, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Image source={current?.image} style={s.image} resizeMode="cover" />
      </View>

      {/* Texto */}
      <Text style={s.stepTitle}>{current?.title}</Text>
      <Text style={s.stepDesc}>{current?.description}</Text>

      {/* Botón principal */}
      <Pressable
        style={({ pressed }) => [s.btnPrimary, pressed && { opacity: 0.85 }]}
        onPress={() => isLast ? onNext() : setStep(s => s + 1)}
      >
        <Text style={s.btnPrimaryText}>
          {isLast ? 'Listo, vamos' : 'Siguiente'}
        </Text>
      </Pressable>

      {step > 0 && (
        <Pressable style={s.backBtn} onPress={() => setStep(s => s - 1)}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>← Anterior</Text>
        </Pressable>
      )}

      <Pressable style={s.skipBtn} onPress={onNext}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Saltar recorrido</Text>
      </Pressable>
    </ScrollView>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    scroll: { flex: 1 },
    scrollContent: { padding: Spacing[6], paddingBottom: Spacing[10] },
    emoji: { fontSize: 56, marginBottom: Spacing[4] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[8] },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: Spacing[4],
    },
    progressDot: { width: 8, height: 8, borderRadius: 4 },

    imageFrame: {
      width: '100%',
      height: 380,
      borderRadius: BorderRadius.xl,
      borderWidth: 1,
      overflow: 'hidden',
      marginBottom: Spacing[5],
      ...Shadow.sm,
    },
    image: { width: '100%', height: '100%' },

    stepTitle: { ...Typography.headingMedium, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    stepDesc: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6], lineHeight: 22 },
    btnPrimary: {
      backgroundColor: colors.primary,
      borderRadius: BorderRadius.lg,
      padding: Spacing[4],
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    btnPrimaryText: { ...Typography.headingSmall, color: '#FFFFFF' },
    skipBtn: { alignItems: 'center', padding: Spacing[3] },
    backBtn: { alignItems: 'center', padding: Spacing[2] },
  });

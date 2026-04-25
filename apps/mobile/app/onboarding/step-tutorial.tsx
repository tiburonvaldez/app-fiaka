import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';

import { useTheme } from '@/src/hooks/useTheme';
import { Typography, Spacing, BorderRadius } from '@/src/theme';

type Props = { onNext: () => void; onBack: () => void };

type TutorialMode = 'choose' | 'interactive' | 'done';

const TUTORIAL_STEPS = [
  {
    emoji: '💸',
    title: 'Registrá tu primer gasto',
    description: 'Tocá el botón + en la barra inferior para agregar una transacción. Probalo ahora.',
    action: 'Registré un gasto de prueba',
  },
  {
    emoji: '🏷️',
    title: 'Elegí una categoría',
    description: 'Cada transacción tiene una categoría que te ayuda a entender en qué gastás. Las podés personalizar como quieras.',
    action: 'Entendido, seguir',
  },
  {
    emoji: '📊',
    title: 'Mirá tus gráficos',
    description: 'En la sección Gráficos vas a ver cómo se distribuyen tus gastos e ingresos por mes.',
    action: 'Listo, seguir',
  },
];

export default function OnboardingStepTutorial({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<TutorialMode>('choose');
  const [tutorialStep, setTutorialStep] = useState(0);

  function handleSkip() {
    Alert.alert(
      '¿Omitir el tutorial?',
      'Te vas a perder una introducción guiada a las funciones principales de Fiaka. ¿Estás seguro?',
      [
        { text: 'Volver al tutorial', style: 'cancel' },
        { text: 'Omitir de todas formas', style: 'destructive', onPress: onNext },
      ]
    );
  }

  function handleTutorialNext() {
    if (tutorialStep < TUTORIAL_STEPS.length - 1) {
      setTutorialStep((s) => s + 1);
    } else {
      onNext();
    }
  }

  const s = styles(colors);

  if (mode === 'choose') {
    return (
      <View style={s.container}>
        <Text style={s.emoji}>🎓</Text>
        <Text style={s.title}>Tutorial rápido</Text>
        <Text style={s.subtitle}>
          Te mostramos las funciones principales en menos de 2 minutos
        </Text>

        <View style={s.options}>
          <TouchableOpacity
            style={[s.optionCard, { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}
            onPress={() => setMode('interactive')}
          >
            <Text style={{ fontSize: 32 }}>🚀</Text>
            <View>
              <Text style={[Typography.headingSmall, { color: colors.primary }]}>
                Tutorial interactivo
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
                Te guío paso a paso haciendo acciones reales
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.optionCard, { borderColor: colors.border }]}
            onPress={() => {
              Alert.alert('Video explicativo', 'El video tutorial estará disponible pronto. Mientras tanto, probá el tutorial interactivo.');
            }}
          >
            <Text style={{ fontSize: 32 }}>🎬</Text>
            <View>
              <Text style={[Typography.headingSmall, { color: colors.textPrimary }]}>
                Ver video
              </Text>
              <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
                Mirá cómo funciona la app en un video corto
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={s.skipBtn} onPress={handleSkip}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
            Omitir tutorial
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.backBtn} onPress={onBack}>
          <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentStep = TUTORIAL_STEPS[tutorialStep];
  if (!currentStep) return null;

  return (
    <View style={s.container}>
      {/* Progreso del tutorial */}
      <View style={s.tutorialProgress}>
        {TUTORIAL_STEPS.map((_, i) => (
          <View
            key={i}
            style={[
              s.tutorialDot,
              { backgroundColor: i <= tutorialStep ? colors.primary : colors.border },
            ]}
          />
        ))}
      </View>

      <Text style={s.emoji}>{currentStep.emoji}</Text>
      <Text style={s.title}>{currentStep.title}</Text>
      <Text style={s.subtitle}>{currentStep.description}</Text>

      {/* Card de acción */}
      <View style={[s.actionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: Spacing[2] }]}>
          PASO {tutorialStep + 1} DE {TUTORIAL_STEPS.length}
        </Text>
        <Text style={[Typography.bodyMedium, { color: colors.textPrimary }]}>
          {currentStep.description}
        </Text>
      </View>

      <TouchableOpacity
        style={[s.actionBtn, { backgroundColor: colors.primary }]}
        onPress={handleTutorialNext}
      >
        <Text style={[Typography.headingSmall, { color: '#fff' }]}>
          {tutorialStep < TUTORIAL_STEPS.length - 1 ? currentStep.action : '¡Listo! Continuar'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.skipBtn} onPress={onNext}>
        <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>Saltar al siguiente paso</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, padding: Spacing[6], alignItems: 'center', justifyContent: 'center' },
    emoji: { fontSize: 52, marginBottom: Spacing[4] },
    title: { ...Typography.headingLarge, color: colors.textPrimary, textAlign: 'center', marginBottom: Spacing[2] },
    subtitle: { ...Typography.bodyMedium, color: colors.textSecondary, textAlign: 'center', marginBottom: Spacing[6] },
    options: { width: '100%', gap: Spacing[3], marginBottom: Spacing[4] },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing[3],
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      borderWidth: 1.5,
    },
    tutorialProgress: { flexDirection: 'row', gap: 8, marginBottom: Spacing[6] },
    tutorialDot: { width: 32, height: 6, borderRadius: 3 },
    actionCard: {
      width: '100%',
      padding: Spacing[4],
      borderRadius: BorderRadius.xl,
      borderWidth: 1,
      marginBottom: Spacing[4],
    },
    actionBtn: {
      width: '100%',
      padding: Spacing[4],
      borderRadius: BorderRadius.lg,
      alignItems: 'center',
      marginBottom: Spacing[3],
    },
    skipBtn: { padding: Spacing[3] },
    backBtn: { padding: Spacing[2] },
  });

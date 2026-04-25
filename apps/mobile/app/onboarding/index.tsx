import { useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';

import OnboardingStep1 from './step1';
import OnboardingStep2 from './step2';
import OnboardingStep3 from './step3';
import OnboardingStep4 from './step4';
import OnboardingStepTutorial from './step-tutorial';

const TOTAL_STEPS = 5;

export default function OnboardingScreen() {
  const [step, setStep] = useState(1);
  const { colors } = useTheme();
  const { setOnboardingComplete } = useAuthStore();

  function nextStep() {
    if (step < TOTAL_STEPS) setStep((s) => s + 1);
    else setOnboardingComplete(true);
  }

  function prevStep() {
    if (step > 1) setStep((s) => s - 1);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Barra de progreso */}
      <View style={styles.progressBar}>
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.progressDot,
              {
                backgroundColor: i < step ? colors.primary : colors.border,
                width: i + 1 === step ? 28 : 8,
              },
            ]}
          />
        ))}
      </View>

      {/* Paso 1: Perfil (nombre + foto) */}
      {step === 1 && <OnboardingStep1 onNext={nextStep} />}

      {/* Paso 2: Tutorial interactivo */}
      {step === 2 && <OnboardingStepTutorial onNext={nextStep} onBack={prevStep} />}

      {/* Paso 3: Hogar */}
      {step === 3 && <OnboardingStep2 onNext={nextStep} onBack={prevStep} />}

      {/* Paso 4: Moneda */}
      {step === 4 && <OnboardingStep3 onNext={nextStep} onBack={prevStep} />}

      {/* Paso 5: Notificaciones */}
      {step === 5 && <OnboardingStep4 onNext={nextStep} onBack={prevStep} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  progressBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 60,
    paddingBottom: 16,
  },
  progressDot: {
    height: 8,
    borderRadius: 4,
  },
});

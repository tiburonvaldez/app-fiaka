import { useState } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';

import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';

import OnboardingStep1 from './step1';
import OnboardingStep2 from './step2';
import OnboardingStep3 from './step3';
import OnboardingStep4 from './step4';

const { width } = Dimensions.get('window');

export default function OnboardingScreen() {
  const [step, setStep] = useState(1);
  const { colors } = useTheme();
  const { setOnboardingComplete } = useAuthStore();

  function nextStep() {
    if (step < 4) setStep((s) => s + 1);
    else setOnboardingComplete(true);
  }

  function prevStep() {
    if (step > 1) setStep((s) => s - 1);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.progressBar}>
        {[1, 2, 3, 4].map((s) => (
          <View
            key={s}
            style={[
              styles.progressDot,
              {
                backgroundColor: s <= step ? colors.primary : colors.border,
                width: s === step ? 24 : 8,
              },
            ]}
          />
        ))}
      </View>

      {step === 1 && <OnboardingStep1 onNext={nextStep} />}
      {step === 2 && <OnboardingStep2 onNext={nextStep} onBack={prevStep} />}
      {step === 3 && <OnboardingStep3 onNext={nextStep} onBack={prevStep} />}
      {step === 4 && <OnboardingStep4 onNext={nextStep} onBack={prevStep} />}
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

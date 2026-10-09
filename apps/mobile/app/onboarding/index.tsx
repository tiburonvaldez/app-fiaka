import { useCallback, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { supabase } from '@/src/services/supabase';
import { onboardingKey } from '@/src/hooks/useAuth';
import { useTheme } from '@/src/hooks/useTheme';
import { Spacing, Typography } from '@/src/theme';

import OnboardingStep1 from './step1';
import OnboardingStep2 from './step2';
import OnboardingStep4 from './step4';
import OnboardingStepTutorial from './step-tutorial';
import OnboardingStepCategorias from './step-categorias';
import OnboardingStepSaldos from './step-saldos';

// Sin paso de moneda: por ahora Fiaka funciona solo en pesos (los dólares
// van a venir en un paquete aparte), así que preguntarla confundía.
const TOTAL_STEPS = 6;

export default function OnboardingScreen() {
  const [step, setStep] = useState(1);
  const [pendingStep, setPendingStep] = useState(1);
  const { colors } = useTheme();
  const { user, setUser } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isAnimating = useRef(false);

  const opacity = useSharedValue(1);
  const translateX = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    flex: 1,
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  async function completeAndNavigate() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Persistir localmente PRIMERO — funciona aunque la DB falle o no haya red
    const userId = user?.id ?? (await supabase.auth.getSession()).data.session?.user?.id;
    if (userId) {
      await AsyncStorage.setItem(onboardingKey(userId), 'true');
    }

    useAuthStore.getState().setOnboardingDone(true);
    if (user) setUser({ ...user, onboarding_completado: true });
    router.replace('/(tabs)');

    // Sincronizar con DB en background (best effort)
    try {
      if (userId) await UserService.completeOnboarding(userId);
    } catch { /* sin conexión o columna no existe aún — AsyncStorage ya lo cubre */ }
  }

  async function skipAll() {
    await completeAndNavigate();
  }

  // Funciones definidas en el hilo JS para que runOnJS las llame correctamente
  const jsSetStep = useCallback((value: number) => { setStep(value); }, []);
  const jsSetPendingStep = useCallback((value: number) => { setPendingStep(value); }, []);
  const jsClearAnimating = useCallback(() => { isAnimating.current = false; }, []);

  function animateTo(newStep: number) {
    if (isAnimating.current) return;
    isAnimating.current = true;

    const direction = newStep > step ? 1 : -1;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    opacity.value = withTiming(0, { duration: 120 });
    translateX.value = withTiming(-direction * 24, { duration: 120 }, () => {
      translateX.value = direction * 24;
      runOnJS(jsSetPendingStep)(newStep);

      opacity.value = withTiming(1, { duration: 180 });
      translateX.value = withSpring(0, { damping: 20, stiffness: 200 }, () => {
        runOnJS(jsSetStep)(newStep);
        runOnJS(jsClearAnimating)();
      });
    });
  }

  async function nextStep() {
    if (step < TOTAL_STEPS) {
      animateTo(step + 1);
    } else {
      await completeAndNavigate();
    }
  }

  function prevStep() {
    if (step > 1) animateTo(step - 1);
  }

  const progressFill = ((pendingStep - 1) / (TOTAL_STEPS - 1)) * 100;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.progressContainer, { paddingTop: insets.top + Spacing[4] }]}>
        <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: colors.primary, width: `${progressFill}%` },
            ]}
          />
        </View>
        <View style={styles.dotsRow}>
          <View style={styles.sideBtn} />

          <View style={styles.dots}>
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    backgroundColor: i < pendingStep ? colors.primary : colors.border,
                    transform: [{ scale: i + 1 === pendingStep ? 1.3 : 1 }],
                  },
                ]}
              />
            ))}
          </View>

          <Pressable onPress={skipAll} style={styles.sideBtn} hitSlop={8}>
            <Text style={[Typography.bodySmall, { color: colors.textTertiary }]}>
              Saltar
            </Text>
          </Pressable>
        </View>
      </View>

      <Animated.View style={animatedStyle}>
        {pendingStep === 1 && <OnboardingStep1 onNext={nextStep} />}
        {pendingStep === 2 && <OnboardingStepTutorial onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 3 && <OnboardingStep2 onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 4 && <OnboardingStepCategorias onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 5 && <OnboardingStepSaldos onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 6 && <OnboardingStep4 onNext={nextStep} onBack={prevStep} />}
      </Animated.View>

      <View style={{ height: insets.bottom }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  progressContainer: {
    paddingHorizontal: Spacing[6],
    paddingBottom: Spacing[2],
    gap: Spacing[3],
  },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  sideBtn: { padding: Spacing[2], minWidth: 48 },
});

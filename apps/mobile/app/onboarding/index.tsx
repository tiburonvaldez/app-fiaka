import { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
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
import OnboardingStepSaldos from './step-saldos';
import OnboardingStepTarjeta from './step-tarjeta';
import { haptic } from '@/src/utils/haptics';

// Entrada corta (2026-12-06, prototipo aprobado): nombre → cuánto tenés →
// tarjeta → hogar. Sin recorrido de pantallas (lo reemplaza "Primeros pasos"
// en Inicio), sin categorías (vienen todas) y sin pedir avisos: se piden al
// cargar el primer movimiento. Sin paso de moneda: por ahora solo pesos.
const TOTAL_STEPS = 4;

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
    haptic.success();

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

  // Funciones definidas en el hilo JS para que runOnJS las llame correctamente
  const jsSetStep = useCallback((value: number) => { setStep(value); }, []);
  const jsSetPendingStep = useCallback((value: number) => { setPendingStep(value); }, []);
  const jsClearAnimating = useCallback(() => { isAnimating.current = false; }, []);

  function animateTo(newStep: number) {
    if (isAnimating.current) return;
    isAnimating.current = true;

    const direction = newStep > step ? 1 : -1;
    haptic.light();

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

  const progressFill = (pendingStep / TOTAL_STEPS) * 100;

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
        <Text style={[Typography.caption, styles.stepLabel, { color: colors.textSecondary }]}>
          PASO {pendingStep} DE {TOTAL_STEPS}
        </Text>
      </View>

      <Animated.View style={animatedStyle}>
        {pendingStep === 1 && <OnboardingStep1 onNext={nextStep} />}
        {pendingStep === 2 && <OnboardingStepSaldos onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 3 && <OnboardingStepTarjeta onNext={nextStep} onBack={prevStep} />}
        {pendingStep === 4 && <OnboardingStep2 onNext={nextStep} onBack={prevStep} />}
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
  stepLabel: { letterSpacing: 1.2, textAlign: 'center' },
});

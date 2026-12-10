import { useState } from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';

import { useAuthStore } from '@/src/stores/auth.store';
import { UserService } from '@/src/services/user.service';
import { supabase } from '@/src/services/supabase';
import { onboardingKey } from '@/src/hooks/useAuth';

import OnboardingStep1 from './step1';
import OnboardingStep2 from './step2';
import OnboardingStepSaldos from './step-saldos';
import OnboardingStepTarjeta from './step-tarjeta';
import { haptic } from '@/src/utils/haptics';

// Entrada corta (2026-12-06, prototipo aprobado): nombre → cuánto tenés →
// tarjeta → hogar. Sin recorrido de pantallas (lo reemplaza "Primeros pasos"
// en Inicio), sin categorías (vienen todas) y sin pedir avisos: se piden al
// cargar el primer movimiento. Sin paso de moneda: por ahora solo pesos.
// Cada paso dibuja su propio encabezado verde con la barra de progreso
// (entrada v3, 2026-12-10).
const TOTAL_STEPS = 4;

export default function OnboardingScreen() {
  const [step, setStep] = useState(1);
  const { user, setUser } = useAuthStore();
  const router = useRouter();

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

  function goTo(newStep: number) {
    haptic.light();
    setStep(newStep);
  }

  async function nextStep() {
    if (step < TOTAL_STEPS) goTo(step + 1);
    else await completeAndNavigate();
  }

  function prevStep() {
    if (step > 1) goTo(step - 1);
  }

  if (step === 1) return <OnboardingStep1 onNext={nextStep} />;
  if (step === 2) return <OnboardingStepSaldos onNext={nextStep} onBack={prevStep} />;
  if (step === 3) return <OnboardingStepTarjeta onNext={nextStep} onBack={prevStep} />;
  return <OnboardingStep2 onNext={nextStep} onBack={prevStep} />;
}

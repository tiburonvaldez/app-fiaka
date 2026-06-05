import { useEffect } from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useSegments } from 'expo-router';

import { UserService } from '@/src/services/user.service';
import { AuthService } from '@/src/services/auth.service';
import { HouseholdService } from '@/src/services/household.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import type { Household } from '@fiaka/shared';

export const onboardingKey = (userId: string) => `fiaka_onboarding_done_${userId}`;

async function loadHousehold(userId: string) {
  try {
    const data = await HouseholdService.getMyHousehold(userId);
    if (data?.households) {
      useHouseholdStore.getState().setCurrentHousehold(data.households as Household);
    }
  } catch { /* sin hogar o sin conexión */ }
}

export function useAuth() {
  const { session, user, isLoading, onboardingDone, setSession, setUser, setLoading } = useAuthStore();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    async function init() {
      try {
        const session = await AuthService.getSession();
        setSession(session);

        if (session?.user) {
          try {
            const profile = await UserService.getProfile(session.user.id);
            setUser(profile as Parameters<typeof setUser>[0]);
          } catch {
            setUser(null);
          }

          // Fuente de verdad local: si el usuario ya completó el onboarding alguna vez
          // en este dispositivo, no lo mandamos de vuelta aunque el perfil falle.
          const localDone = await AsyncStorage.getItem(onboardingKey(session.user.id));
          if (localDone === 'true') {
            useAuthStore.getState().setOnboardingDone(true);
          }

          loadHousehold(session.user.id);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }

    init();

    const { data: { subscription } } = AuthService.onAuthStateChange(async (event, session) => {
      setSession(session);

      if (!session?.user) {
        setUser(null);
        useHouseholdStore.getState().setCurrentHousehold(null);
        return;
      }

      // INITIAL_SESSION: init() ya cargó perfil y hogar en startup — no duplicar.
      // TOKEN_REFRESHED: solo renueva el JWT, no hay cambios de datos que recargar.
      if (event !== 'SIGNED_IN' && event !== 'USER_UPDATED') return;

      try {
        const profile = await UserService.getProfile(session.user.id);
        setUser(profile as Parameters<typeof setUser>[0]);
      } catch {
        setUser(null);
      }
      loadHousehold(session.user.id);
    });

    return () => subscription.unsubscribe();
  }, [setSession, setUser, setLoading]);

  useEffect(() => {
    if (isLoading) return;

    const { isRegistering, isResettingPassword } = useAuthStore.getState();
    if (isRegistering) return;
    if (isResettingPassword) return;

    const inAuthGroup = segments[0] === '(auth)' || segments[0] === 'auth';
    const inOnboarding = segments[0] === 'onboarding';
    const completado = user?.onboarding_completado || onboardingDone;

    if (inOnboarding) {
      if (completado) router.replace('/(tabs)');
      return;
    }

    if (!session) {
      if (!inAuthGroup) router.replace('/(auth)/login');
      return;
    }

    if (inAuthGroup) {
      if (completado) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
      return;
    }

    if (!completado) {
      router.replace('/onboarding');
    }
  }, [session, user, isLoading, onboardingDone, segments, router]);

  return { session, user, isLoading };
}

import { useEffect, useRef } from 'react';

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
  // Tracks whether the navigation guard has run for the first time after app load.
  // On web, Expo Router restores the last URL (e.g. /(auth)/forgot-password).
  // We use this flag to redirect non-entry auth screens back to login on cold start.
  const isFirstRun = useRef(true);

  useEffect(() => {
    async function init() {
      try {
        const session = await AuthService.getSession();
        setSession(session);

        if (session?.user) {
          let profileFetchFailed = false;
          try {
            const profile = await UserService.getProfile(session.user.id);
            setUser(profile as Parameters<typeof setUser>[0]);
          } catch {
            setUser(null);
            profileFetchFailed = true;
          }

          // El local solo es un respaldo cuando el perfil no se pudo cargar (sin
          // conexión, etc). Si el perfil se cargó bien, el servidor manda siempre —
          // de lo contrario un flag local viejo puede tapar para siempre un
          // onboarding_completado=false real del servidor.
          if (profileFetchFailed) {
            const localDone = await AsyncStorage.getItem(onboardingKey(session.user.id));
            if (localDone === 'true') {
              useAuthStore.getState().setOnboardingDone(true);
            }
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

      // Frena el guard de navegación mientras se resuelve el perfil: sin esto,
      // el efecto de abajo corre con user=null (todavía no llegó) e interpreta
      // que el onboarding no está hecho, mandando a /onboarding por un instante
      // hasta que el perfil real llega y corrige el rumbo — el "flash" de
      // onboarding al loguearse.
      setLoading(true);
      const userId = session.user.id;
      // NUNCA esperar llamadas a Supabase dentro de este callback: supabase-js lo
      // ejecuta con el lock de auth tomado (por ejemplo durante
      // exchangeCodeForSession del login con Google) y getProfile necesita ese
      // mismo lock para leer la sesión → deadlock y la app queda en el loader
      // para siempre. setTimeout lo corre después de que se libera el lock.
      setTimeout(async () => {
        try {
          const profile = await UserService.getProfile(userId);
          setUser(profile as Parameters<typeof setUser>[0]);
        } catch {
          setUser(null);
        } finally {
          setLoading(false);
        }
        loadHousehold(userId);
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, [setSession, setUser, setLoading]);

  useEffect(() => {
    if (isLoading) return;

    const { isRegistering, isResettingPassword } = useAuthStore.getState();
    if (isRegistering) return;
    if (isResettingPassword) return;

    // Cold-start guard: on first run after app load, ensure we always start
    // from welcome, not from a sub-auth route the browser URL may have cached.
    if (isFirstRun.current) {
      isFirstRun.current = false;
      const screen = segments[1] as string | undefined;
      const inAuthGroupNow = segments[0] === '(auth)' || segments[0] === 'auth';
      const isEntryScreen = screen === 'welcome' || screen === 'login' || screen === 'register';
      if (!session && inAuthGroupNow && !isEntryScreen && screen) {
        router.replace('/(auth)/welcome');
        return;
      }
    }

    const inAuthGroup = segments[0] === '(auth)' || segments[0] === 'auth';
    const inOnboarding = segments[0] === 'onboarding';
    const completado = user?.onboarding_completado || onboardingDone;

    if (inOnboarding) {
      if (completado) router.replace('/(tabs)');
      return;
    }

    if (!session) {
      if (!inAuthGroup) router.replace('/(auth)/welcome');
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

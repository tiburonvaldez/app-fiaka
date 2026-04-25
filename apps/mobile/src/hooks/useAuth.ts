import { useEffect } from 'react';

import { useRouter, useSegments } from 'expo-router';

import { UserService } from '@/src/services/user.service';
import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';

export function useAuth() {
  const { session, user, isLoading, setSession, setUser, setLoading } = useAuthStore();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    AuthService.getSession().then((session) => {
      setSession(session);
      setLoading(false);
    }).catch(() => setLoading(false));

    const { data: { subscription } } = AuthService.onAuthStateChange(async (event, session) => {
      setSession(session);

      if (session?.user) {
        try {
          const profile = await UserService.getProfile(session.user.id);
          setUser(profile as Parameters<typeof setUser>[0]);
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [setSession, setUser, setLoading]);

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && !user && !inOnboarding) {
      router.replace('/onboarding');
    } else if (session && user && (inAuthGroup || inOnboarding)) {
      router.replace('/(tabs)');
    }
  }, [session, user, isLoading, segments, router]);

  return { session, user, isLoading };
}

import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import type { User } from '@fiaka/shared';

type AuthState = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isRegistering: boolean;
  isResettingPassword: boolean;
  registrationSuccess: boolean;
  onboardingDone: boolean;
  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  setIsRegistering: (v: boolean) => void;
  setIsResettingPassword: (v: boolean) => void;
  setRegistrationSuccess: (v: boolean) => void;
  setOnboardingDone: (v: boolean) => void;
  reset: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  isLoading: true,
  isRegistering: false,
  isResettingPassword: false,
  registrationSuccess: false,
  onboardingDone: false,
  setSession: (session) => set({ session }),
  setUser: (user) => set({ user }),
  setLoading: (isLoading) => set({ isLoading }),
  setIsRegistering: (isRegistering) => set({ isRegistering }),
  setIsResettingPassword: (isResettingPassword) => set({ isResettingPassword }),
  setRegistrationSuccess: (registrationSuccess) => set({ registrationSuccess }),
  setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
  reset: () => set({ session: null, user: null, isLoading: false, onboardingDone: false, isResettingPassword: false, isRegistering: false, registrationSuccess: false }),
}));

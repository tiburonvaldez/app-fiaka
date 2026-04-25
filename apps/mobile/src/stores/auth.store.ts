import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import type { User } from '@fiaka/shared';

type AuthState = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isOnboardingComplete: boolean;
  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  setOnboardingComplete: (complete: boolean) => void;
  reset: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  isLoading: true,
  isOnboardingComplete: false,
  setSession: (session) => set({ session }),
  setUser: (user) => set({ user }),
  setLoading: (isLoading) => set({ isLoading }),
  setOnboardingComplete: (isOnboardingComplete) => set({ isOnboardingComplete }),
  reset: () => set({ session: null, user: null, isLoading: false, isOnboardingComplete: false }),
}));

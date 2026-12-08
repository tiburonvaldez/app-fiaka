import { useCallback, useEffect } from 'react';

import { router } from 'expo-router';
import { create } from 'zustand';

import { historyStart, PLANS, planHas, planLimit, type PlanFeature, type PlanLimit } from '@fiaka/shared';

import { PlanService, type MyPlan } from '@/src/services/plan.service';
import { useAuthStore } from '@/src/stores/auth.store';

type PlanStore = {
  plan: MyPlan | null;
  userId: string | null;
  set: (plan: MyPlan | null, userId: string | null) => void;
};

const usePlanStore = create<PlanStore>((set) => ({
  plan: null,
  userId: null,
  set: (plan, userId) => set({ plan, userId }),
}));

let inFlight: Promise<void> | null = null;

export async function refreshPlan(): Promise<void> {
  const userId = useAuthStore.getState().user?.id ?? null;
  if (!userId) return usePlanStore.getState().set(null, null);
  inFlight ??= PlanService.getMyPlan()
    .then((p) => usePlanStore.getState().set(p, userId))
    .catch(() => { /* sin red o sin la migración: se queda con lo que había */ })
    .finally(() => { inFlight = null; });
  return inFlight;
}

export function setPlan(plan: MyPlan): void {
  usePlanStore.getState().set(plan, useAuthStore.getState().user?.id ?? null);
}

/** "Prueba de Pareja · 5 días", "Fundador", "Premium", "Gratis". */
export function planLabel(plan: MyPlan | null): string {
  if (!plan) return '';
  if (plan.fundador) return 'Fundador';
  const nombre = PLANS[plan.plan].nombre;
  return plan.enPrueba ? `Prueba de ${nombre} · ${plan.diasPrueba} ${plan.diasPrueba === 1 ? 'día' : 'días'}` : nombre;
}

/** Por qué se abre Planes: un límite de Gratis alcanzado o una función paga. */
export type PlanReason = PlanLimit | 'personas' | Extract<PlanFeature, 'informes' | 'ia' | 'hogar'>;

/** Abre la pantalla de Planes (opcional: en qué página y por qué). */
export function openPlans(opts?: { pagina?: number; motivo?: PlanReason }): void {
  const params: Record<string, string> = {};
  if (opts?.pagina != null) params.pagina = String(opts.pagina);
  if (opts?.motivo) params.motivo = opts.motivo;
  router.push({ pathname: '/planes', params });
}

/**
 * Qué puede hacer el usuario según su plan. Mientras no se sabe el plan (o si
 * la RPC falla) NO se bloquea nada: un corte de red no tiene que dejar a
 * nadie sin anotar un gasto. El que hace cumplir los límites es el servidor.
 */
export function usePlan() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const plan = usePlanStore((s) => (s.userId === userId ? s.plan : null));

  useEffect(() => {
    if (userId && !plan) refreshPlan();
  }, [userId, plan]);

  const can = useCallback((feature: PlanFeature) => !plan || planHas(plan.plan, feature), [plan]);
  const limit = useCallback((name: PlanLimit) => (plan ? planLimit(plan.plan, name) : Infinity), [plan]);

  /** Desde qué fecha se muestra el historial (null = todo). */
  const historyFrom = useCallback(() => (plan ? historyStart(plan.plan) : null), [plan]);

  return { plan, loaded: !!plan, can, limit, historyFrom, refresh: refreshPlan };
}

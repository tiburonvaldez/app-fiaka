import type { PlanLimit } from '@fiaka/shared';

import { openPlans } from '@/src/hooks/usePlan';

const LIMITS: readonly PlanLimit[] = ['movimientos_mes', 'gastos_fijos', 'topes', 'historial_meses'];

/**
 * Si el error es un límite de Gratis ('plan_limit:<nombre>', lo tira la base)
 * abre Planes con el mensaje de ese límite y devuelve true. Si no, false y el
 * que llamó muestra su error de siempre.
 */
export function handlePlanLimitError(err: unknown): boolean {
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err ?? '');
  const name = LIMITS.find((l) => msg.includes(`plan_limit:${l}`));
  if (!name) return false;
  openPlans({ motivo: name });
  return true;
}

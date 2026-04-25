import type { BudgetWithProgress } from '../types';

export const BUDGET_WARNING_THRESHOLD = 0.8;
export const BUDGET_EXCEEDED_THRESHOLD = 1.0;

export function calculateBudgetProgress(
  montoLimite: number,
  gastado: number
): Pick<BudgetWithProgress, 'gastado' | 'porcentaje'> {
  if (montoLimite <= 0) throw new Error('El límite del presupuesto debe ser mayor a cero');

  const porcentaje = Math.round((gastado / montoLimite) * 100 * 100) / 100;
  return { gastado, porcentaje };
}

export function isBudgetWarning(porcentaje: number): boolean {
  return porcentaje >= BUDGET_WARNING_THRESHOLD * 100 && porcentaje < BUDGET_EXCEEDED_THRESHOLD * 100;
}

export function isBudgetExceeded(porcentaje: number): boolean {
  return porcentaje >= BUDGET_EXCEEDED_THRESHOLD * 100;
}

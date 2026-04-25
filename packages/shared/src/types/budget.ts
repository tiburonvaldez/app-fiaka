export type BudgetPeriod = 'mensual';

export type Budget = {
  id: string;
  household_id: string | null;
  user_id: string | null;
  category_id: string;
  monto_limite: number;
  periodo: BudgetPeriod;
  activo: boolean;
  created_at: string;
};

export type BudgetWithProgress = Budget & {
  gastado: number;
  porcentaje: number;
};

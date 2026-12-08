/**
 * Planes de Fiaka: ÚNICA fuente de verdad de precios, personas, funciones y
 * límites. La pantalla de Planes, usePlan() y los textos de los límites leen
 * de acá. Los mismos números están repetidos en la migración
 * `20261207000001_plans.sql` (la base no puede importar TS): si cambiás un
 * límite, cambialo en los dos lados.
 */

export type PlanId = 'gratis' | 'premium' | 'pareja' | 'familia';
export type PaidPlanId = Exclude<PlanId, 'gratis'>;
export type BillingPeriod = 'mensual' | 'anual';

export type PlanFeature =
  | 'whatsapp'
  | 'informes'
  | 'mail'
  | 'ia'
  | 'sin_limites'
  | 'sin_publicidad'
  | 'hogar'; // gastos compartidos, saldar cuentas y topes de la casa

export type PlanLimit = 'movimientos_mes' | 'gastos_fijos' | 'topes' | 'historial_meses';

export type PlanDef = {
  id: PlanId;
  nombre: string;
  /** Precio final en pesos con IVA. */
  precioMensual: number;
  precioAnual: number;
  personas: number;
  color: string;
  pitch: string;
  features: readonly PlanFeature[];
};

const PREMIUM_FEATURES: readonly PlanFeature[] = ['whatsapp', 'informes', 'mail', 'ia', 'sin_limites', 'sin_publicidad'];
const HOGAR_FEATURES: readonly PlanFeature[] = [...PREMIUM_FEATURES, 'hogar'];

export const PLANS: Record<PlanId, PlanDef> = {
  gratis: {
    id: 'gratis',
    nombre: 'Gratis',
    precioMensual: 0,
    precioAnual: 0,
    personas: 1,
    color: '#E3F1E8',
    pitch: 'Para probar el hábito de anotar, con lo justo.',
    features: [],
  },
  premium: {
    id: 'premium',
    nombre: 'Premium',
    precioMensual: 2990,
    precioAnual: 29900,
    personas: 1,
    color: '#A8D5BA',
    pitch: 'Todo fiaka para vos, sin límites.',
    features: PREMIUM_FEATURES,
  },
  pareja: {
    id: 'pareja',
    nombre: 'Pareja',
    precioMensual: 4490,
    precioAnual: 44900,
    personas: 2,
    color: '#F6CF8A',
    pitch: 'Todo Premium para los dos, y la plata de la casa en un lugar.',
    features: HOGAR_FEATURES,
  },
  familia: {
    id: 'familia',
    nombre: 'Familia',
    precioMensual: 6490,
    precioAnual: 64900,
    personas: 5,
    color: '#E8A33C',
    pitch: 'Lo mismo que Pareja, para toda la casa: hasta 5 personas.',
    features: HOGAR_FEATURES,
  },
};

export const PLAN_ORDER: readonly PlanId[] = ['gratis', 'premium', 'pareja', 'familia'];
export const PAID_PLANS: readonly PaidPlanId[] = ['premium', 'pareja', 'familia'];

/** Límites del plan Gratis. Los pagos (y la prueba) no tienen límite. */
export const GRATIS_LIMITS: Record<PlanLimit, number> = {
  movimientos_mes: 40,
  gastos_fijos: 3,
  topes: 1,
  historial_meses: 3,
};

export const TRIAL_DAYS = 14;
/** Día de la prueba en que avisamos que termina (bottom sheet + notificación). */
export const TRIAL_WARNING_DAY = 12;
/** "Ahorrás 17%": 12 meses de precio mensual contra el anual (2 meses gratis). */
export const YEARLY_SAVING_PERCENT = Math.round((1 - PLANS.premium.precioAnual / (PLANS.premium.precioMensual * 12)) * 100);

export function planHas(plan: PlanId, feature: PlanFeature): boolean {
  return PLANS[plan].features.includes(feature);
}

/** Límite del plan; `Infinity` si no tiene. */
export function planLimit(plan: PlanId, limit: PlanLimit): number {
  return plan === 'gratis' ? GRATIS_LIMITS[limit] : Infinity;
}

/**
 * Primer día visible del historial ('YYYY-MM-DD'), o null si ve todo.
 * Gratis: el mes actual y los 2 anteriores. Lo viejo queda guardado, solo no se muestra.
 */
export function historyStart(plan: PlanId, now: Date = new Date()): string | null {
  const meses = planLimit(plan, 'historial_meses');
  if (!Number.isFinite(meses)) return null;
  const d = new Date(now.getFullYear(), now.getMonth() - (meses - 1), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** 1 persona → Premium, 2 → Pareja, 3 a 5 → Familia. */
export function recommendPlan(personas: number): PaidPlanId {
  if (personas <= 1) return 'premium';
  if (personas === 2) return 'pareja';
  return 'familia';
}

/** "$ 2.990" con espacio duro, para que el signo nunca quede solo en un renglón. */
export function formatPlanPrice(amount: number): string {
  const n = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `$ ${n}`;
}

export type PlanState = {
  plan: PlanId;
  /** true mientras dura la prueba de 14 días. */
  enPrueba: boolean;
  pruebaFin: string | null;
  /** Días que le quedan a la prueba (0 si no hay prueba activa). */
  diasPrueba: number;
};

/**
 * Lo que devuelve la RPC `get_my_plan` → estado listo para usar. La base ya
 * resuelve prueba vencida → Gratis; acá solo se recalculan los días que
 * quedan con el reloj del teléfono.
 */
export function toPlanState(
  raw: { plan: string; en_prueba: boolean; prueba_fin: string | null },
  now: Date = new Date(),
): PlanState {
  const plan = (PLAN_ORDER as readonly string[]).includes(raw.plan) ? (raw.plan as PlanId) : 'gratis';
  const fin = raw.prueba_fin ? new Date(raw.prueba_fin) : null;
  const vigente = raw.en_prueba && !!fin && fin.getTime() > now.getTime();
  return {
    plan: raw.en_prueba && !vigente ? 'gratis' : plan,
    enPrueba: vigente,
    pruebaFin: raw.prueba_fin,
    diasPrueba: vigente ? Math.ceil((fin!.getTime() - now.getTime()) / 86_400_000) : 0,
  };
}

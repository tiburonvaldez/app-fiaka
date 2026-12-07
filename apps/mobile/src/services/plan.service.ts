import { Platform } from 'react-native';

import * as Notifications from 'expo-notifications';

import { TRIAL_DAYS, TRIAL_WARNING_DAY, toPlanState, type BillingPeriod, type PaidPlanId, type PlanState } from '@fiaka/shared';

import { NotificationService } from './notification.service';
import { supabase } from './supabase';

const TRIAL_NOTIFICATION_ID = 'fiaka-trial-day-12';

type RawPlan = { plan: string; en_prueba: boolean; prueba_fin: string | null; prueba_usada: boolean; fundador: boolean };

export type MyPlan = PlanState & { pruebaUsada: boolean; fundador: boolean };

function parse(data: unknown): MyPlan {
  const raw = data as RawPlan;
  return { ...toPlanState(raw), pruebaUsada: !!raw.prueba_usada, fundador: !!raw.fundador };
}

/** Avisa el día 12 de la prueba, a las 10. Local: no hay servidor de push. */
async function scheduleTrialWarning(pruebaFin: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const at = new Date(pruebaFin);
  at.setDate(at.getDate() - (TRIAL_DAYS - TRIAL_WARNING_DAY));
  at.setHours(10, 0, 0, 0);
  if (at.getTime() <= Date.now()) return;
  if (!(await NotificationService.requestPermissions())) return;
  await NotificationService.cancelByIdentifier(TRIAL_NOTIFICATION_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: TRIAL_NOTIFICATION_ID,
    content: {
      title: 'Tu prueba termina en 2 días',
      body: 'Elegí con qué plan seguís. Si no elegís nada, volvés a Gratis y no se borra nada.',
      data: { route: '/planes?pagina=6' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
}

export const PlanService = {
  async getMyPlan(): Promise<MyPlan> {
    const { data, error } = await supabase.rpc('get_my_plan');
    if (error) throw error;
    return parse(data);
  },

  /** "Probar X": 14 días con todo, sin tarjeta. Error 'trial_used' si ya la usó. */
  async startTrial(plan: PaidPlanId): Promise<MyPlan> {
    const { data, error } = await supabase.rpc('start_trial', { p_plan: plan });
    if (error) throw error;
    const result = parse(data);
    if (result.pruebaFin) scheduleTrialWarning(result.pruebaFin).catch(() => {});
    // TODO(mail): el aviso por mail del día 12 sale del servidor (ver la migración 20261207000001_plans.sql).
    return result;
  },

  /**
   * TODO(cobro): acá va Mercado Pago Suscripciones (preapproval) en la web de
   * Fiaka. Hoy no cobra nada: la app nunca activa un plan pago por su cuenta.
   */
  async subscribe(_plan: PaidPlanId, _periodo: BillingPeriod): Promise<'pendiente'> {
    return 'pendiente';
  },
};

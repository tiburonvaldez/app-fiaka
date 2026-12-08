import { describe, it, expect } from 'vitest';

import {
  formatPlanPrice,
  historyStart,
  planHas,
  planLimit,
  recommendPlan,
  toPlanState,
  YEARLY_SAVING_PERCENT,
} from '../constants/plans';

describe('planes', () => {
  it('Gratis ve el mes actual y los 2 anteriores; los planes pagos, todo', () => {
    expect(historyStart('gratis', new Date(2026, 11, 8))).toBe('2026-10-01');
    expect(historyStart('gratis', new Date(2026, 1, 15))).toBe('2025-12-01');
    expect(historyStart('premium', new Date(2026, 11, 8))).toBeNull();
  });

  it('recomienda según cuántos son en casa', () => {
    expect(recommendPlan(1)).toBe('premium');
    expect(recommendPlan(2)).toBe('pareja');
    expect(recommendPlan(3)).toBe('familia');
    expect(recommendPlan(5)).toBe('familia');
  });

  it('formatea con punto de miles y espacio duro', () => {
    expect(formatPlanPrice(2990)).toBe('$ 2.990');
    expect(formatPlanPrice(64900)).toBe('$ 64.900');
    expect(formatPlanPrice(0)).toBe('$ 0');
  });

  it('el anual ahorra 17%', () => {
    expect(YEARLY_SAVING_PERCENT).toBe(17);
  });

  it('Gratis tiene límites y nada premium; los pagos no', () => {
    expect(planLimit('gratis', 'movimientos_mes')).toBe(40);
    expect(planLimit('premium', 'movimientos_mes')).toBe(Infinity);
    expect(planHas('gratis', 'informes')).toBe(false);
    expect(planHas('premium', 'hogar')).toBe(false);
    expect(planHas('pareja', 'hogar')).toBe(true);
  });

  it('prueba vigente cuenta días; vencida vuelve a Gratis', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    const vigente = toPlanState({ plan: 'pareja', en_prueba: true, prueba_fin: '2026-12-09T12:00:00Z' }, now);
    expect(vigente).toMatchObject({ plan: 'pareja', enPrueba: true, diasPrueba: 2 });
    const vencida = toPlanState({ plan: 'pareja', en_prueba: true, prueba_fin: '2026-12-06T12:00:00Z' }, now);
    expect(vencida).toMatchObject({ plan: 'gratis', enPrueba: false, diasPrueba: 0 });
    expect(toPlanState({ plan: 'raro', en_prueba: false, prueba_fin: null }, now).plan).toBe('gratis');
  });
});

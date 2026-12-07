import { describe, it, expect, vi, beforeEach } from 'vitest';

// Solo la lógica propia de los avisos: los servicios de datos, el
// almacenamiento y el módulo nativo de notificaciones se reemplazan.
const { budgets, balances } = vi.hoisted(() => ({
  budgets: { own: [] as unknown[] },
  balances: { rows: [] as unknown[] },
}));

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-notifications', () => ({}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn().mockResolvedValue(null), setItem: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../services/notification.service', () => ({ NotificationService: {} }));
vi.mock('../services/weeklyReport.service', () => ({ WeeklyReportService: {} }));
vi.mock('../services/budget.service', () => ({
  BudgetService: { getForUser: async () => budgets.own, getForHousehold: async () => [] },
}));
vi.mock('../services/accounts.service', () => ({ AccountsService: { getBalances: async () => balances.rows } }));
vi.mock('../services/recurring.service', () => ({
  RecurringService: { ensureOccurrencesForCurrentPeriod: async () => {}, getPendingOccurrences: async () => [] },
}));

import { AlertsService, occurrenceDate } from '../services/alerts.service';

const user = { id: 'u1', notificaciones_config: {} } as never;
const budget = (id: string, porcentaje: number) => ({
  id, porcentaje, household_id: null, gastado: porcentaje, monto_limite: 100, category: { nombre: id },
});

describe('occurrenceDate', () => {
  it('recorta el día al largo del mes', () => {
    expect(occurrenceDate({ periodo: '2027-02-01', template: { dia_del_mes: 31 } }).getDate()).toBe(28);
    expect(occurrenceDate({ periodo: '2026-10-01', template: { dia_del_mes: 15 } }).getDate()).toBe(15);
  });
});

describe('AlertsService.getFeed', () => {
  beforeEach(() => { budgets.own = []; balances.rows = []; });

  it('avisa presupuestos al 80% y al 100%, primero los superados, con el mes en la clave', async () => {
    budgets.own = [budget('Super', 85), budget('Nafta', 120), budget('Ropa', 40)];
    const items = await AlertsService.getFeed(user, null);
    expect(items.map((i) => i.title)).toEqual([
      'Te pasaste del presupuesto de Nafta',
      'Cerca del límite en Super',
    ]);
    expect(items[0]!.key).toMatch(/^b100-Nafta-\d{4}-\d{2}$/);
  });

  it('respeta las preferencias de Perfil', async () => {
    budgets.own = [budget('Super', 85)];
    const items = await AlertsService.getFeed({ id: 'u1', notificaciones_config: { presupuesto_80: false } } as never, null);
    expect(items).toEqual([]);
  });

  it('muestra solo las tarjetas que vencen en 7 días o menos', async () => {
    const ymd = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    balances.rows = [
      { tipo: 'credito', payment_method_id: 'c1', nombre: 'Visa', proximo_vencimiento: ymd(1), a_pagar_proximo: 5000 },
      { tipo: 'credito', payment_method_id: 'c2', nombre: 'Master', proximo_vencimiento: ymd(20), a_pagar_proximo: 5000 },
      { tipo: 'credito', payment_method_id: 'c3', nombre: 'Amex', proximo_vencimiento: ymd(2), a_pagar_proximo: 0 },
    ];
    const items = await AlertsService.getFeed(user, null);
    expect(items.map((i) => i.title)).toEqual(['Vence Visa mañana']);
  });
});

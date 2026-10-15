import { describe, it, expect, vi, beforeEach } from 'vitest';

// Solo la lógica de pendientes: los servicios de datos y el almacenamiento se reemplazan.
const { data, storage } = vi.hoisted(() => ({
  data: { occ: [] as unknown[], balances: [] as unknown[], settles: [] as unknown[], joins: [] as unknown[] },
  storage: new Map<string, string>(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => storage.get(k) ?? null,
    setItem: async (k: string, v: string) => { storage.set(k, v); },
  },
}));
vi.mock('../services/alerts.service', () => ({
  occurrenceDate: (o: { periodo: string; template: { dia_del_mes: number } }) => {
    const [y, m] = o.periodo.split('-').map(Number) as [number, number];
    return new Date(y, m - 1, Math.min(o.template.dia_del_mes, new Date(y, m, 0).getDate()));
  },
}));
vi.mock('../services/recurring.service', () => ({
  RecurringService: {
    ensureOccurrencesForCurrentPeriod: async () => {},
    getPendingOccurrences: async (u: string | null) => (u ? data.occ : []),
  },
}));
vi.mock('../services/accounts.service', () => ({ AccountsService: { getBalances: async () => data.balances } }));
vi.mock('../services/household.service', () => ({
  HouseholdService: {
    getPendingSettlements: async () => data.settles,
    getMembers: async () => [{ user_id: 'ana', users: { nombre: 'Ana Pérez' } }],
    getPendingMembers: async () => data.joins,
  },
}));

import { PendingService } from '../services/pending.service';

const ymd = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};
const periodo = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
const occ = (id: string, d: Date, variable = false) => ({
  id, periodo: periodo(d),
  template: { descripcion: id, dia_del_mes: d.getDate(), monto: 1000, monto_variable: variable, categories: null },
});

const user = { id: 'me' } as never;
const household = { id: 'hh', nombre: 'Familia', admin_user_id: 'me' } as never;

describe('PendingService', () => {
  beforeEach(() => {
    storage.clear();
    const today = ymd(0);
    const tomorrowSameMonth = today.getDate() < new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() ? ymd(1) : null;
    data.occ = [occ('luz', today, true), ...(tomorrowSameMonth ? [occ('netflix', tomorrowSameMonth)] : [])];
    data.balances = [
      { tipo: 'credito', payment_method_id: 'visa', nombre: 'Visa', proximo_vencimiento: ymdStr(1), a_pagar_proximo: 5000 },
      { tipo: 'credito', payment_method_id: 'master', nombre: 'Master', proximo_vencimiento: ymdStr(10), a_pagar_proximo: 5000 },
      { tipo: 'efectivo', payment_method_id: 'efe', nombre: 'Efectivo', proximo_vencimiento: null, a_pagar_proximo: null },
    ];
    data.settles = [{ id: 's1', monto: 19750, from_user_id: 'ana', to_user_id: 'me', from_payment_method_id: 'x', to_payment_method_id: null }];
    data.joins = [{ user_id: 'tomas', users: { nombre: 'Tomás' } }];
  });

  it('ordena por urgencia: tarjeta, recurrente que vence, saldo, solicitud y al final lo que todavía no vence', async () => {
    const items = await PendingService.load(user, household);
    const keys = items.map((i) => i.key);
    expect(keys[0]).toMatch(/^card-visa-/);
    expect(keys.slice(1, 4)).toEqual(['rec-luz', 'settle-s1', 'join-hh-tomas']);
    expect(keys.some((k) => k.startsWith('card-master'))).toBe(false); // vence en 10 días: todavía no
    expect(items.find((i) => i.key === 'settle-s1')?.title).toBe('Ana te pagó $ 19.750,00');
  });

  it('el bloque salta solo con pendientes nuevos que ya llegaron, y no repite los mostrados', async () => {
    const items = await PendingService.load(user, household);
    const fresh = await PendingService.getNew(items);
    expect(fresh.map((i) => i.key)).not.toContain('rec-netflix');
    expect(fresh.length).toBe(4);

    await PendingService.markShown(fresh, items);
    expect(await PendingService.getNew(items)).toEqual([]);

    data.settles = [...data.settles, { id: 's2', monto: 100, from_user_id: 'ana', to_user_id: 'me', from_payment_method_id: 'x', to_payment_method_id: null }];
    const again = await PendingService.load(user, household);
    expect((await PendingService.getNew(again)).map((i) => i.key)).toEqual(['settle-s2']);
  });
});

function ymdStr(days: number) {
  const d = ymd(days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

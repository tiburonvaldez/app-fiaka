import { describe, it, expect, vi, beforeEach } from 'vitest';

// Cada tabla responde lo que diga `db`; cualquier filtro encadenado devuelve la misma consulta.
const { db } = vi.hoisted(() => ({
  db: {} as Record<string, { data?: unknown[]; count?: number }>,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn().mockResolvedValue(null), setItem: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../services/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const res = { data: db[table]?.data ?? [], count: db[table]?.count ?? 0, error: null };
      const q: Record<string, unknown> = { then: (ok: (r: typeof res) => unknown) => Promise.resolve(res).then(ok) };
      for (const m of ['select', 'eq', 'is', 'or']) q[m] = () => q;
      return q;
    },
  },
}));

import { FirstStepsService } from '../services/firstSteps.service';

describe('FirstStepsService.getProgress', () => {
  beforeEach(() => { for (const k of Object.keys(db)) delete db[k]; });

  it('usuario recién creado: nada hecho y abre su Efectivo para cargar el saldo', async () => {
    db.payment_methods = { data: [
      { id: 'deb', tipo: 'debito', saldo_inicial: 0 },
      { id: 'efe', tipo: 'efectivo', saldo_inicial: 0 },
    ] };
    const p = await FirstStepsService.getProgress('u1', null);
    expect(p).toEqual({ saldo: false, gasto: false, presupuesto: false, hogar: false, cashAccountId: 'efe' });
  });

  it('la deuda inicial de una tarjeta no cuenta como saldo cargado', async () => {
    db.payment_methods = { data: [{ id: 'visa', tipo: 'credito', saldo_inicial: 5000 }] };
    const p = await FirstStepsService.getProgress('u1', null);
    expect(p.saldo).toBe(false);
    expect(p.cashAccountId).toBeNull();
  });

  it('un ajuste de saldo, un movimiento, un presupuesto y un hogar completan todo', async () => {
    db.payment_methods = { data: [{ id: 'efe', tipo: 'efectivo', saldo_inicial: 0 }] };
    db.balance_adjustments = { count: 1 };
    db.transactions = { count: 3 };
    db.budgets = { count: 1 };
    const p = await FirstStepsService.getProgress('u1', 'h1');
    expect([p.saldo, p.gasto, p.presupuesto, p.hogar]).toEqual([true, true, true, true]);
  });
});

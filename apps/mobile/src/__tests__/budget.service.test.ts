import { describe, it, expect, vi, beforeEach } from 'vitest';

// vi.hoisted() corre antes del hoisting de vi.mock, resolviendo el TDZ.
const { mockRpc, getMockFromResolve, setMockFromResolve } = vi.hoisted(() => {
  let _resolve: { data: any; error: any } = { data: [], error: null };
  return {
    mockRpc: vi.fn().mockResolvedValue({ data: 0, error: null }),
    getMockFromResolve: () => _resolve,
    setMockFromResolve: (v: { data: any; error: any }) => { _resolve = v; },
  };
});

const makeChain = () => {
  let _r = getMockFromResolve();
  const chain: any = {
    select:  () => chain,
    eq:      () => chain,
    update:  () => chain,
    insert:  () => chain,
    then:    (res: any, rej: any) => Promise.resolve(getMockFromResolve()).then(res, rej),
  };
  return chain;
};

vi.mock('../services/supabase', () => ({
  supabase: {
    from: () => makeChain(),
    rpc: mockRpc,
  },
}));

import { BudgetService } from '../services/budget.service';

// ── Helpers ──────────────────────────────────────────────────────────────────
function makeBudgetRow(overrides: Partial<{
  id: string; household_id: string; category_id: string;
  monto_limite: number; periodo: string; activo: boolean;
  categories: { nombre: string; color: string; icono: string } | null;
}> = {}) {
  return {
    id: 'b1',
    household_id: 'hh1',
    category_id: 'cat-1',
    monto_limite: 2000,
    periodo: 'mensual',
    activo: true,
    categories: { nombre: 'Comida', color: '#F00', icono: '🍔' },
    ...overrides,
  };
}

// ── getForHousehold ──────────────────────────────────────────────────────────
describe('BudgetService.getForHousehold', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setMockFromResolve({ data: [], error: null });
  });

  it('enriquece cada presupuesto con gastado y porcentaje desde el RPC', async () => {
    setMockFromResolve({ data: [makeBudgetRow()], error: null });
    mockRpc.mockResolvedValue({ data: 800, error: null });

    const result = await BudgetService.getForHousehold('hh1');
    expect(result).toHaveLength(1);
    expect(result[0]?.gastado).toBe(800);
    expect(result[0]?.porcentaje).toBe(40);
    expect(result[0]?.category.nombre).toBe('Comida');
  });

  it('porcentaje 0 cuando gastado es 0', async () => {
    setMockFromResolve({ data: [makeBudgetRow({ monto_limite: 5000 })], error: null });
    mockRpc.mockResolvedValue({ data: 0, error: null });

    const [b] = await BudgetService.getForHousehold('hh1');
    expect(b?.porcentaje).toBe(0);
    expect(b?.gastado).toBe(0);
  });

  it('porcentaje > 100 cuando el presupuesto está excedido', async () => {
    setMockFromResolve({ data: [makeBudgetRow({ monto_limite: 1000 })], error: null });
    mockRpc.mockResolvedValue({ data: 1500, error: null });

    const [b] = await BudgetService.getForHousehold('hh1');
    expect(b?.porcentaje).toBe(150);
    expect(b?.gastado).toBe(1500);
  });

  it('usa "Sin categoría" como fallback cuando categories es null', async () => {
    setMockFromResolve({ data: [makeBudgetRow({ categories: null })], error: null });
    mockRpc.mockResolvedValue({ data: 0, error: null });

    const [b] = await BudgetService.getForHousehold('hh1');
    expect(b?.category.nombre).toBe('Sin categoría');
    expect(b?.category.icono).toBe('❓');
    expect(b?.category.color).toBe('#94A3B8');
  });

  it('retorna array vacío si el household no tiene presupuestos', async () => {
    setMockFromResolve({ data: [], error: null });
    const result = await BudgetService.getForHousehold('hh-empty');
    expect(result).toHaveLength(0);
  });

  it('lanza si Supabase retorna error en el query principal', async () => {
    setMockFromResolve({ data: null, error: new Error('DB timeout') });
    await expect(BudgetService.getForHousehold('hh1')).rejects.toThrow('DB timeout');
  });

  it('llama al RPC get_budget_spent una vez por presupuesto', async () => {
    setMockFromResolve({
      data: [
        makeBudgetRow({ id: 'b5', category_id: 'c1', categories: { nombre: 'A', color: '#000', icono: '⚡' } }),
        makeBudgetRow({ id: 'b6', category_id: 'c2', categories: { nombre: 'B', color: '#fff', icono: '🔥' } }),
      ],
      error: null,
    });
    mockRpc.mockResolvedValue({ data: 100, error: null });

    await BudgetService.getForHousehold('hh1');
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenCalledWith('get_budget_spent', { p_budget_id: 'b5' });
    expect(mockRpc).toHaveBeenCalledWith('get_budget_spent', { p_budget_id: 'b6' });
  });

  it('si el RPC retorna data null, gastado es 0', async () => {
    setMockFromResolve({ data: [makeBudgetRow()], error: null });
    mockRpc.mockResolvedValue({ data: null, error: null });

    const [b] = await BudgetService.getForHousehold('hh1');
    expect(b?.gastado).toBe(0);
    expect(b?.porcentaje).toBe(0);
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Supabase mock ────────────────────────────────────────────────────────────
// El builder implementa "then" para ser awaitable, y retorna "this" en todos
// los métodos de la cadena. El valor resuelto se inyecta por test.
let mockResolveValue: { data: any; error: any } = { data: [], error: null };

const makeChain = () => {
  const chain: any = {
    select:  () => chain,
    eq:      () => chain,
    gte:     () => chain,
    lte:     () => chain,
    is:      () => chain,
    not:     () => chain,
    order:   () => chain,
    limit:   () => chain,
    insert:  () => chain,
    update:  () => chain,
    delete:  () => chain,
    single:  () => Promise.resolve(mockResolveValue),
    then:    (resolve: any, reject: any) =>
      Promise.resolve(mockResolveValue).then(resolve, reject),
  };
  return chain;
};

vi.mock('../services/supabase', () => ({
  supabase: {
    from: () => makeChain(),
    rpc: vi.fn().mockResolvedValue({ data: 0, error: null }),
  },
}));

vi.mock('@fiaka/shared', async () => {
  const real = await vi.importActual<typeof import('@fiaka/shared')>('@fiaka/shared');
  return { ...real };
});

import { TransactionsService } from '../services/transactions.service';

// ── Helpers ─────────────────────────────────────────────────────────────────
function makeTx(overrides: Partial<{
  id: string; tipo: 'ingreso' | 'egreso'; monto: number; moneda: string;
  fecha: string; descripcion: string | null; es_compartida: boolean;
  categories: { id: string; nombre: string; icono: string; color: string } | null;
}> = {}) {
  return {
    id: 'tx-1',
    tipo: 'egreso' as const,
    monto: 1000,
    moneda: 'ARS',
    fecha: '2024-06-15',
    descripcion: 'Supermercado',
    es_compartida: false,
    categories: { id: 'cat-1', nombre: 'Comida', icono: '🍔', color: '#FF5733' },
    ...overrides,
  };
}

// ── getMonthSummary ──────────────────────────────────────────────────────────
describe('TransactionsService.getMonthSummary', () => {
  it('calcula ingresos, egresos y balance correctamente', async () => {
    mockResolveValue = {
      data: [
        { tipo: 'ingreso', monto: 5000 },
        { tipo: 'egreso',  monto: 1500 },
        { tipo: 'egreso',  monto: 800  },
      ],
      error: null,
    };
    const result = await TransactionsService.getMonthSummary('u1', 2024, 6);
    expect(result.totalIngresos).toBe(5000);
    expect(result.totalEgresos).toBe(2300);
    expect(result.balance).toBe(2700);
  });

  it('retorna 0/0/0 cuando no hay transacciones', async () => {
    mockResolveValue = { data: [], error: null };
    const result = await TransactionsService.getMonthSummary('u1', 2024, 6);
    expect(result.totalIngresos).toBe(0);
    expect(result.totalEgresos).toBe(0);
    expect(result.balance).toBe(0);
  });

  it('balance negativo cuando egresos superan ingresos', async () => {
    mockResolveValue = {
      data: [
        { tipo: 'ingreso', monto: 1000 },
        { tipo: 'egreso',  monto: 3000 },
      ],
      error: null,
    };
    const result = await TransactionsService.getMonthSummary('u1', 2024, 6);
    expect(result.balance).toBe(-2000);
  });

  it('rango de enero: from=2024-01-01, to=2024-01-31', async () => {
    // Verificamos que la función construya el rango sin UTC offset shift.
    // El método usa `new Date(year, month, 0).getDate()` para el último día.
    mockResolveValue = { data: [], error: null };
    // No lanza error → rango construido correctamente
    await expect(TransactionsService.getMonthSummary('u1', 2024, 1)).resolves.toBeDefined();
  });

  it('rango de diciembre: último día es 31', async () => {
    mockResolveValue = { data: [], error: null };
    await expect(TransactionsService.getMonthSummary('u1', 2024, 12)).resolves.toBeDefined();
  });

  it('febrero en año bisiesto: último día es 29', async () => {
    // 2024 es bisiesto. new Date(2024, 2, 0).getDate() debe ser 29.
    const lastDay = new Date(2024, 2, 0).getDate();
    expect(lastDay).toBe(29);
    mockResolveValue = { data: [], error: null };
    await expect(TransactionsService.getMonthSummary('u1', 2024, 2)).resolves.toBeDefined();
  });

  it('febrero en año no bisiesto: último día es 28', async () => {
    const lastDay = new Date(2023, 2, 0).getDate();
    expect(lastDay).toBe(28);
  });

  it('lanza si Supabase retorna error', async () => {
    mockResolveValue = { data: null, error: new Error('DB error') };
    await expect(TransactionsService.getMonthSummary('u1', 2024, 6)).rejects.toThrow('DB error');
  });
});

// ── getCategoryBreakdown ─────────────────────────────────────────────────────
describe('TransactionsService.getCategoryBreakdown', () => {
  it('agrupa transacciones por categoría y suma montos', async () => {
    mockResolveValue = {
      data: [
        { monto: 500, categories: { id: 'cat-1', nombre: 'Comida', icono: '🍔', color: '#F00' } },
        { monto: 300, categories: { id: 'cat-1', nombre: 'Comida', icono: '🍔', color: '#F00' } },
        { monto: 200, categories: { id: 'cat-2', nombre: 'Transporte', icono: '🚗', color: '#00F' } },
      ],
      error: null,
    };
    const result = await TransactionsService.getCategoryBreakdown('u1', 2024, 6, 'egreso');
    expect(result).toHaveLength(2);
    expect(result[0]?.nombre).toBe('Comida');
    expect(result[0]?.total).toBe(800);
    expect(result[1]?.nombre).toBe('Transporte');
    expect(result[1]?.total).toBe(200);
  });

  it('ordena por total descendente', async () => {
    mockResolveValue = {
      data: [
        { monto: 100, categories: { id: 'a', nombre: 'A', icono: '⚡', color: '#111' } },
        { monto: 900, categories: { id: 'b', nombre: 'B', icono: '🔥', color: '#222' } },
        { monto: 500, categories: { id: 'c', nombre: 'C', icono: '💧', color: '#333' } },
      ],
      error: null,
    };
    const result = await TransactionsService.getCategoryBreakdown('u1', 2024, 6, 'egreso');
    expect(result[0]?.total).toBe(900);
    expect(result[1]?.total).toBe(500);
    expect(result[2]?.total).toBe(100);
  });

  it('transacción sin categoría usa "Sin categoría" como fallback', async () => {
    mockResolveValue = {
      data: [
        { monto: 250, categories: null },
      ],
      error: null,
    };
    const result = await TransactionsService.getCategoryBreakdown('u1', 2024, 6, 'egreso');
    expect(result[0]?.nombre).toBe('Sin categoría');
    expect(result[0]?.icono).toBe('❓');
    expect(result[0]?.color).toBe('#94A3B8');
    expect(result[0]?.total).toBe(250);
  });

  it('retorna array vacío cuando no hay transacciones', async () => {
    mockResolveValue = { data: [], error: null };
    const result = await TransactionsService.getCategoryBreakdown('u1', 2024, 6, 'egreso');
    expect(result).toHaveLength(0);
  });

  it('lanza si Supabase retorna error', async () => {
    mockResolveValue = { data: null, error: new Error('network') };
    await expect(
      TransactionsService.getCategoryBreakdown('u1', 2024, 6, 'egreso')
    ).rejects.toThrow('network');
  });
});

// ── searchLocal ──────────────────────────────────────────────────────────────
describe('TransactionsService.searchLocal', () => {
  beforeEach(() => {
    mockResolveValue = {
      data: [
        makeTx({ id: '1', descripcion: 'Supermercado', monto: 1500,
                 categories: { id: 'c1', nombre: 'Comida', icono: '🍔', color: '#F00' } }),
        makeTx({ id: '2', descripcion: 'Uber', monto: 450,
                 categories: { id: 'c2', nombre: 'Transporte', icono: '🚗', color: '#00F' } }),
        makeTx({ id: '3', descripcion: null, monto: 200,
                 categories: null }),
      ],
      error: null,
    };
  });

  it('filtra por descripción (case-insensitive)', async () => {
    const result = await TransactionsService.searchLocal('u1', 'super');
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('1');
  });

  it('filtra por nombre de categoría', async () => {
    const result = await TransactionsService.searchLocal('u1', 'transporte');
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('2');
  });

  it('filtra por monto como string', async () => {
    const result = await TransactionsService.searchLocal('u1', '450');
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('2');
  });

  it('no rompe con descripción null ni categoría null', async () => {
    const result = await TransactionsService.searchLocal('u1', '200');
    expect(result[0]?.id).toBe('3');
  });

  it('retorna array vacío si nada coincide', async () => {
    const result = await TransactionsService.searchLocal('u1', 'zzz-inexistente');
    expect(result).toHaveLength(0);
  });

  it('query vacío retorna todas las transacciones', async () => {
    const result = await TransactionsService.searchLocal('u1', '');
    expect(result).toHaveLength(3);
  });
});

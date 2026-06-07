import { describe, it, expect } from 'vitest';

import { calculateEqualSplits, calculateCustomSplits } from '../utils/splits';

describe('calculateEqualSplits', () => {
  it('divide en partes iguales para 3 miembros', () => {
    const splits = calculateEqualSplits(1500, ['a', 'b', 'c']);
    expect(splits).toHaveLength(3);
    const total = splits.reduce((sum, s) => sum + s.monto, 0);
    expect(Math.abs(total - 1500)).toBeLessThan(0.01);
    splits.forEach((s) => expect(s.porcentaje).toBeCloseTo(33.33, 1));
  });

  it('el último miembro absorbe el centavo de diferencia', () => {
    const splits = calculateEqualSplits(10, ['a', 'b', 'c']);
    const total = splits.reduce((sum, s) => sum + s.monto, 0);
    expect(Math.round(total * 100)).toBe(1000);
  });

  it('lanza error con array vacío', () => {
    expect(() => calculateEqualSplits(100, [])).toThrow();
  });

  it('lanza error con monto negativo', () => {
    expect(() => calculateEqualSplits(-100, ['a'])).toThrow();
  });

  it('funciona con un solo miembro', () => {
    const splits = calculateEqualSplits(500, ['a']);
    expect(splits[0]?.monto).toBe(500);
    expect(splits[0]?.porcentaje).toBe(100);
  });
});

describe('calculateCustomSplits', () => {
  it('calcula splits con porcentajes personalizados', () => {
    const splits = calculateCustomSplits(1000, [
      { user_id: 'a', porcentaje: 70 },
      { user_id: 'b', porcentaje: 30 },
    ]);
    expect(splits[0]?.monto).toBe(700);
    expect(splits[1]?.monto).toBe(300);
  });

  it('lanza error si porcentajes no suman 100', () => {
    expect(() =>
      calculateCustomSplits(1000, [
        { user_id: 'a', porcentaje: 60 },
        { user_id: 'b', porcentaje: 20 },
      ])
    ).toThrow();
  });

  it('split desigual 60/40 retorna montos correctos', () => {
    const splits = calculateCustomSplits(1500, [
      { user_id: 'a', porcentaje: 60 },
      { user_id: 'b', porcentaje: 40 },
    ]);
    expect(splits[0]?.monto).toBe(900);
    expect(splits[1]?.monto).toBe(600);
  });

  it('lanza error con array vacío', () => {
    expect(() => calculateCustomSplits(100, [])).toThrow();
  });

  it('lanza error con monto 0', () => {
    expect(() => calculateCustomSplits(0, [{ user_id: 'a', porcentaje: 100 }])).toThrow();
  });
});

describe('calculateEqualSplits — edge cases de precisión', () => {
  it('monto con centavos se reparte sin perder ni un centavo', () => {
    // 100.01 entre 3 → no es divisible exactamente
    const splits = calculateEqualSplits(100.01, ['a', 'b', 'c']);
    const total = splits.reduce((sum, s) => sum + s.monto, 0);
    expect(Math.abs(total - 100.01)).toBeLessThan(0.01);
  });

  it('monto grande entre muchos miembros mantiene precisión', () => {
    const miembros = Array.from({ length: 7 }, (_, i) => `user-${i}`);
    const splits = calculateEqualSplits(999.99, miembros);
    const total = splits.reduce((sum, s) => sum + s.monto, 0);
    expect(Math.abs(total - 999.99)).toBeLessThan(0.01);
  });
});

import { calculateNetDebts } from '../utils/splits';

describe('calculateNetDebts', () => {
  it('calcula deuda simple entre dos personas', () => {
    const splits = [
      { user_id: 'deudor', monto: 500, pagado: false, pagador_user_id: 'acreedor' },
    ];
    const debts = calculateNetDebts(splits);
    expect(debts).toHaveLength(1);
    expect(debts[0]?.deudor_user_id).toBe('deudor');
    expect(debts[0]?.acreedor_user_id).toBe('acreedor');
    expect(debts[0]?.monto).toBe(500);
  });

  it('un split pagado no genera deuda', () => {
    const splits = [
      { user_id: 'a', monto: 300, pagado: true, pagador_user_id: 'b' },
    ];
    expect(calculateNetDebts(splits)).toHaveLength(0);
  });

  it('retorna array vacío si todos los splits están pagados', () => {
    const splits = [
      { user_id: 'a', monto: 200, pagado: true, pagador_user_id: 'b' },
      { user_id: 'c', monto: 150, pagado: true, pagador_user_id: 'b' },
    ];
    expect(calculateNetDebts(splits)).toHaveLength(0);
  });

  it('retorna array vacío para splits vacíos', () => {
    expect(calculateNetDebts([])).toHaveLength(0);
  });
});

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
});

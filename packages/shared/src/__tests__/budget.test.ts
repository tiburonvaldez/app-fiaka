import { describe, it, expect } from 'vitest';

import { calculateBudgetProgress, isBudgetWarning, isBudgetExceeded } from '../utils/budget';

describe('calculateBudgetProgress', () => {
  it('calcula porcentaje correctamente', () => {
    const result = calculateBudgetProgress(1000, 800);
    expect(result.porcentaje).toBe(80);
    expect(result.gastado).toBe(800);
  });

  it('permite 0 gastado', () => {
    const result = calculateBudgetProgress(1000, 0);
    expect(result.porcentaje).toBe(0);
  });

  it('permite superar el 100%', () => {
    const result = calculateBudgetProgress(1000, 1500);
    expect(result.porcentaje).toBe(150);
  });

  it('lanza error con límite 0', () => {
    expect(() => calculateBudgetProgress(0, 100)).toThrow();
  });
});

describe('isBudgetWarning', () => {
  it('retorna true entre 80% y 99%', () => {
    expect(isBudgetWarning(80)).toBe(true);
    expect(isBudgetWarning(95)).toBe(true);
    expect(isBudgetWarning(99)).toBe(true);
  });

  it('retorna false por debajo de 80%', () => {
    expect(isBudgetWarning(79)).toBe(false);
  });

  it('retorna false en 100% (ya excedido)', () => {
    expect(isBudgetWarning(100)).toBe(false);
  });
});

describe('isBudgetExceeded', () => {
  it('retorna true en 100% o más', () => {
    expect(isBudgetExceeded(100)).toBe(true);
    expect(isBudgetExceeded(150)).toBe(true);
  });

  it('retorna false por debajo de 100%', () => {
    expect(isBudgetExceeded(99)).toBe(false);
  });
});

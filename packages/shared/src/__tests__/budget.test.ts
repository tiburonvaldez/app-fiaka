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

describe('calculateBudgetProgress — edge cases detectados en QA', () => {
  it('precisión decimal: 1/3 del límite da 33.33%', () => {
    const result = calculateBudgetProgress(3000, 1000);
    expect(result.porcentaje).toBeCloseTo(33.33, 1);
  });

  it('presupuesto excedido al 200%', () => {
    const result = calculateBudgetProgress(500, 1000);
    expect(result.porcentaje).toBe(200);
    expect(isBudgetExceeded(result.porcentaje)).toBe(true);
  });

  it('montos con centavos: $1234.56 límite, $979.65 gastado → bajo 80%', () => {
    const result = calculateBudgetProgress(1234.56, 979.65);
    expect(result.porcentaje).toBeCloseTo(79.35, 1);
    expect(isBudgetWarning(result.porcentaje)).toBe(false);
  });

  it('límite negativo lanza error', () => {
    expect(() => calculateBudgetProgress(-1000, 500)).toThrow();
  });

  it('gastado negativo no explota (comportamiento defensivo)', () => {
    // No debería ocurrir en producción, pero el servicio no lo valida
    const result = calculateBudgetProgress(1000, -100);
    expect(result.porcentaje).toBe(-10);
  });

  it('límite muy pequeño ($1) con mucho gasto da porcentaje correcto', () => {
    const result = calculateBudgetProgress(1, 1000);
    expect(result.porcentaje).toBe(100000);
    expect(isBudgetExceeded(result.porcentaje)).toBe(true);
  });
});

describe('umbrales de warning y excedido — boundary testing', () => {
  it('exactamente 80% es warning', () => {
    expect(isBudgetWarning(80)).toBe(true);
    expect(isBudgetExceeded(80)).toBe(false);
  });

  it('exactamente 100% es excedido, no warning', () => {
    expect(isBudgetWarning(100)).toBe(false);
    expect(isBudgetExceeded(100)).toBe(true);
  });

  it('79.99% no activa warning', () => {
    expect(isBudgetWarning(79.99)).toBe(false);
  });

  it('99.99% es warning, no excedido', () => {
    expect(isBudgetWarning(99.99)).toBe(true);
    expect(isBudgetExceeded(99.99)).toBe(false);
  });
});

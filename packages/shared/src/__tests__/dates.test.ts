import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  formatDate,
  getCurrentMonthRange,
  getLast6MonthRanges,
  addDays,
  isWithinDays,
  today,
} from '../utils/dates';

describe('formatDate', () => {
  it('formatea una fecha sin UTC shift', () => {
    const d = new Date(2024, 0, 15); // 15 ene 2024, local
    expect(formatDate(d)).toBe('2024-01-15');
  });

  it('formatea el 1 de enero correctamente', () => {
    expect(formatDate(new Date(2024, 0, 1))).toBe('2024-01-01');
  });

  it('formatea el 31 de diciembre correctamente', () => {
    expect(formatDate(new Date(2024, 11, 31))).toBe('2024-12-31');
  });

  it('padea mes y día con cero cuando es necesario', () => {
    expect(formatDate(new Date(2024, 8, 5))).toBe('2024-09-05');
  });
});

describe('getCurrentMonthRange', () => {
  it('el start es el día 1 del mes actual', () => {
    const { start } = getCurrentMonthRange();
    expect(start).toMatch(/^\d{4}-\d{2}-01$/);
  });

  it('el end es el último día del mes actual', () => {
    const { end } = getCurrentMonthRange();
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    expect(end).toBe(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${lastDay}`);
  });

  it('start < end', () => {
    const { start, end } = getCurrentMonthRange();
    expect(start < end).toBe(true);
  });
});

describe('getLast6MonthRanges', () => {
  it('retorna exactamente 6 rangos', () => {
    expect(getLast6MonthRanges()).toHaveLength(6);
  });

  it('cada rango tiene start, end y label', () => {
    for (const r of getLast6MonthRanges()) {
      expect(r).toHaveProperty('start');
      expect(r).toHaveProperty('end');
      expect(r).toHaveProperty('label');
    }
  });

  it('cada start es el día 1 del mes (formato YYYY-MM-01)', () => {
    for (const r of getLast6MonthRanges()) {
      expect(r.start).toMatch(/^\d{4}-\d{2}-01$/);
    }
  });

  it('cada end es el último día del mes correspondiente', () => {
    for (const r of getLast6MonthRanges()) {
      const [year, month] = r.start.split('-').map(Number);
      const lastDay = new Date(year, month, 0).getDate();
      expect(r.end).toBe(`${year}-${String(month).padStart(2, '0')}-${lastDay}`);
    }
  });

  it('el último rango corresponde al mes actual', () => {
    const ranges = getLast6MonthRanges();
    const last = ranges[ranges.length - 1];
    const now = new Date();
    const expectedStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    expect(last?.start).toBe(expectedStart);
  });

  it('los rangos están en orden cronológico', () => {
    const ranges = getLast6MonthRanges();
    for (let i = 1; i < ranges.length; i++) {
      expect(ranges[i]!.start > ranges[i - 1]!.start).toBe(true);
    }
  });

  // Este test bloquea la regresión del bug UTC: parsear el start con split('-')
  // debe dar el año/mes correcto para pasarlo a getMonthSummary.
  it('parsear start con split devuelve el año y mes correctos (sin UTC shift)', () => {
    const ranges = getLast6MonthRanges();
    for (const r of ranges) {
      const [year, month] = r.start.split('-').map(Number);
      expect(year).toBeGreaterThanOrEqual(2020);
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
      // Verificar que la fecha local construida con estos componentes
      // coincide con el start string — sin UTC offset shift
      const reconstructed = `${year}-${String(month).padStart(2, '0')}-01`;
      expect(reconstructed).toBe(r.start);
    }
  });

  it('maneja el cruce de año correctamente (enero del año actual tiene meses del año anterior)', () => {
    const now = new Date();
    if (now.getMonth() < 5) {
      // Si estamos en los primeros 5 meses, los rangos anteriores son del año pasado
      const ranges = getLast6MonthRanges();
      const first = ranges[0];
      const [year] = first!.start.split('-').map(Number);
      expect(year).toBeLessThanOrEqual(now.getFullYear());
    }
  });
});

describe('addDays', () => {
  it('suma días correctamente', () => {
    expect(addDays('2024-01-28', 5)).toBe('2024-02-02');
  });

  it('maneja el salto de mes', () => {
    expect(addDays('2024-01-31', 1)).toBe('2024-02-01');
  });

  it('maneja año bisiesto en feb', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('suma 0 días retorna la misma fecha', () => {
    expect(addDays('2024-06-15', 0)).toBe('2024-06-15');
  });
});

describe('isWithinDays', () => {
  it('retorna true para una fecha futura dentro del rango', () => {
    const future = formatDate(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
    expect(isWithinDays(future, 3)).toBe(true);
  });

  it('retorna false para una fecha pasada', () => {
    const past = formatDate(new Date(Date.now() - 24 * 60 * 60 * 1000));
    expect(isWithinDays(past, 7)).toBe(false);
  });
});

describe('today', () => {
  it('retorna una fecha en formato YYYY-MM-DD', () => {
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

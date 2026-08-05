import { describe, it, expect } from 'vitest';

import {
  splitInstallments,
  financedTotal,
  interestSurchargePct,
  installmentFromAnnualRate,
  firstInstallmentMonth,
  installmentDates,
  buildInstallmentPlan,
} from '../utils/installments';

describe('splitInstallments', () => {
  it('divide en partes iguales cuando es exacto', () => {
    expect(splitInstallments(1200000, 12)).toEqual(Array(12).fill(100000));
  });

  it('la suma da exactamente el total aunque no sea divisible', () => {
    const cuotas = splitInstallments(100, 3);
    expect(cuotas).toEqual([33.33, 33.33, 33.34]);
    const suma = cuotas.reduce((a, b) => a + b, 0);
    expect(Number(suma.toFixed(2))).toBe(100);
  });

  it('la última cuota absorbe el resto, no la primera', () => {
    const cuotas = splitInstallments(10, 3);
    expect(cuotas[0]).toBe(3.33);
    expect(cuotas[2]).toBe(3.34);
  });

  it('soporta una sola cuota', () => {
    expect(splitInstallments(999.99, 1)).toEqual([999.99]);
  });

  it('rechaza montos y cantidades inválidas', () => {
    expect(() => splitInstallments(0, 3)).toThrow();
    expect(() => splitInstallments(-100, 3)).toThrow();
    expect(() => splitInstallments(100, 0)).toThrow();
    expect(() => splitInstallments(100, 1.5)).toThrow();
  });
});

describe('financedTotal / interestSurchargePct', () => {
  it('sin interés usa el precio de lista', () => {
    expect(financedTotal(1000, true, 1300)).toBe(1000);
    expect(interestSurchargePct(1000, true, 1300)).toBeNull();
  });

  it('con interés usa el monto final y calcula el recargo', () => {
    expect(financedTotal(1000, false, 1300)).toBe(1300);
    expect(interestSurchargePct(1000, false, 1300)).toBeCloseTo(30);
  });

  it('sin monto final cargado cae al precio de lista', () => {
    expect(financedTotal(1000, false, null)).toBe(1000);
    expect(interestSurchargePct(1000, false, null)).toBeNull();
  });
});

describe('installmentFromAnnualRate (sistema francés)', () => {
  it('tasa 0 equivale a sin interés', () => {
    const r = installmentFromAnnualRate(1200, 0, 12);
    expect(r.cuota).toBe(100);
    expect(r.total).toBe(1200);
  });

  it('calcula la cuota con TNA 100% a 12 meses', () => {
    // i = 100/12/100 = 0.083333 mensual
    // cuota = 1.200.000 × i / (1 − (1+i)^−12) ≈ 161.988
    const r = installmentFromAnnualRate(1200000, 100, 12);
    expect(r.cuota).toBeGreaterThan(160000);
    expect(r.cuota).toBeLessThan(164000);
    expect(r.total).toBeCloseTo(r.cuota * 12, 2);
  });

  it('a mayor tasa, mayor cuota', () => {
    const baja = installmentFromAnnualRate(100000, 50, 6);
    const alta = installmentFromAnnualRate(100000, 150, 6);
    expect(alta.cuota).toBeGreaterThan(baja.cuota);
  });

  it('a más cuotas con la misma tasa, cuota más baja pero total más alto', () => {
    const seis = installmentFromAnnualRate(100000, 100, 6);
    const doce = installmentFromAnnualRate(100000, 100, 12);
    expect(doce.cuota).toBeLessThan(seis.cuota);
    expect(doce.total).toBeGreaterThan(seis.total);
  });

  it('el total siempre supera al capital cuando hay tasa', () => {
    const r = installmentFromAnnualRate(500000, 80, 9);
    expect(r.total).toBeGreaterThan(500000);
  });

  it('rechaza entradas inválidas', () => {
    expect(() => installmentFromAnnualRate(0, 50, 6)).toThrow();
    expect(() => installmentFromAnnualRate(1000, -5, 6)).toThrow();
    expect(() => installmentFromAnnualRate(1000, 50, 0)).toThrow();
  });
});

describe('financedTotal / recargo con tasa anual', () => {
  it('la tasa tiene prioridad sobre un monto final cargado', () => {
    const conTasa = financedTotal(100000, false, 999999, 100, 12);
    const calculado = installmentFromAnnualRate(100000, 100, 12).total;
    expect(conTasa).toBe(calculado);
  });

  it('sin tasa cae al monto final', () => {
    expect(financedTotal(100000, false, 130000, null, 12)).toBe(130000);
  });

  it('el recargo se calcula desde la tasa', () => {
    const pct = interestSurchargePct(1200000, false, null, 100, 12);
    expect(pct).not.toBeNull();
    expect(pct!).toBeGreaterThan(50);
    expect(pct!).toBeLessThan(75);
  });

  it('sin interés no informa recargo aunque haya tasa', () => {
    expect(interestSurchargePct(1200000, true, null, 100, 12)).toBeNull();
  });
});

describe('firstInstallmentMonth', () => {
  it('antes del cierre cae en el mes actual', () => {
    expect(firstInstallmentMonth('2026-07-10', 25)).toEqual({ year: 2026, month: 7 });
  });

  it('el mismo día del cierre todavía entra en ese resumen', () => {
    expect(firstInstallmentMonth('2026-07-25', 25)).toEqual({ year: 2026, month: 7 });
  });

  it('después del cierre pasa al resumen siguiente', () => {
    expect(firstInstallmentMonth('2026-07-28', 25)).toEqual({ year: 2026, month: 8 });
  });

  it('cruza de año correctamente', () => {
    expect(firstInstallmentMonth('2026-12-28', 25)).toEqual({ year: 2027, month: 1 });
  });

  it('sin día de cierre usa el mes calendario', () => {
    expect(firstInstallmentMonth('2026-07-28', null)).toEqual({ year: 2026, month: 7 });
  });
});

describe('installmentDates', () => {
  it('fecha en el VENCIMIENTO, no en el cierre: vence antes del día de cierre → mes siguiente al cierre', () => {
    // Cierre 25, vence 10 → el vencimiento cae en el mes después del cierre.
    // Compra el 10/7 (antes del cierre → cierre de julio) → vence 10/8, 10/9, 10/10.
    expect(installmentDates('2026-07-10', 25, 10, 3)).toEqual(['2026-08-10', '2026-09-10', '2026-10-10']);
  });

  it('compra pasado el cierre: un ciclo más, y el vencimiento se corre igual', () => {
    // Compra el 28/7, después del cierre (25) → entra al ciclo que cierra en agosto → vence en septiembre.
    expect(installmentDates('2026-07-28', 25, 10, 2)).toEqual(['2026-09-10', '2026-10-10']);
  });

  it('vencimiento en el MISMO mes que el cierre cuando el día de venc. es mayor o igual', () => {
    // Cierre 5, vence 20 (venc >= cierre) → el pago cae en el mismo mes del cierre, no en el siguiente.
    expect(installmentDates('2026-07-10', 5, 20, 2)).toEqual(['2026-08-20', '2026-09-20']);
  });

  it('sin vencimiento cargado, usa el cierre como aproximación', () => {
    expect(installmentDates('2026-07-10', 25, null, 2)).toEqual(['2026-07-25', '2026-08-25']);
  });

  it('sin cierre ni vencimiento, usa el día de la compra en el mes calendario', () => {
    expect(installmentDates('2026-07-28', null, null, 2)).toEqual(['2026-07-28', '2026-08-28']);
  });

  it('recorta al último día del mes en vez de desbordar', () => {
    // Vencimiento el 31: en un mes de 28 días debe dar 28, no desbordar.
    expect(installmentDates('2027-01-05', 25, 31, 2)).toEqual(['2027-01-31', '2027-02-28']);
  });

  it('atraviesa el cambio de año', () => {
    // Cierre 15, vence 10 → mes siguiente al cierre.
    expect(installmentDates('2026-11-10', 15, 10, 3)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10']);
  });
});

describe('buildInstallmentPlan', () => {
  it('arma el plan completo de una compra típica, fechado en el vencimiento', () => {
    const plan = buildInstallmentPlan({
      montoTotal: 1200000,
      cantidad: 12,
      sinInteres: true,
      fechaCompra: '2026-07-10',
      diaCierre: 25,
      diaVencimiento: 10,
    });

    expect(plan).toHaveLength(12);
    // Cierre en julio (compra antes del 25) → vence en agosto, no en julio.
    expect(plan[0]).toEqual({ numero: 1, monto: 100000, fecha: '2026-08-10' });
    expect(plan[11]!.numero).toBe(12);
    expect(plan[11]!.fecha).toBe('2027-07-10');

    const suma = plan.reduce((acc, c) => acc + c.monto, 0);
    expect(Number(suma.toFixed(2))).toBe(1200000);
  });

  it('con tasa anual reparte el total calculado y la suma cierra', () => {
    const plan = buildInstallmentPlan({
      montoTotal: 1200000,
      cantidad: 12,
      sinInteres: false,
      tasaAnual: 100,
      fechaCompra: '2026-07-10',
      diaCierre: 25,
      diaVencimiento: 10,
    });

    const esperado = installmentFromAnnualRate(1200000, 100, 12).total;
    const suma = plan.reduce((acc, c) => acc + c.monto, 0);
    expect(Number(suma.toFixed(2))).toBe(Number(esperado.toFixed(2)));
    expect(plan[0]!.monto).toBeGreaterThan(100000); // con interés, cuota > capital/12
  });

  it('con interés reparte el monto final, no el precio de lista', () => {
    const plan = buildInstallmentPlan({
      montoTotal: 1000,
      cantidad: 2,
      sinInteres: false,
      montoFinal: 1300,
      fechaCompra: '2026-07-10',
      diaCierre: 25,
      diaVencimiento: 10,
    });

    const suma = plan.reduce((acc, c) => acc + c.monto, 0);
    expect(Number(suma.toFixed(2))).toBe(1300);
  });

  it('sin vencimiento cargado, cae al cierre (compatibilidad hacia atrás)', () => {
    const plan = buildInstallmentPlan({
      montoTotal: 300,
      cantidad: 3,
      sinInteres: true,
      fechaCompra: '2026-07-10',
      diaCierre: 25,
    });
    expect(plan[0]!.fecha).toBe('2026-07-25');
  });
});

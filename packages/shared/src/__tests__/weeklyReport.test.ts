import { describe, it, expect } from 'vitest';

import {
  weekStartOf,
  lastClosedWeekStart,
  formatWeekLabel,
  nextWeeklyReportAt,
  weeklyReportRange,
  buildWeeklyReport,
  weeklyInsights,
  type WeeklyTx,
} from '../utils/weeklyReport';

let seq = 0;
const tx = (over: Partial<WeeklyTx> & Pick<WeeklyTx, 'fecha' | 'monto'>): WeeklyTx => ({
  id: `t${++seq}`,
  tipo: 'egreso',
  moneda: 'ARS',
  descripcion: null,
  categoria_id: 'super',
  category: { nombre: 'Supermercado', icono: 'cart-outline', color: '#1F5B3A' },
  payment_method: { id: 'deb', nombre: 'Débito', color: null },
  installment_plan_id: null,
  cuota_numero: null,
  cantidad_cuotas: null,
  ...over,
});
const salidas = { categoria_id: 'salidas', category: { nombre: 'Salidas', icono: 'beer-outline', color: '#7A1F1F' } };

// Semana del informe: lunes 30/11/2026 al domingo 6/12/2026.
const WEEK = '2026-11-30';

describe('fechas de la semana', () => {
  it('el lunes de cualquier día, incluido el domingo', () => {
    expect(weekStartOf('2026-12-02')).toBe(WEEK); // miércoles
    expect(weekStartOf('2026-12-06')).toBe(WEEK); // domingo
    expect(weekStartOf('2026-11-30')).toBe(WEEK); // lunes
  });

  it('la última semana cerrada es la anterior a la de hoy', () => {
    expect(lastClosedWeekStart('2026-12-07')).toBe(WEEK); // lunes siguiente
    expect(lastClosedWeekStart('2026-12-06')).toBe('2026-11-23'); // el domingo todavía no cerró
  });

  it('etiqueta con uno o dos meses', () => {
    expect(formatWeekLabel('2026-12-07')).toBe('7 al 13 de diciembre');
    expect(formatWeekLabel(WEEK)).toBe('30 de noviembre al 6 de diciembre');
  });

  it('el aviso va el próximo lunes a las 8, o hoy si es lunes antes de las 8', () => {
    expect(nextWeeklyReportAt(new Date(2026, 11, 2, 15, 0))).toEqual(new Date(2026, 11, 7, 8, 0));
    expect(nextWeeklyReportAt(new Date(2026, 11, 7, 7, 59))).toEqual(new Date(2026, 11, 7, 8, 0));
    expect(nextWeeklyReportAt(new Date(2026, 11, 7, 8, 0))).toEqual(new Date(2026, 11, 14, 8, 0));
  });

  it('el rango cubre la semana anterior, la siguiente y el mes del domingo', () => {
    expect(weeklyReportRange(WEEK)).toEqual({ from: '2026-11-23', to: '2026-12-31' });
    expect(weeklyReportRange('2026-12-14')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('buildWeeklyReport', () => {
  it('suma solo la semana y castea montos que vienen como texto', () => {
    const r = buildWeeklyReport({
      weekStart: WEEK,
      txs: [
        tx({ fecha: '2026-11-30', monto: '1000' }),
        tx({ fecha: '2026-12-06', monto: 500 }),
        tx({ fecha: '2026-12-01', monto: 3000, tipo: 'ingreso' }),
        tx({ fecha: '2026-12-07', monto: 99999 }), // semana siguiente: no cuenta
      ],
      budgets: [],
      recurring: [],
    });
    expect(r.hasActivity).toBe(true);
    expect(r.currencies[0]!.totals).toEqual({ ingresos: 3000, egresos: 1500, balance: 1500, count: 3 });
  });

  it('nunca mezcla monedas y pone primero la preferida', () => {
    const r = buildWeeklyReport({
      weekStart: WEEK,
      txs: [tx({ fecha: '2026-12-01', monto: 100 }), tx({ fecha: '2026-12-01', monto: 20, moneda: 'USD' })],
      budgets: [],
      recurring: [],
      preferredCurrency: 'USD',
    });
    expect(r.currencies.map((c) => [c.currency, c.totals.egresos])).toEqual([['USD', 20], ['ARS', 100]]);
  });

  it('sin movimientos en la semana no hay actividad (no se avisa)', () => {
    const r = buildWeeklyReport({ weekStart: WEEK, txs: [tx({ fecha: '2026-11-25', monto: 10 })], budgets: [], recurring: [] });
    expect(r.hasActivity).toBe(false);
    expect(r.currencies).toEqual([]);
  });

  it('categorías con porcentaje, días de lunes a domingo y mayores gastos', () => {
    const r = buildWeeklyReport({
      weekStart: WEEK,
      txs: [
        tx({ fecha: '2026-12-01', monto: 300 }),
        tx({ fecha: '2026-12-05', monto: 100, ...salidas }),
        tx({ fecha: '2026-12-05', monto: 600, installment_plan_id: 'p', cuota_numero: 3, cantidad_cuotas: 12 }),
      ],
      budgets: [],
      recurring: [],
    }).currencies[0]!;
    expect(r.categories.map((c) => [c.nombre, c.total, c.pct])).toEqual([['Supermercado', 900, 0.9], ['Salidas', 100, 0.1]]);
    expect(r.byDay.map((d) => d.egresos)).toEqual([0, 300, 0, 0, 0, 700, 0]);
    expect(r.topExpenses[0]).toMatchObject({ monto: 600, cuota: '3/12' });
  });

  it('presupuestos con el mes del domingo de cierre (R5)', () => {
    const r = buildWeeklyReport({
      weekStart: WEEK,
      txs: [
        tx({ fecha: '2026-11-30', monto: 400 }), // noviembre: no cuenta, el domingo es de diciembre
        tx({ fecha: '2026-12-02', monto: 250 }),
        tx({ fecha: '2026-12-20', monto: 250 }),
      ],
      budgets: [{ id: 'b', category_id: 'super', monto_limite: '1000', category: null }],
      recurring: [],
    });
    expect(r.budgetMonth).toBe('diciembre');
    expect(r.budgets[0]).toMatchObject({ gastado: 500, limite: 1000, pct: 0.5 });
  });

  it('lo que viene: cuotas y recurrentes de la semana siguiente, en orden', () => {
    const r = buildWeeklyReport({
      weekStart: WEEK,
      txs: [
        tx({ fecha: '2026-12-10', monto: 100, installment_plan_id: 'p', cuota_numero: 4, cantidad_cuotas: 6 }),
        tx({ fecha: '2026-12-15', monto: 100, installment_plan_id: 'p', cuota_numero: 5, cantidad_cuotas: 6 }),
      ],
      budgets: [],
      recurring: [
        { id: 'net', tipo: 'egreso', monto: 9000, moneda: 'ARS', descripcion: 'Netflix', frecuencia: 'mensual', dia_del_mes: 8, mes_del_anio: null, category: null },
        { id: 'seg', tipo: 'egreso', monto: 1, moneda: 'ARS', descripcion: 'Seguro', frecuencia: 'anual', dia_del_mes: 9, mes_del_anio: 3, category: null },
      ],
    });
    expect(r.upcoming.map((u) => [u.fecha, u.descripcion, u.detalle])).toEqual([
      ['2026-12-08', 'Netflix', 'Recurrente mensual'],
      ['2026-12-10', 'Supermercado', 'Cuota 4/6'],
    ]);
  });

  it('una recurrente del 31 vence el último día en meses cortos', () => {
    const r = buildWeeklyReport({
      weekStart: '2027-02-15', // la semana siguiente incluye el 28/2
      txs: [],
      budgets: [],
      recurring: [{ id: 'x', tipo: 'egreso', monto: 1, moneda: 'ARS', descripcion: 'Alquiler', frecuencia: 'mensual', dia_del_mes: 31, mes_del_anio: null, category: null }],
    });
    expect(r.upcoming.map((u) => u.fecha)).toEqual(['2027-02-28']);
  });
});

describe('weeklyInsights', () => {
  const report = (txs: WeeklyTx[]) => buildWeeklyReport({ weekStart: WEEK, txs, budgets: [], recurring: [] }).currencies[0]!;

  it('compara contra la semana anterior y nombra la categoría y el día pico', () => {
    const keys = weeklyInsights(report([
      tx({ fecha: '2026-11-24', monto: 1000 }),
      tx({ fecha: '2026-12-01', monto: 600 }),
      tx({ fecha: '2026-12-05', monto: 200, ...salidas }),
      tx({ fecha: '2026-12-02', monto: 5000, tipo: 'ingreso' }),
    ]));
    expect(keys.map((i) => i.text)).toEqual([
      'Gastaste 20% menos que la semana anterior.',
      'Supermercado fue tu mayor gasto: 75% del total.',
      expect.stringMatching(/^El martes fue el día que más gastaste/),
      expect.stringMatching(/^Cerraste la semana con .* a favor\.$/),
    ]);
  });

  it('sin gastos la semana anterior no inventa porcentajes (R7)', () => {
    const texts = weeklyInsights(report([tx({ fecha: '2026-12-01', monto: 600 })])).map((i) => i.key);
    expect(texts).not.toContain('vs-prev');
  });

  it('marca la categoría que más creció', () => {
    const grew = weeklyInsights(report([
      tx({ fecha: '2026-11-24', monto: 100, ...salidas }),
      tx({ fecha: '2026-12-01', monto: 400, ...salidas }),
      tx({ fecha: '2026-12-01', monto: 50 }),
    ])).find((i) => i.key === 'grew');
    expect(grew?.text).toMatch(/^Salidas subió/);
  });
});

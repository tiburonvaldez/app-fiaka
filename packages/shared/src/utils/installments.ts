/**
 * Lógica de compras en cuotas con tarjeta de crédito.
 *
 * Tres reglas de negocio que se resuelven acá:
 *  1. Reparto del monto: dividir en N cuotas sin perder ni inventar centavos.
 *  2. A qué CICLO de facturación pertenece la compra: depende del día de
 *     cierre, no del mes calendario. Comprar el 28 con cierre el 25 cae en
 *     el ciclo siguiente.
 *  3. En qué mes se le asigna esa cuota en Fiaka: el del VENCIMIENTO (cuándo
 *     se paga de verdad), no el del cierre — así el balance y los
 *     presupuestos reflejan cuándo sale la plata en serio, no cuándo el
 *     banco armó la lista.
 */

/**
 * Divide un monto en N cuotas. Las cuotas se redondean a 2 decimales y la
 * ÚLTIMA absorbe la diferencia, de modo que la suma siempre da exactamente el
 * total (dividir 100 en 3 da 33.33 + 33.33 + 33.34, no 99.99).
 */
export function splitInstallments(total: number, cantidad: number): number[] {
  if (!Number.isFinite(total) || total <= 0) throw new Error('El monto total debe ser mayor a cero');
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new Error('La cantidad de cuotas debe ser un entero positivo');

  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / cantidad);

  const cuotas: number[] = [];
  let acumulado = 0;
  for (let i = 0; i < cantidad - 1; i++) {
    cuotas.push(baseCents / 100);
    acumulado += baseCents;
  }
  cuotas.push((totalCents - acumulado) / 100);

  return cuotas;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Valor de cuota a partir de la TASA ANUAL, por sistema francés — que es como
 * amortizan las tarjetas en Argentina.
 *
 * Se pide la tasa (TNA/CFT) y no el total financiado porque la tasa es el dato
 * que figura en el ticket o en la promo; el total final casi nunca está a mano.
 *
 * cuota = capital × i / (1 − (1+i)^−n)   con i = tasa anual / 12
 */
export function installmentFromAnnualRate(
  capital: number,
  tasaAnual: number,
  cantidad: number,
): { cuota: number; total: number } {
  if (!Number.isFinite(capital) || capital <= 0) throw new Error('El monto debe ser mayor a cero');
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new Error('La cantidad de cuotas debe ser un entero positivo');
  if (!Number.isFinite(tasaAnual) || tasaAnual < 0) throw new Error('La tasa no puede ser negativa');

  // Tasa 0 es "sin interés": reparto simple, sin fórmula.
  if (tasaAnual === 0) {
    const cuota = round2(capital / cantidad);
    return { cuota, total: round2(cuota * cantidad) };
  }

  const i = tasaAnual / 100 / 12;
  const cuota = round2(capital * (i / (1 - Math.pow(1 + i, -cantidad))));
  // El total se deriva de la cuota YA redondeada: es lo que realmente se termina
  // pagando, y evita que "cuota × n" no cierre con el total que se muestra.
  return { cuota, total: round2(cuota * cantidad) };
}

/**
 * Monto que efectivamente se paga. Orden de precedencia: sin interés → el precio
 * de lista; con tasa cargada → se calcula; con total ya conocido → ese total.
 */
export function financedTotal(
  montoTotal: number,
  sinInteres: boolean,
  montoFinal?: number | null,
  tasaAnual?: number | null,
  cantidad?: number | null,
): number {
  if (sinInteres) return montoTotal;
  if (tasaAnual != null && tasaAnual > 0 && cantidad != null && cantidad >= 1) {
    return installmentFromAnnualRate(montoTotal, tasaAnual, cantidad).total;
  }
  if (montoFinal != null) return montoFinal;
  return montoTotal;
}

/**
 * Recargo en porcentaje respecto del precio de lista. Devuelve null si no
 * aplica (sin interés o sin datos suficientes para calcularlo).
 */
export function interestSurchargePct(
  montoTotal: number,
  sinInteres: boolean,
  montoFinal?: number | null,
  tasaAnual?: number | null,
  cantidad?: number | null,
): number | null {
  if (sinInteres || montoTotal <= 0) return null;
  const total = financedTotal(montoTotal, sinInteres, montoFinal, tasaAnual, cantidad);
  if (total <= montoTotal) return null;
  return ((total - montoTotal) / montoTotal) * 100;
}

/**
 * Mes/año del resumen en el que cae una compra, según el día de cierre.
 * Si la compra se hizo después del cierre, entra en el resumen del mes siguiente.
 *
 * `fechaCompra` en formato YYYY-MM-DD (se parsea por componentes para evitar
 * el corrimiento de zona horaria que ya nos mordió en los gráficos).
 */
export function firstInstallmentMonth(fechaCompra: string, diaCierre: number | null | undefined): { year: number; month: number } {
  const [y, m, d] = fechaCompra.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) throw new Error('Fecha de compra inválida');

  // Sin día de cierre cargado no hay nada que ajustar: cae en el mes calendario.
  if (diaCierre == null) return { year: y, month: m };

  if (d > diaCierre) {
    return m === 12 ? { year: y + 1, month: 1 } : { year: y, month: m + 1 };
  }
  return { year: y, month: m };
}

/**
 * Cuántos meses hay que sumarle al mes de CIERRE para llegar al mes de
 * VENCIMIENTO (pago real). El vencimiento siempre es cronológicamente
 * posterior al cierre:
 *  - si el día de vencimiento es MENOR que el de cierre (ej. cierre 25,
 *    vence 10), el pago cae al mes siguiente del cierre.
 *  - si es MAYOR O IGUAL (ej. cierre 5, vence 20), cae en el mismo mes.
 */
function dueMonthOffset(diaCierre: number | null | undefined, diaVencimiento: number | null | undefined): number {
  if (diaCierre == null || diaVencimiento == null) return 0;
  return diaVencimiento < diaCierre ? 1 : 0;
}

/**
 * Fechas de todas las cuotas — una por ciclo de facturación, fechada en el
 * VENCIMIENTO (el día que realmente se paga), no en el cierre.
 *
 * Se eligió el vencimiento y no el cierre porque es lo que mueve el resto de
 * la app (balance, presupuestos): contar el gasto en el mes del cierre
 * desalinea esas cuentas, ya que ahí todavía no salió la plata de verdad.
 *
 * Si la tarjeta no tiene vencimiento cargado, se usa el cierre como
 * aproximación; si tampoco tiene cierre, el día de la compra.
 */
export function installmentDates(
  fechaCompra: string,
  diaCierre: number | null | undefined,
  diaVencimiento: number | null | undefined,
  cantidad: number,
): string[] {
  const cierreStart = firstInstallmentMonth(fechaCompra, diaCierre);
  const offset = dueMonthOffset(diaCierre, diaVencimiento);
  const [, , diaCompra] = fechaCompra.slice(0, 10).split('-').map(Number);
  const diaObjetivo = diaVencimiento ?? diaCierre ?? diaCompra ?? 1;

  const fechas: string[] = [];
  for (let i = 0; i < cantidad; i++) {
    const totalMonths = cierreStart.month - 1 + offset + i;
    const year = cierreStart.year + Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    const ultimoDia = new Date(year, month, 0).getDate();
    const dia = Math.min(diaObjetivo, ultimoDia);
    fechas.push(`${year}-${String(month).padStart(2, '0')}-${String(dia).padStart(2, '0')}`);
  }
  return fechas;
}

export type PlannedInstallment = { numero: number; monto: number; fecha: string };

/** Plan completo listo para persistir: una entrada por cuota. */
export function buildInstallmentPlan(params: {
  montoTotal: number;
  cantidad: number;
  sinInteres: boolean;
  /** Total ya conocido. Alternativa a `tasaAnual`, que tiene prioridad. */
  montoFinal?: number | null;
  /** TNA/CFT en porcentaje: la app calcula cuota y total con sistema francés. */
  tasaAnual?: number | null;
  fechaCompra: string;
  diaCierre?: number | null;
  diaVencimiento?: number | null;
}): PlannedInstallment[] {
  const total = financedTotal(
    params.montoTotal,
    params.sinInteres,
    params.montoFinal,
    params.tasaAnual,
    params.cantidad,
  );
  const montos = splitInstallments(total, params.cantidad);
  const fechas = installmentDates(params.fechaCompra, params.diaCierre, params.diaVencimiento, params.cantidad);

  return montos.map((monto, i) => ({ numero: i + 1, monto, fecha: fechas[i]! }));
}

import { describe, it, expect } from 'vitest';

import { householdBalance } from '../utils/householdBalance';

const money = (n: number) => `$${Math.round(n)}`;
const santiago = { id: 's', name: 'Santiago', isMe: true, spent: 112000 };
const ana = { id: 'a', name: 'Ana', isMe: false, spent: 72500 };

describe('householdBalance', () => {
  it('con dos personas, dice quién le debe a quién desde el punto de vista de quien mira', () => {
    expect(householdBalance([santiago, ana], 'octubre', money)).toEqual({
      title: 'Ana te debe $19750',
      sub: 'Para quedar mitad y mitad en octubre',
      debt: { fromId: 'a', toId: 's', fromName: 'Ana', toName: 'Santiago', amount: 19750 },
    });
    expect(householdBalance([{ ...santiago, isMe: false }, { ...ana, isMe: true }], 'octubre', money)?.title)
      .toBe('Le debés $19750 a Santiago');
  });

  it('descuenta lo ya saldado: un pago parcial deja lo que falta y el total deja parejos', () => {
    const parcial = householdBalance([{ ...santiago, settled: -10000 }, { ...ana, settled: 10000 }], 'octubre', money);
    expect(parcial?.title).toBe('Ana te debe $9750');
    expect(parcial?.debt?.amount).toBe(9750);
    const total = householdBalance([{ ...santiago, settled: -19750 }, { ...ana, settled: 19750 }], 'octubre', money);
    expect(total?.title).toBe('Están parejos este mes');
    expect(total?.debt).toBeUndefined();
  });

  it('no muestra nada si no hay gastos o hay una sola persona', () => {
    expect(householdBalance([{ ...santiago, spent: 0 }, { ...ana, spent: 0 }], 'octubre', money)).toBeNull();
    expect(householdBalance([santiago], 'octubre', money)).toBeNull();
  });

  it('con tres o más, una línea por persona y sin botón de saldar', () => {
    const r = householdBalance([
      { id: 'a', name: 'A', isMe: true, spent: 300 },
      { id: 'b', name: 'B', isMe: false, spent: 0 },
      { id: 'c', name: 'C', isMe: false, spent: 0 },
    ], 'octubre', money);
    expect(r?.sub).toBe('Vos: puso $200 de más · B: le faltan $100 · C: le faltan $100');
    expect(r?.debt).toBeUndefined();
  });
});

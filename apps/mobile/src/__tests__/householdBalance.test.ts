import { describe, it, expect } from 'vitest';

import { householdBalance } from '../utils/householdBalance';

const money = (n: number) => `$${Math.round(n)}`;

describe('householdBalance', () => {
  it('con dos personas, dice quién le debe a quién desde el punto de vista de quien mira', () => {
    const people = [
      { name: 'Santiago', isMe: true, spent: 112000 },
      { name: 'Ana', isMe: false, spent: 72500 },
    ];
    expect(householdBalance(people, 'octubre', money)).toEqual({
      title: 'Ana te debe $19750',
      sub: 'Para quedar mitad y mitad en octubre',
    });
    expect(householdBalance(people.map((p) => ({ ...p, isMe: !p.isMe })), 'octubre', money)?.title).toBe('Le debés $19750 a Santiago');
  });

  it('no muestra nada si no hay gastos o hay una sola persona', () => {
    expect(householdBalance([{ name: 'A', isMe: true, spent: 0 }, { name: 'B', isMe: false, spent: 0 }], 'octubre', money)).toBeNull();
    expect(householdBalance([{ name: 'A', isMe: true, spent: 500 }], 'octubre', money)).toBeNull();
  });

  it('avisa cuando están parejos', () => {
    expect(householdBalance([{ name: 'A', isMe: true, spent: 100 }, { name: 'B', isMe: false, spent: 100 }], 'octubre', money)?.title)
      .toBe('Están parejos este mes');
  });

  it('con tres o más, una línea por persona', () => {
    const r = householdBalance([
      { name: 'A', isMe: true, spent: 300 },
      { name: 'B', isMe: false, spent: 0 },
      { name: 'C', isMe: false, spent: 0 },
    ], 'octubre', money);
    expect(r?.sub).toBe('Vos: puso $200 de más · B: le faltan $100 · C: le faltan $100');
  });
});

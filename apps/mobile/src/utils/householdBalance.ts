export type BalancePerson = {
  id: string;
  name: string;
  isMe: boolean;
  /** Lo que pagó en gastos del hogar en el mes. */
  spent: number;
  /** Saldos del mes: lo que le pagó a otros menos lo que recibió ("Saldar"). */
  settled?: number;
};

export type HouseholdBalance = {
  title: string;
  sub: string;
  /** Con 2 personas y algo pendiente: quién le paga a quién y cuánto (para "Saldar"). */
  debt?: { fromId: string; toId: string; fromName: string; toName: string; amount: number };
};

/**
 * Cuánto falta para quedar mitad y mitad (partes iguales entre todos los
 * miembros) con lo que cada uno pagó en el mes, descontando lo ya saldado.
 * Con 2 personas, una frase desde el punto de vista de quien mira; con más,
 * una línea por persona. null si no hay nada que repartir.
 */
export function householdBalance(
  people: BalancePerson[],
  monthName: string,
  money: (n: number) => string,
): HouseholdBalance | null {
  const total = people.reduce((a, p) => a + p.spent, 0);
  if (people.length < 2 || total === 0) return null;
  const share = total / people.length;
  const ps = people.map((p) => ({ ...p, diff: p.spent + (p.settled ?? 0) - share }));
  if (ps.every((p) => Math.abs(p.diff) < 1)) return { title: 'Están parejos este mes', sub: 'Cada uno puso lo mismo.' };

  if (ps.length === 2) {
    const [a, b] = ps as [(typeof ps)[number], (typeof ps)[number]];
    const debtor = a.diff < 0 ? a : b;
    const creditor = debtor === a ? b : a;
    const owed = Math.round(Math.abs(debtor.diff) * 100) / 100;
    const amount = money(owed);
    const title = debtor.isMe
      ? `Le debés ${amount} a ${creditor.name}`
      : creditor.isMe
        ? `${debtor.name} te debe ${amount}`
        : `${debtor.name} le debe ${amount} a ${creditor.name}`;
    return {
      title,
      sub: `Para quedar mitad y mitad en ${monthName}`,
      debt: { fromId: debtor.id, toId: creditor.id, fromName: debtor.name, toName: creditor.name, amount: owed },
    };
  }

  // shortcut: con 3 o más solo se informa (sin "Saldar"); sumar quién le paga a quién si algún hogar lo necesita.
  const lines = ps
    .filter((p) => Math.abs(p.diff) >= 1)
    .map((p) => `${p.isMe ? 'Vos' : p.name}: ${p.diff > 0 ? `puso ${money(p.diff)} de más` : `le faltan ${money(-p.diff)}`}`);
  return { title: 'Para quedar parejos', sub: lines.join(' · ') };
}

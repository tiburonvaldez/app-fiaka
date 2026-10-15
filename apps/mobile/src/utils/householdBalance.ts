export type BalancePerson = { name: string; isMe: boolean; spent: number };

/**
 * Cuánto falta para quedar mitad y mitad (partes iguales entre todos los
 * miembros) con lo que cada uno pagó en el mes. Con 2 personas, una frase desde
 * el punto de vista de quien mira; con más, una línea por persona. null si no
 * hay nada que repartir.
 */
export function householdBalance(
  people: BalancePerson[],
  monthName: string,
  money: (n: number) => string,
): { title: string; sub: string } | null {
  const total = people.reduce((a, p) => a + p.spent, 0);
  if (people.length < 2 || total === 0) return null;
  const share = total / people.length;
  const ps = people.map((p) => ({ ...p, diff: p.spent - share }));
  if (ps.every((p) => Math.abs(p.diff) < 1)) return { title: 'Están parejos este mes', sub: 'Cada uno puso lo mismo.' };

  if (ps.length === 2) {
    const [a, b] = ps as [(typeof ps)[number], (typeof ps)[number]];
    const debtor = a.diff < 0 ? a : b;
    const creditor = debtor === a ? b : a;
    const amount = money(Math.abs(debtor.diff));
    const title = debtor.isMe
      ? `Le debés ${amount} a ${creditor.name}`
      : creditor.isMe
        ? `${debtor.name} te debe ${amount}`
        : `${debtor.name} le debe ${amount} a ${creditor.name}`;
    return { title, sub: `Para quedar mitad y mitad en ${monthName}` };
  }

  const lines = ps
    .filter((p) => Math.abs(p.diff) >= 1)
    .map((p) => `${p.isMe ? 'Vos' : p.name}: ${p.diff > 0 ? `puso ${money(p.diff)} de más` : `le faltan ${money(-p.diff)}`}`);
  return { title: 'Para quedar parejos', sub: lines.join(' · ') };
}

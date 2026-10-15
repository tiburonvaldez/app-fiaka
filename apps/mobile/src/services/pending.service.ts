import AsyncStorage from '@react-native-async-storage/async-storage';

import { formatCurrency, parseYMD, type Household, type User } from '@fiaka/shared';

import { AccountsService, type AccountBalance } from './accounts.service';
import { occurrenceDate } from './alerts.service';
import { HouseholdService, type Settlement } from './household.service';
import { RecurringService, type OccurrenceRow } from './recurring.service';

// Pendientes que piden una acción (bloque al abrir la app + sección del
// Inicio, prototipo aprobado el 2026-10-15): recurrentes por confirmar, pagos
// de "Saldar" donde falta tu cuenta, tarjetas que vencen en 2 días o menos y
// solicitudes para unirse al hogar (si sos admin). Los avisos de presupuesto
// no están: no piden hacer nada y siguen en la campanita.

type Base = {
  /** Estable mientras el pendiente exista: sirve para saber si ya se mostró en el bloque. */
  key: string;
  overline: string;
  title: string;
  sub: string;
  listTitle: string;
  listSub: string;
  listAction: string;
  /** false = todavía no llegó su fecha (aparece en la lista pero no hace saltar el bloque). */
  due: boolean;
};

export type PendingItem =
  | (Base & { kind: 'recurrent'; occurrence: OccurrenceRow; amount: number; variable: boolean })
  | (Base & { kind: 'settlement'; settlement: Settlement; iPaid: boolean })
  | (Base & { kind: 'card'; card: AccountBalance; amount: number })
  | (Base & { kind: 'join'; householdId: string; userId: string; name: string });

const SHOWN_KEY = 'fiaka_pending_shown';
const CARD_DAYS = 2;
const money = (n: number) => formatCurrency(n, 'ARS');
const firstName = (n: string | null | undefined) => (n ?? '').trim().split(' ')[0] || 'Un miembro';

function daysUntil(date: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

async function loadRecurrents(userId: string, householdId: string | null): Promise<OccurrenceRow[]> {
  const out: OccurrenceRow[] = [];
  for (const [u, h] of [[userId, null], [null, householdId]] as const) {
    if (!u && !h) continue;
    try {
      await RecurringService.ensureOccurrencesForCurrentPeriod(u, h);
      out.push(...(await RecurringService.getPendingOccurrences(u, h)));
    } catch { /* un plus: si falla, no bloquea el resto */ }
  }
  return out;
}

async function readShown(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(SHOWN_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export const PendingService = {
  async load(user: User, household: Household | null): Promise<PendingItem[]> {
    const hhId = household?.id ?? null;
    const isAdmin = household?.admin_user_id === user.id;
    const [recs, balances, settles, members, joins] = await Promise.all([
      loadRecurrents(user.id, hhId),
      AccountsService.getBalances().catch(() => [] as AccountBalance[]),
      hhId ? HouseholdService.getPendingSettlements(hhId, user.id).catch(() => [] as Settlement[]) : Promise.resolve([] as Settlement[]),
      hhId ? HouseholdService.getMembers(hhId).catch(() => []) : Promise.resolve([]),
      hhId && isAdmin ? HouseholdService.getPendingMembers(hhId).catch(() => []) : Promise.resolve([]),
    ]);
    const nameOf = (id: string) =>
      firstName((members as { user_id: string; users: { nombre: string } | null }[]).find((m) => m.user_id === id)?.users?.nombre);

    const cards: PendingItem[] = balances
      .filter((c) => c.tipo === 'credito' && c.proximo_vencimiento && (c.a_pagar_proximo ?? 0) > 0)
      .map((c) => ({ card: c, d: daysUntil(parseYMD(c.proximo_vencimiento!)) }))
      .filter(({ d }) => d >= 0 && d <= CARD_DAYS)
      .map(({ card, d }) => {
        const amount = card.a_pagar_proximo ?? 0;
        const when = d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`;
        return {
          kind: 'card' as const, card, amount, due: true,
          key: `card-${card.payment_method_id}-${card.proximo_vencimiento}`,
          overline: `TARJETA · VENCE ${when.toUpperCase()}`,
          title: card.nombre,
          sub: 'Si ya la pagaste, elegí de qué cuenta salió.',
          listTitle: `${card.nombre} vence ${when}`,
          listSub: `A pagar ${money(amount)}`,
          listAction: 'Ya pagué',
        };
      });

    const settlements: PendingItem[] = settles.map((st) => {
      const iPaid = st.from_user_id === user.id;
      const other = nameOf(iPaid ? st.to_user_id : st.from_user_id);
      const title = iPaid ? `Le pagaste ${money(st.monto)} a ${other}` : `${other} te pagó ${money(st.monto)}`;
      return {
        kind: 'settlement' as const, settlement: st, iPaid, due: true,
        key: `settle-${st.id}`,
        overline: 'PAGO ENTRE USTEDES',
        title,
        sub: `Lo marcó ${other}. Elegí ${iPaid ? 'de qué cuenta salió' : 'en qué cuenta te entró'}.`,
        listTitle: title,
        listSub: iPaid ? 'Falta elegir de qué cuenta salió' : 'Falta elegir en qué cuenta entró',
        listAction: 'Elegir cuenta',
      };
    });

    const recurrents: PendingItem[] = recs
      .map((occ) => ({ occ, d: daysUntil(occurrenceDate(occ)) }))
      .sort((a, b) => a.d - b.d)
      .map(({ occ, d }) => {
        const label = occ.template.descripcion ?? occ.template.categories?.nombre ?? 'Recurrente';
        const variable = occ.template.monto_variable;
        const amount = Number(occ.suggested_monto ?? occ.template.monto);
        const day = occurrenceDate(occ).getDate();
        const when = d < 0 ? `venció el ${day}` : d === 0 ? 'vence hoy' : `vence el ${day}`;
        return {
          kind: 'recurrent' as const, occurrence: occ, amount, variable, due: d <= 0,
          key: `rec-${occ.id}`,
          overline: `RECURRENTE · ${when.toUpperCase()}`,
          title: label,
          sub: variable ? 'Cambia cada mes: revisá el monto y confirmalo.' : `Se confirma por ${money(amount)}.`,
          listTitle: label,
          listSub: `${variable ? '~' : ''}${money(amount)} · ${when}`,
          listAction: 'Confirmar',
        };
      });

    const requests: PendingItem[] = (joins as { user_id: string; users: { nombre: string } | null }[]).map((j) => {
      const name = firstName(j.users?.nombre);
      return {
        kind: 'join' as const, householdId: hhId!, userId: j.user_id, name, due: true,
        key: `join-${hhId}-${j.user_id}`,
        overline: `${(household?.nombre ?? 'Hogar').toUpperCase()} · SOLICITUD`,
        title: `${name} quiere unirse`,
        sub: `Usó el código de invitación. Si lo aceptás, va a ver los gastos de ${household?.nombre ?? 'tu hogar'}.`,
        listTitle: `${name} quiere unirse`,
        listSub: `Solicitud para ${household?.nombre ?? 'tu hogar'}`,
        listAction: 'Ver',
      };
    });

    // Lo más urgente primero; las recurrentes que todavía no vencen, al final.
    return [
      ...cards,
      ...recurrents.filter((r) => r.due),
      ...settlements,
      ...requests,
      ...recurrents.filter((r) => !r.due),
    ];
  },

  /** Los que ya llegaron y nunca se mostraron en el bloque: son los que lo hacen aparecer al abrir la app. */
  async getNew(items: PendingItem[]): Promise<PendingItem[]> {
    const shown = await readShown();
    return items.filter((i) => i.due && !shown.has(i.key));
  },

  /** Anota que se mostraron (los que ya no existen se olvidan). */
  async markShown(shownNow: PendingItem[], all: PendingItem[]): Promise<void> {
    const prev = await readShown();
    const alive = new Set(all.map((i) => i.key));
    const next = [...prev].filter((k) => alive.has(k));
    for (const i of shownNow) if (!next.includes(i.key)) next.push(i.key);
    await AsyncStorage.setItem(SHOWN_KEY, JSON.stringify(next)).catch(() => {});
  },
};

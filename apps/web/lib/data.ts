import { cache } from 'react';
import { cookies } from 'next/headers';

import { createClient } from './supabase/server';

// El tipo del cliente sale de la librería (las versiones de @supabase/ssr y supabase-js difieren en los genéricos).
type DB = Awaited<ReturnType<typeof createClient>>;

export type Context = {
  user: { id: string; email: string; nombre: string };
  household: { id: string; nombre: string; tipo: string } | null;
  /** Personal u Hogar (selector del lateral, guardado en una cookie). */
  scope: 'personal' | 'hogar';
};

export type Tx = {
  id: string;
  fecha: string;
  monto: number;
  tipo: 'ingreso' | 'egreso';
  descripcion: string | null;
  categoria: string | null;
  color: string | null;
  cuenta: string | null;
  persona: string | null;
  cuota: string | null;
};

export const SCOPE_COOKIE = 'fiaka_ctx';

/** Un cliente por pedido (lo comparten el layout y la página). */
export const getSupabase = cache(createClient);

/** Usuario, hogar y contexto elegido. null si no hay sesión. Se calcula una vez por pedido. */
export const getContext = cache(async (): Promise<Context | null> => {
  const supabase = await getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from('users').select('nombre').eq('id', user.id).maybeSingle(),
    supabase.from('household_members').select('households(id, nombre, tipo)').eq('user_id', user.id).eq('estado', 'aceptado').maybeSingle(),
  ]);
  const household = (membership?.households as { id: string; nombre: string; tipo: string } | null) ?? null;
  const wanted = (await cookies()).get(SCOPE_COOKIE)?.value;

  return {
    user: { id: user.id, email: user.email ?? '', nombre: profile?.nombre ?? '' },
    household,
    scope: wanted === 'hogar' && household ? 'hogar' : 'personal',
  };
});

export async function getBalances(supabase: DB) {
  const { data, error } = await supabase.rpc('get_account_balances');
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...r,
    saldo: r.saldo === null ? null : Number(r.saldo),
    a_pagar_proximo: r.a_pagar_proximo === null ? null : Number(r.a_pagar_proximo),
  }));
}

function scoped<T extends { eq: (col: string, v: string) => T }>(q: T, ctx: Context): T {
  return ctx.scope === 'hogar' && ctx.household ? q.eq('household_id', ctx.household.id) : q.eq('user_id', ctx.user.id);
}

/** Movimientos en pesos entre dos fechas (YYYY-MM-DD), más nuevos primero. */
export async function getTransactions(supabase: DB, ctx: Context, from: string, to: string): Promise<Tx[]> {
  const base = supabase
    .from('transactions')
    .select('id, fecha, monto, tipo, descripcion, cuota_numero, categories(nombre, color), payment_methods(nombre), users(nombre), installment_plans(cantidad_cuotas)')
    .is('deleted_at', null)
    .eq('moneda', 'ARS')
    .gte('fecha', from)
    .lte('fecha', to)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false });
  const { data, error } = await scoped(base, ctx);
  if (error) throw error;

  return (data ?? []).map((r) => {
    const cat = r.categories as { nombre: string; color: string } | null;
    const plan = r.installment_plans as { cantidad_cuotas: number } | null;
    return {
      id: r.id,
      fecha: r.fecha,
      monto: Number(r.monto),
      tipo: r.tipo === 'ingreso' ? 'ingreso' : 'egreso',
      descripcion: r.descripcion,
      categoria: cat?.nombre ?? null,
      color: cat?.color ?? null,
      cuenta: (r.payment_methods as { nombre: string } | null)?.nombre ?? null,
      persona: ((r.users as { nombre: string } | null)?.nombre ?? '').split(' ')[0] || null,
      cuota: r.cuota_numero && plan ? `${r.cuota_numero}/${plan.cantidad_cuotas}` : null,
    };
  });
}

/** Ingresos y egresos de los últimos `months` meses (el actual incluido), del más viejo al más nuevo. */
export async function getMonthlyTotals(supabase: DB, ctx: Context, months = 12) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
  const from = ymd(start);
  const to = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const base = supabase.from('transactions').select('fecha, monto, tipo').is('deleted_at', null).eq('moneda', 'ARS').gte('fecha', from).lte('fecha', to);
  const { data, error } = await scoped(base, ctx);
  if (error) throw error;

  const buckets = Array.from({ length: months }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    return { key: ymd(d).slice(0, 7), label: MONTHS_SHORT[d.getMonth()] ?? '', ingresos: 0, egresos: 0 };
  });
  for (const r of data ?? []) {
    const b = buckets.find((x) => x.key === r.fecha.slice(0, 7));
    if (!b) continue;
    if (r.tipo === 'ingreso') b.ingresos += Number(r.monto);
    else b.egresos += Number(r.monto);
  }
  return buckets;
}

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Primer y último día del mes "YYYY-MM" (o del actual). */
export function monthRange(ym?: string | null) {
  const now = new Date();
  const [y, m] = ym && /^\d{4}-\d{2}$/.test(ym) ? ym.split('-').map(Number) as [number, number] : [now.getFullYear(), now.getMonth() + 1];
  const first = new Date(y, m - 1, 1);
  return {
    key: `${y}-${String(m).padStart(2, '0')}`,
    from: ymd(first),
    to: ymd(new Date(y, m, 0)),
    label: `${MONTHS[m - 1]} ${y}`,
    prev: ymd(new Date(y, m - 2, 1)).slice(0, 7),
    next: ymd(new Date(y, m, 1)).slice(0, 7),
    isCurrent: y === now.getFullYear() && m === now.getMonth() + 1,
  };
}

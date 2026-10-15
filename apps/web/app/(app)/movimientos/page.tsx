import Link from 'next/link';

import { Icon } from '@/components/Icon';
import { getContext, getSupabase, getTransactions, monthRange } from '@/lib/data';

import { MovTable } from './MovTable';

export default async function MovimientosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const ctx = (await getContext())!;
  const supabase = await getSupabase();
  const m = monthRange(mes);
  const txs = await getTransactions(supabase, ctx, m.from, m.to);
  const title = m.label.charAt(0).toUpperCase() + m.label.slice(1);

  return (
    <>
      <header className="top">
        <div>
          <div className="eyebrow">{title}{ctx.scope === 'hogar' ? ' · Gastos del hogar' : ''} · {txs.length} movimientos</div>
          <h1>Movimientos</h1>
        </div>
        <div className="tools">
          <Link className="btn" href={`/movimientos?mes=${m.prev}`} aria-label="Mes anterior"><Icon name="chevLeft" /></Link>
          <span className="btn" aria-live="polite" style={{ cursor: 'default' }}>{title}</span>
          {m.isCurrent ? (
            <span className="btn" aria-disabled="true" style={{ opacity: 0.4 }}><Icon name="chev" /></span>
          ) : (
            <Link className="btn" href={`/movimientos?mes=${m.next}`} aria-label="Mes siguiente"><Icon name="chev" /></Link>
          )}
        </div>
      </header>
      <MovTable rows={txs} showPerson={ctx.scope === 'hogar'} />
    </>
  );
}

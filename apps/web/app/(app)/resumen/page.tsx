import Link from 'next/link';

import { Bars, Donut } from '@/components/Charts';
import { Icon } from '@/components/Icon';
import { getBalances, getContext, getMonthlyTotals, getSupabase, getTransactions, monthRange, MONTHS, type Tx } from '@/lib/data';
import { longToday, money, pct, plain, shortDate } from '@/lib/format';

const OTHERS = 'var(--c-otras)';

function Big({ n }: { n: number }) {
  return <><span className="cur">$</span>{plain(Math.abs(n))}</>;
}

function MovRow({ t, showPerson }: { t: Tx; showPerson: boolean }) {
  const meta = [t.categoria, t.cuenta, t.cuota ? `Cuota ${t.cuota}` : null, showPerson ? t.persona : null].filter(Boolean).join(' · ');
  return (
    <div className="li">
      <span className="tile"><i className="dot" style={{ background: t.color ?? 'var(--text-3)', width: 9, height: 9 }} /></span>
      <div className="lt">
        <b>{t.descripcion || t.categoria || 'Movimiento'}</b>
        <span className={`amt end${t.tipo === 'ingreso' ? ' pos' : ''}`}>{money(t.tipo === 'ingreso' ? t.monto : -t.monto, true)}</span>
        <small>{meta}</small>
        <small className="end">{shortDate(t.fecha)}</small>
      </div>
    </div>
  );
}

export default async function ResumenPage() {
  const ctx = (await getContext())!;
  const supabase = await getSupabase();
  const m = monthRange();
  const prevM = monthRange(m.prev);
  const today = new Date();
  const day = today.getDate();
  const hogar = ctx.scope === 'hogar';

  const [txs, months, balances] = await Promise.all([
    getTransactions(supabase, ctx, prevM.from, m.to),
    getMonthlyTotals(supabase, ctx),
    hogar ? Promise.resolve([]) : getBalances(supabase).catch(() => []),
  ]);

  const thisMonth = txs.filter((t) => t.fecha >= m.from);
  const gastos = thisMonth.filter((t) => t.tipo === 'egreso');
  const gastado = gastos.reduce((a, t) => a + t.monto, 0);
  const entro = thisMonth.filter((t) => t.tipo === 'ingreso').reduce((a, t) => a + t.monto, 0);
  const prevSameDay = txs
    .filter((t) => t.tipo === 'egreso' && t.fecha >= prevM.from && t.fecha < m.from && Number(t.fecha.slice(8, 10)) <= day)
    .reduce((a, t) => a + t.monto, 0);
  const delta = prevSameDay > 0 ? Math.round(((gastado - prevSameDay) / prevSameDay) * 100) : null;
  const mes = MONTHS[today.getMonth()] ?? '';
  const mesPrev = prevM.label.split(' ')[0];

  // Cuentas (personal)
  const cuentas = balances.filter((b) => b.tipo !== 'credito');
  const tarjetas = balances.filter((b) => b.tipo === 'credito' && (b.a_pagar_proximo ?? 0) > 0);
  const disponible = cuentas.reduce((a, b) => a + (b.saldo ?? 0), 0);
  const aPagar = tarjetas.reduce((a, b) => a + (b.a_pagar_proximo ?? 0), 0);
  const proxVenc = tarjetas.map((t) => t.proximo_vencimiento).filter(Boolean).sort()[0] ?? null;

  // Categorías del mes: top 5 + "Otras"
  const byCat = new Map<string, { n: string; v: number; c: string }>();
  for (const t of gastos) {
    const key = t.categoria ?? 'Sin categoría';
    const cur = byCat.get(key) ?? { n: key, v: 0, c: t.color ?? OTHERS };
    cur.v += t.monto;
    byCat.set(key, cur);
  }
  const sorted = [...byCat.values()].sort((a, b) => b.v - a.v);
  const cats = sorted.length > 6
    ? [...sorted.slice(0, 5), { n: `Otras (${sorted.length - 5})`, v: sorted.slice(5).reduce((a, x) => a + x.v, 0), c: OTHERS }]
    : sorted;

  // Hogar: quién puso cuánto en el mes
  const porPersona = new Map<string, number>();
  for (const t of gastos) porPersona.set(t.persona ?? 'Alguien', (porPersona.get(t.persona ?? 'Alguien') ?? 0) + t.monto);

  const eyebrow = hogar ? `${ctx.household?.nombre} · ${m.label.charAt(0).toUpperCase()}${m.label.slice(1)}` : longToday();

  return (
    <>
      <header className="top">
        <div><div className="eyebrow">{eyebrow}</div><h1>Resumen</h1></div>
      </header>

      <section className="panel strip s4" aria-label="Indicadores del mes">
        {hogar ? (
          <>
            <div className="cell"><div className="lbl">Gastado por el hogar</div><div className="val"><Big n={gastado} /></div><div className="note">En {mes}, al día {day}</div></div>
            <div className="cell"><div className="lbl">Gastos cargados</div><div className="val">{gastos.length}</div><div className="note">Entre todos los miembros</div></div>
            <div className="cell"><div className="lbl">Promedio por día</div><div className="val"><Big n={day ? gastado / day : 0} /></div><div className="note">Días transcurridos del mes</div></div>
          </>
        ) : (
          <>
            <div className="cell"><div className="lbl">Disponible</div><div className="val"><Big n={disponible} /></div><div className="note">Efectivo y cuentas, sin tarjetas</div></div>
            <div className="cell"><div className="lbl">Entró en {mes}</div><div className="val"><Big n={entro} /></div><div className="note">Balance del mes <span className={entro - gastado >= 0 ? 'pos' : 'neg'}>{money(entro - gastado, true)}</span></div></div>
            <div className="cell"><div className="lbl">Tarjetas a pagar</div><div className="val"><Big n={aPagar} /></div><div className="note">{proxVenc ? `Vence el ${shortDate(proxVenc)}` : 'Sin resúmenes pendientes'}</div></div>
          </>
        )}
        <div className="cell">
          <div className="lbl">Gastado en {mes}</div>
          <div className="val"><Big n={gastado} /></div>
          <div className="note">
            {delta === null ? `Sin datos de ${mesPrev} para comparar` : (
              <><span className={`delta ${delta <= 0 ? 'pos' : 'neg'}`}><Icon name={delta <= 0 ? 'arrowDown' : 'arrowUp'} />{Math.abs(delta)}&nbsp;%</span> vs. {mesPrev} al día {day}</>
            )}
          </div>
        </div>
      </section>

      <div className="grid g21 mt">
        <section className="panel">
          <div className="ph">
            <div><h2>{hogar ? 'Gastos del hogar' : 'Ingresos y egresos'}</h2><p>Últimos 12 meses</p></div>
            <div className="legend">
              {!hogar && <span><i style={{ background: 'var(--in)' }} />Ingresos</span>}
              <span><i style={{ background: 'var(--out)' }} />Egresos</span>
            </div>
          </div>
          <Bars
            series={hogar ? [months.map((x) => x.egresos)] : [months.map((x) => x.ingresos), months.map((x) => x.egresos)]}
            labels={months.map((x) => x.label)}
            colors={hogar ? ['var(--out)'] : ['var(--in)', 'var(--out)']}
            names={hogar ? ['Egresos'] : ['Ingresos', 'Egresos']}
            dimLast
            label="Ingresos y egresos de los últimos 12 meses"
          />
          <p className="cap">El último mes va al día {day}, por eso se ve más tenue.</p>
        </section>

        {hogar ? (
          <section className="panel col">
            <div className="ph"><div><h2>Quién puso cuánto</h2><p>Gastos del hogar en {mes}</p></div></div>
            <div className="list">
              {[...porPersona.entries()].sort((a, b) => b[1] - a[1]).map(([p, v]) => (
                <div className="li" key={p}>
                  <span className="avatar" aria-hidden="true">{p.charAt(0).toUpperCase()}</span>
                  <div className="lt"><b>{p}</b><span className="amt end">{money(v)}</span><small>{pct(v, gastado)}&nbsp;% del total</small></div>
                </div>
              ))}
              {porPersona.size === 0 && <p className="cap">Todavía no hay gastos del hogar este mes.</p>}
            </div>
          </section>
        ) : (
          <section className="panel col">
            <div className="ph"><div><h2>Tus cuentas</h2><p>Saldos de hoy</p></div></div>
            <div className="list">
              {cuentas.map((c) => (
                <div className="li" key={c.payment_method_id}>
                  <span className="tile" style={{ color: 'var(--text-2)' }}><Icon name={c.tipo === 'efectivo' ? 'cash' : 'bank'} /></span>
                  <div className="lt"><b>{c.nombre}</b><span className={`amt end${(c.saldo ?? 0) < 0 ? ' neg' : ''}`}>{money(c.saldo ?? 0)}</span><small>{c.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'}</small></div>
                </div>
              ))}
              {tarjetas.map((c) => (
                <div className="li" key={c.payment_method_id}>
                  <span className="tile" style={{ color: 'var(--text-2)' }}><Icon name="card" /></span>
                  <div className="lt"><b>{c.nombre}</b><span className="amt end">{money(c.a_pagar_proximo ?? 0)}</span><small>A pagar{c.proximo_vencimiento ? ` el ${shortDate(c.proximo_vencimiento)}` : ''}</small></div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="grid g2 mt">
        <section className="panel">
          <div className="ph"><div><h2>Gasto por categoría</h2><p>{mes.charAt(0).toUpperCase() + mes.slice(1)}, al día {day}</p></div></div>
          {cats.length === 0 ? <p className="cap">Todavía no hay gastos este mes.</p> : (
            <div className="dwrap">
              <Donut items={cats} total={gastado} />
              <div className="legrows">
                {cats.map((it) => (
                  <div className="lr" key={it.n}>
                    <span className="chip"><i className="dot" style={{ background: it.c }} />{it.n}</span>
                    <span className="amt">{money(it.v)}</span>
                    <span className="p">{pct(it.v, gastado)}&nbsp;%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="ph">
            <div><h2>Últimos movimientos</h2></div>
            <Link className="lnk" href="/movimientos">Ver todos<Icon name="chev" /></Link>
          </div>
          <div className="list">
            {thisMonth.slice(0, 5).map((t) => <MovRow key={t.id} t={t} showPerson={hogar} />)}
            {thisMonth.length === 0 && <p className="cap">Todavía no hay movimientos este mes.</p>}
          </div>
        </section>
      </div>
    </>
  );
}

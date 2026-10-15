'use client';

import { useMemo, useState } from 'react';

import { Icon } from '@/components/Icon';
import type { Tx } from '@/lib/data';
import { money, shortDate } from '@/lib/format';

/** Sin tildes ni mayúsculas, para buscar "cafe" y encontrar "Café". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function MovTable({ rows, showPerson }: { rows: Tx[]; showPerson: boolean }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [cuenta, setCuenta] = useState('');
  const [tipo, setTipo] = useState<'' | 'ingreso' | 'egreso'>('');

  const cats = useMemo(() => [...new Set(rows.map((r) => r.categoria).filter((c): c is string => !!c))].sort(), [rows]);
  const cuentas = useMemo(() => [...new Set(rows.map((r) => r.cuenta).filter((c): c is string => !!c))].sort(), [rows]);

  const visibles = rows.filter((r) => {
    if (cat && r.categoria !== cat) return false;
    if (cuenta && r.cuenta !== cuenta) return false;
    if (tipo && r.tipo !== tipo) return false;
    if (!q.trim()) return true;
    const hay = fold([r.descripcion, r.categoria, r.cuenta, r.persona].filter(Boolean).join(' '));
    return hay.includes(fold(q.trim()));
  });
  const entro = visibles.filter((r) => r.tipo === 'ingreso').reduce((a, r) => a + r.monto, 0);
  const salio = visibles.filter((r) => r.tipo === 'egreso').reduce((a, r) => a + r.monto, 0);

  return (
    <section className="panel flush">
      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input className="ctl" type="search" placeholder="Buscar por descripción, categoría o cuenta" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="ctl" aria-label="Categoría" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {cats.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="ctl" aria-label="Cuenta" value={cuenta} onChange={(e) => setCuenta(e.target.value)}>
          <option value="">Todas las cuentas</option>
          {cuentas.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="ctl" aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option value="">Ingresos y egresos</option>
          <option value="ingreso">Ingresos</option>
          <option value="egreso">Egresos</option>
        </select>
      </div>
      <div className="tablewrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Cuenta</th><th>{showPerson ? 'Quién' : 'Detalle'}</th><th className="r">Monto</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((r) => (
              <tr key={r.id}>
                <td className="num muted">{shortDate(r.fecha)}</td>
                <td className="desc">{r.descripcion || r.categoria || 'Movimiento'}</td>
                <td>{r.categoria ? <span className="chip"><i className="dot" style={{ background: r.color ?? 'var(--text-3)' }} />{r.categoria}</span> : <span className="muted">—</span>}</td>
                <td className="muted">{r.cuenta ?? '—'}</td>
                <td className="muted">{showPerson ? (r.persona ?? '—') : r.cuota ? <span className="tag">Cuota {r.cuota}</span> : ''}</td>
                <td className={`r amt${r.tipo === 'ingreso' ? ' pos' : ''}`}>{money(r.tipo === 'ingreso' ? r.monto : -r.monto, true)}</td>
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr className="empty"><td colSpan={6}>{rows.length === 0 ? 'No hay movimientos este mes.' : 'Ningún movimiento coincide con la búsqueda.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="pfoot">
        <span><span className="num">{visibles.length}</span> de {rows.length} movimientos</span>
        <span>Entró <span className="num pos">{money(entro)}</span> · Salió <span className="num">{money(salio)}</span></span>
      </div>
    </section>
  );
}

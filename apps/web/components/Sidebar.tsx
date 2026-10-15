'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

import { Brand } from './Brand';
import { Icon, type IconName } from './Icon';
import { createClient } from '@/lib/supabase/client';

type NavItem = { href: string; label: string; icon: IconName; ready: boolean };
const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Panorama', items: [
    { href: '/resumen', label: 'Resumen', icon: 'resumen', ready: true },
    { href: '/analisis', label: 'Análisis', icon: 'analisis', ready: false },
  ] },
  { group: 'Finanzas', items: [
    { href: '/movimientos', label: 'Movimientos', icon: 'movimientos', ready: true },
    { href: '/cuentas', label: 'Cuentas y tarjetas', icon: 'cuentas', ready: false },
    { href: '/presupuestos', label: 'Presupuestos y objetivos', icon: 'presupuestos', ready: false },
    { href: '/hogar', label: 'Hogar', icon: 'hogar', ready: false },
  ] },
  { group: 'Herramientas', items: [
    { href: '/importar', label: 'Importar', icon: 'importar', ready: false },
    { href: '/reportes', label: 'Reportes', icon: 'reportes', ready: false },
  ] },
];

type Theme = 'system' | 'light' | 'dark';

export function Sidebar({ name, household, scope }: { name: string; household: string | null; scope: 'personal' | 'hogar' }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useState<Theme>('system');

  useEffect(() => {
    try {
      const t = localStorage.getItem('fiaka_theme');
      if (t === 'light' || t === 'dark') setTheme(t);
    } catch { /* sin almacenamiento: queda "Sistema" */ }
  }, []);

  function chooseTheme(t: Theme) {
    setTheme(t);
    try {
      if (t === 'system') { localStorage.removeItem('fiaka_theme'); delete document.documentElement.dataset.theme; }
      else { localStorage.setItem('fiaka_theme', t); document.documentElement.dataset.theme = t; }
    } catch { /* sin almacenamiento: vale solo para esta visita */ document.documentElement.dataset.theme = t === 'system' ? '' : t; }
  }

  function chooseScope(s: 'personal' | 'hogar') {
    document.cookie = `fiaka_ctx=${s}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  async function logout() {
    await createClient().auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <aside className={`side g-side${open ? ' open' : ''}`}>
      <div className="brand-row">
        <Link className="brand" href="/resumen" aria-label="Fiaka, ir a Resumen"><Brand /></Link>
        <button className="icon-btn only-m" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} aria-controls="sheet">
          <Icon name={open ? 'close' : 'menu'} />
        </button>
      </div>
      <div className="sheet" id="sheet">
        {household && (
          <div className="seg full" role="group" aria-label="Contexto">
            <button className={scope === 'personal' ? 'on' : ''} aria-pressed={scope === 'personal'} onClick={() => chooseScope('personal')}>Personal</button>
            <button className={scope === 'hogar' ? 'on' : ''} aria-pressed={scope === 'hogar'} onClick={() => chooseScope('hogar')}>Hogar</button>
          </div>
        )}
        <nav className="nav" aria-label="Secciones">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="grp">{g.group}</div>
              {g.items.map((it) => it.ready ? (
                <Link key={it.href} href={it.href} className={pathname.startsWith(it.href) ? 'on' : ''} aria-current={pathname.startsWith(it.href) ? 'page' : undefined} onClick={() => setOpen(false)}>
                  <Icon name={it.icon} /><span>{it.label}</span>
                </Link>
              ) : (
                <a key={it.href} aria-disabled="true" style={{ opacity: 0.55, cursor: 'default' }} title="Próximamente">
                  <Icon name={it.icon} /><span>{it.label}</span><span className="badge">Pronto</span>
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="foot">
          <button className="user" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-controls="userMenu">
            <span className="avatar" aria-hidden="true">{(name || 'F').charAt(0).toUpperCase()}</span>
            <span className="who"><b>{name || 'Tu cuenta'}</b><small>{household ? `Hogar ${household}` : 'Sin hogar'}</small></span>
            <Icon name="updown" />
          </button>
          {menu && (
            <div className="menu" id="userMenu" role="menu">
              <div className="menu-lbl">Apariencia</div>
              <div className="seg full" role="group" aria-label="Apariencia">
                {(['system', 'light', 'dark'] as const).map((t) => (
                  <button key={t} className={theme === t ? 'on' : ''} aria-pressed={theme === t} onClick={() => chooseTheme(t)}>
                    {t === 'system' ? 'Sistema' : t === 'light' ? 'Claro' : 'Oscuro'}
                  </button>
                ))}
              </div>
              <div className="menu-sep" />
              <button className="menu-item" role="menuitem" onClick={logout}><Icon name="logout" />Cerrar sesión</button>
              <Link className="menu-item" role="menuitem" href="/eliminar-cuenta"><Icon name="trash" />Eliminar cuenta</Link>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

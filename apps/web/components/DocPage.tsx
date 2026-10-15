import Link from 'next/link';

import { Brand } from './Brand';

/** Páginas públicas de texto: eliminar cuenta, términos, privacidad. */
export function DocPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="doc">
      <header>
        <Link className="brand" href="/" aria-label="Fiaka, inicio"><Brand /></Link>
      </header>
      <article className="doc-body">{children}</article>
      <footer className="doc-foot">
        © {new Date().getFullYear()} Fiaka · <Link href="/eliminar-cuenta">Eliminar cuenta</Link>
      </footer>
    </div>
  );
}

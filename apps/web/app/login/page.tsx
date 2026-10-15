import { Brand } from '@/components/Brand';
import { Icon } from '@/components/Icon';

import { safeNext } from '@/lib/legal';

import { LoginForm } from './LoginForm';

const FACTS = [
  'Cuentas, tarjetas y cuotas en una sola vista',
  'Lo tuyo y lo de tu hogar, por separado',
  'Los mismos datos que en la app, al instante',
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <section className="login" aria-label="Ingreso">
      <div className="login-l">
        <a className="brand" href="/login" aria-label="Fiaka"><Brand size={30} /></a>
        <div className="statement">
          <div className="eyebrow">Finanzas personales y del hogar</div>
          <h1>Tus finanzas, con la claridad de un estado de cuenta.</h1>
          <p>Cuentas, tarjetas, cuotas y presupuestos —los tuyos y los de tu hogar— consolidados en una sola vista.</p>
          <ul className="facts">
            {FACTS.map((f) => <li key={f}><Icon name="check" />{f}</li>)}
          </ul>
        </div>
        <div className="legal">© {new Date().getFullYear()} Fiaka</div>
      </div>
      <div className="login-r">
        <div className="card g-float">
          <h2>Iniciá sesión</h2>
          <p className="sub">Con la misma cuenta que usás en la app.</p>
          <LoginForm next={safeNext(next)} initialError={error === 'google' ? 'No se pudo entrar con Google. Probá de nuevo.' : null} />
        </div>
      </div>
    </section>
  );
}

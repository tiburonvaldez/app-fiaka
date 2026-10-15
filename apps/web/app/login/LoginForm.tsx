'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Icon } from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';

function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'El email o la contraseña no coinciden.';
  if (/email not confirmed/i.test(message)) return 'Todavía no confirmaste tu email: revisá tu casilla.';
  return 'No se pudo iniciar sesión. Probá de nuevo.';
}

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Completá tu email y tu contraseña.'); return; }
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(friendly(err.message));
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function google() {
    setError(null);
    const { error: err } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (err) setError('No se pudo abrir el ingreso con Google.');
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        <div className="fld">
          <label htmlFor="email">Email</label>
          <input
            className="inp" id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false}
            placeholder="nombre@ejemplo.com" value={email} onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!error && !email.trim()} aria-describedby="loginErr"
          />
        </div>
        <div className="fld">
          <div className="lrow">
            <label htmlFor="password">Contraseña</label>
            <button type="button" className="lnk" onClick={() => setForgot((f) => !f)}>¿Olvidaste tu contraseña?</button>
          </div>
          <div className="pw">
            <input
              className="inp" id="password" type={showPw ? 'text' : 'password'} autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPw}>
              <Icon name={showPw ? 'eyeoff' : 'eye'} />
            </button>
          </div>
        </div>
        {forgot && (
          <p className="hint"><Icon name="info" />Para recuperarla, abrí la app y tocá «¿Olvidaste tu contraseña?» en el ingreso.</p>
        )}
        <div className="err" id="loginErr" role="alert">{error ? <><Icon name="alert" />{error}</> : null}</div>
        <button className="btn primary lg" type="submit" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
      <div className="or"><span>o</span></div>
      <button type="button" className="btn lg google" onClick={google}>
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
          <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
        </svg>
        Continuar con Google
      </button>
    </>
  );
}

'use client';

import { useState } from 'react';

import { Icon } from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';

const WORD = 'ELIMINAR';

export function DeleteAccount({ email }: { email: string }) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'done'>('idle');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = typed.trim().toUpperCase() === WORD;

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: err } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (err) {
      setError('No se pudo eliminar la cuenta. Probá de nuevo en un rato.');
      setBusy(false);
      return;
    }
    // 'local': el usuario ya no existe en el servidor, solo queda borrar la sesión del navegador.
    await supabase.auth.signOut({ scope: 'local' });
    setStep('done');
  }

  if (step === 'done') {
    return <p className="doc-done" role="status"><Icon name="check" />Tu cuenta y tus datos se eliminaron. Gracias por haber usado Fiaka.</p>;
  }

  if (step === 'idle') {
    return (
      <>
        <p>Entraste como <b>{email}</b>.</p>
        <button type="button" className="btn danger" onClick={() => setStep('confirm')}>Eliminar mi cuenta</button>
      </>
    );
  }

  return (
    <form onSubmit={remove} noValidate>
      <label htmlFor="confirm">Para confirmar, escribí <b>{WORD}</b></label>
      <input
        className="inp" id="confirm" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus
        value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby="deleteErr"
      />
      <div className="err" id="deleteErr" role="alert">{error ? <><Icon name="alert" />{error}</> : null}</div>
      <div className="btnrow">
        <button type="button" className="btn" disabled={busy} onClick={() => { setStep('idle'); setTyped(''); setError(null); }}>Cancelar</button>
        <button type="submit" className="btn danger" disabled={busy || !ok}>{busy ? 'Eliminando…' : 'Eliminar definitivamente'}</button>
      </div>
    </form>
  );
}

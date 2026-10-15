import { NextResponse } from 'next/server';

import { createClient } from '@/lib/supabase/server';

// Vuelta del ingreso con Google: canjea el código por la sesión (cookies) una sola vez.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/resumen`);
  }
  return NextResponse.redirect(`${origin}/login?error=google`);
}

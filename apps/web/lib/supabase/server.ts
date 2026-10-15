import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@fiaka/database';

/** Cliente de Supabase con la sesión del usuario (cookies): todo pasa por RLS. */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies();
  // shortcut: @supabase/ssr 0.6 no encaja con los genéricos de supabase-js 2.10x; el objeto es un SupabaseClient común. Quitar el cast al actualizar @supabase/ssr.
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
          // En un Server Component no se pueden escribir cookies: lo hace el middleware.
          try { list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch { /* lectura */ }
        },
      },
    },
  ) as unknown as SupabaseClient<Database>;
}

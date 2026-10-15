import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@fiaka/database';

/** Cliente para el navegador (login con mail o Google). */
export function createClient(): SupabaseClient<Database> {
  // Mismo cast que en server.ts (versiones de @supabase/ssr y supabase-js).
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!) as unknown as SupabaseClient<Database>;
}

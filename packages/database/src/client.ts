import { createClient } from '@supabase/supabase-js';

import type { Database } from './database.types';

function createSupabaseClient() {
  const url = process.env['SUPABASE_URL'] ?? process.env['EXPO_PUBLIC_SUPABASE_URL'];
  const key = process.env['SUPABASE_ANON_KEY'] ?? process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY'];

  if (!url || !key) {
    throw new Error('SUPABASE_URL y SUPABASE_ANON_KEY son requeridos');
  }

  return createClient<Database>(url, key, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}

let _client: ReturnType<typeof createSupabaseClient> | null = null;

export function getSupabaseClient() {
  if (!_client) {
    _client = createSupabaseClient();
  }
  return _client;
}

export function createServerClient(serviceKey: string) {
  const url = process.env['SUPABASE_URL'];
  if (!url) throw new Error('SUPABASE_URL es requerido');

  return createClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Borrado real de la cuenta de quien llama (app y web). Los datos los borra
// `delete_account_data` (solo service_role); acá van los archivos y el usuario
// de auth, que arrastra en cascada el resto. Si algo falla a la mitad, volver a
// llamar termina el trabajo: cada paso se puede repetir.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonResponse({ error: 'Unauthorized' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: authError } = await asUser.auth.getUser();
  if (authError || !user) return jsonResponse({ error: 'Unauthorized' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data: photos, error: dataError } = await admin.rpc('delete_account_data', { p_user: user.id });
  if (dataError) {
    console.error('delete_account_data', dataError);
    return jsonResponse({ error: 'No se pudieron borrar los datos' }, 500);
  }

  // La base no deja borrar archivos por SQL. Un error acá no frena el borrado:
  // sin el usuario, los archivos quedan sin dueño y ya no se pueden pedir.
  const { data: avatars } = await admin.storage.from('avatars').list(user.id);
  if (avatars?.length) await admin.storage.from('avatars').remove(avatars.map((f) => `${user.id}/${f.name}`));
  if (photos?.length) await admin.storage.from('household-photos').remove(photos);

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('deleteUser', deleteError);
    return jsonResponse({ error: 'No se pudo eliminar la cuenta' }, 500);
  }

  return jsonResponse({ ok: true });
});

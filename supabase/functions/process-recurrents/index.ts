import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve(async (_req) => {
  const today = new Date();
  const dayOfMonth = today.getDate();
  const warningDay = dayOfMonth + 7;

  const { data: recurrents, error } = await supabase
    .from('transactions')
    .select('id, user_id, descripcion, monto, moneda, recurrencia_config')
    .eq('es_recurrente', true)
    .is('deleted_at', null);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const upcoming = (recurrents ?? []).filter((t) => {
    const config = t.recurrencia_config as { dia_del_mes: number } | null;
    if (!config) return false;
    return config.dia_del_mes >= dayOfMonth && config.dia_del_mes <= warningDay;
  });

  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('user_id, token, plataforma')
    .in('user_id', upcoming.map((t) => t.user_id));

  const notifications = upcoming.flatMap((transaction) => {
    const userTokens = (tokens ?? []).filter((tk) => tk.user_id === transaction.user_id);
    return userTokens.map((tk) => ({
      to: tk.token,
      title: 'Pago recurrente próximo',
      body: `"${transaction.descripcion ?? 'Sin descripción'}" vence en los próximos días`,
      data: { transaction_id: transaction.id, type: 'recurrente' },
    }));
  });

  if (notifications.length > 0) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(notifications),
    });
  }

  return new Response(
    JSON.stringify({ processed: upcoming.length, notifications_sent: notifications.length }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});

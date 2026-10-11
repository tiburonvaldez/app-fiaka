-- ============================================================
-- Fix: hallazgos del security advisor de Supabase (segunda pasada)
-- ============================================================

-- get_budget_spent y get_upcoming_recurrents eran SECURITY DEFINER sin
-- ningún chequeo de autorización propio: cualquier usuario autenticado
-- podía pasar el id de un presupuesto ajeno o el user_id de otra persona
-- y recibir sus datos, porque SECURITY DEFINER evita RLS por completo.
-- Se sacan las funciones y se recrean como SECURITY INVOKER (el default):
-- corren con los permisos de quien llama, así que las policies de RLS de
-- budgets/transactions ya restringen automáticamente qué puede ver cada
-- quien, sin duplicar esa lógica a mano dentro de la función.

drop function if exists public.get_budget_spent(uuid);

create function public.get_budget_spent(p_budget_id uuid)
returns numeric
language plpgsql
stable
set search_path to 'public'
as $function$
declare
  v_budget public.budgets;
  v_spent numeric;
begin
  select * into v_budget from public.budgets where id = p_budget_id;

  if v_budget.id is null then
    return 0;
  end if;

  select coalesce(sum(t.monto), 0) into v_spent
  from public.transactions t
  where t.categoria_id = v_budget.category_id
    and t.tipo = 'egreso'
    and t.deleted_at is null
    and date_trunc('month', t.fecha) = date_trunc('month', current_date)
    and (
      (v_budget.user_id is not null and t.user_id = v_budget.user_id)
      or
      (v_budget.household_id is not null and t.household_id = v_budget.household_id)
    );

  return v_spent;
end;
$function$;

-- get_upcoming_recurrents no se llama desde ningún lado del cliente hoy;
-- se saca el parámetro p_user_id (nunca debería haber sido posible pedir
-- las recurrentes de otro usuario) y se usa auth.uid() directamente.
drop function if exists public.get_upcoming_recurrents(uuid, integer);

create function public.get_upcoming_recurrents(p_days_ahead integer default 7)
returns setof transactions
language sql
stable
set search_path to 'public'
as $function$
  select * from public.transactions
  where user_id = auth.uid()
    and es_recurrente = true
    and deleted_at is null
    and (recurrencia_config->>'dia_del_mes')::int
      between extract(day from current_date)
      and extract(day from current_date + (p_days_ahead || ' days')::interval);
$function$;

-- Funciones de trigger: necesitan seguir siendo SECURITY DEFINER (corren
-- durante el alta de un usuario nuevo, antes de que exista una sesión
-- autenticada normal), pero les faltaba fijar search_path y no deberían
-- ser invocables directo por RPC — solo las debe disparar el trigger.
alter function public.handle_new_user() set search_path = public;
alter function public.seed_default_payment_methods() set search_path = public;

-- REVOKE ... FROM anon, authenticated no alcanza: en Postgres el rol PUBLIC
-- tiene EXECUTE otorgado por defecto en toda función nueva, y anon/authenticated
-- lo heredan de ahí. Hay que revocarlo de PUBLIC directamente. Esto no afecta
-- que el trigger las siga disparando — la ejecución vía trigger no pasa por el
-- chequeo de privilegio EXECUTE (ese chequeo es solo para invocación directa/RPC).
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.seed_default_payment_methods() from public;

-- Trigger genérico sin datos sensibles, pero se le fija search_path igual
-- por prolijidad (mismo criterio que el resto).
alter function public.update_updated_at() set search_path = public;

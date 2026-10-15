-- ============================================================
-- Ahorros separados de los objetivos (pedido del usuario, 2026-10-14)
--
-- Antes "ahorro" y "objetivo" eran lo mismo (subcategorías de Ahorro) y la
-- plata cargada en Ahorro a secas aparecía como "Ahorro general" mezclada con
-- las metas. Ahora:
--  · AHORRO   = plata guardada, como una cuenta. Se crea UNA vez con "¿cuánto
--               tenés ahorrado hoy?" (no resta de ninguna cuenta: es un ajuste),
--               se le aporta (egreso: cuenta como gasto, como siempre) y se le
--               puede retirar plata hacia una cuenta (no es ingreso).
--  · OBJETIVO = una meta con monto y fecha. Igual que antes.
-- Los dos siguen siendo subcategorías de Ahorro: los distingue es_ahorro.
-- ============================================================

alter table public.categories add column if not exists es_ahorro boolean not null default false;

-- Nota visible en el historial ("Monto inicial", "Retiro", "Retiro de Mi ahorro").
alter table public.savings_adjustments add column if not exists motivo text;
alter table public.balance_adjustments add column if not exists motivo text;

-- adjust_savings ahora acepta una nota. Se reemplaza la firma vieja (sin nota).
drop function if exists public.adjust_savings(uuid, numeric);

create or replace function public.adjust_savings(p_goal_id uuid, p_saldo_real numeric, p_motivo text default null)
returns numeric
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_actual numeric;
  v_diff numeric;
begin
  if p_saldo_real is null or p_saldo_real < 0 then
    raise exception 'El ahorro no puede ser negativo';
  end if;
  if not exists (select 1 from public.categories c where c.id = p_goal_id and c.user_id = auth.uid()) then
    raise exception 'Ahorro no encontrado';
  end if;

  v_actual := public.get_goal_saved(p_goal_id);
  v_diff := round(p_saldo_real - v_actual, 2);
  if v_diff <> 0 then
    insert into public.savings_adjustments (user_id, goal_id, monto, saldo_anterior, saldo_nuevo, motivo)
    values (auth.uid(), p_goal_id, v_diff, v_actual, p_saldo_real, p_motivo);
  end if;
  return v_diff;
end;
$function$;

revoke execute on function public.adjust_savings(uuid, numeric, text) from public, anon;
grant execute on function public.adjust_savings(uuid, numeric, text) to authenticated;

-- Retirar: baja el ahorro y sube la cuenta elegida, en una sola operación.
-- Son dos ajustes (no un ingreso): el Total no cambia y no entra en "entró".
create or replace function public.withdraw_savings(p_ahorro_id uuid, p_payment_method_id uuid, p_monto numeric)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_nombre text;
  v_ahorrado numeric;
  v_cuenta numeric;
begin
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto tiene que ser mayor a cero';
  end if;

  select c.nombre into v_nombre from public.categories c
  where c.id = p_ahorro_id and c.user_id = auth.uid() and c.es_ahorro;
  if v_nombre is null then
    raise exception 'Ahorro no encontrado';
  end if;

  if not exists (
    select 1 from public.payment_methods pm
    where pm.id = p_payment_method_id and pm.user_id = auth.uid() and pm.tipo <> 'credito' and not pm.archivado
  ) then
    raise exception 'Cuenta no encontrada';
  end if;

  v_ahorrado := public.get_goal_saved(p_ahorro_id);
  if p_monto > v_ahorrado then
    raise exception 'No podés retirar más de lo que tenés ahorrado';
  end if;

  select coalesce(b.saldo, 0) into v_cuenta from public.get_account_balances() b
  where b.payment_method_id = p_payment_method_id;

  insert into public.savings_adjustments (user_id, goal_id, monto, saldo_anterior, saldo_nuevo, motivo)
  values (auth.uid(), p_ahorro_id, -p_monto, v_ahorrado, v_ahorrado - p_monto, 'Retiro');

  insert into public.balance_adjustments (user_id, payment_method_id, monto, saldo_anterior, saldo_nuevo, motivo)
  values (auth.uid(), p_payment_method_id, p_monto, coalesce(v_cuenta, 0), coalesce(v_cuenta, 0) + p_monto, 'Retiro de ' || v_nombre);
end;
$function$;

revoke execute on function public.withdraw_savings(uuid, uuid, numeric) from public, anon;
grant execute on function public.withdraw_savings(uuid, uuid, numeric) to authenticated;

-- Historial de cuenta: igual que en 20261009000001, pero los ajustes traen su
-- nota como descripción (así un retiro se lee "Retiro de Mi ahorro").
create or replace function public.get_account_ledger(p_payment_method_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_pm public.payment_methods;
  v_opening numeric;
  v_rows jsonb;
begin
  select * into v_pm from public.payment_methods
  where id = p_payment_method_id and user_id = auth.uid();
  if v_pm.id is null then
    raise exception 'Cuenta no encontrada';
  end if;

  v_opening := v_pm.saldo_inicial
    + coalesce((select sum(case when t.tipo = 'ingreso' then t.monto else -t.monto end)
                from public.transactions t
                where t.payment_method_id = p_payment_method_id and t.deleted_at is null
                  and t.moneda = 'ARS' and t.fecha < p_from), 0)
    + coalesce((select sum(tr.monto) from public.transfers tr
                where tr.to_payment_method_id = p_payment_method_id and tr.deleted_at is null
                  and tr.moneda = 'ARS' and tr.fecha < p_from), 0)
    - coalesce((select sum(tr.monto) from public.transfers tr
                where tr.from_payment_method_id = p_payment_method_id and tr.deleted_at is null
                  and tr.moneda = 'ARS' and tr.fecha < p_from), 0)
    + coalesce((select sum(a.monto) from public.balance_adjustments a
                where a.payment_method_id = p_payment_method_id and a.fecha < p_from), 0);

  select coalesce(jsonb_agg(r order by r.fecha, r.created_at), '[]'::jsonb) into v_rows
  from (
    select t.id, 'movimiento' as kind, t.fecha, t.created_at,
      case when t.tipo = 'ingreso' then t.monto else -t.monto end as monto,
      t.tipo, t.descripcion,
      c.nombre as categoria, c.icono as categoria_icono, c.color as categoria_color,
      t.cuota_numero, ip.cantidad_cuotas, null::text as contraparte
    from public.transactions t
    left join public.categories c on c.id = t.categoria_id
    left join public.installment_plans ip on ip.id = t.installment_plan_id
    where t.payment_method_id = p_payment_method_id and t.deleted_at is null
      and t.moneda = 'ARS' and t.fecha between p_from and p_to

    union all

    select tr.id, 'transferencia', tr.fecha, tr.created_at,
      case when tr.to_payment_method_id = p_payment_method_id then tr.monto else -tr.monto end,
      null, tr.descripcion, null, null, null, null, null,
      other.nombre
    from public.transfers tr
    join public.payment_methods other on other.id =
      case when tr.to_payment_method_id = p_payment_method_id then tr.from_payment_method_id else tr.to_payment_method_id end
    where (tr.to_payment_method_id = p_payment_method_id or tr.from_payment_method_id = p_payment_method_id)
      and tr.deleted_at is null and tr.moneda = 'ARS' and tr.fecha between p_from and p_to

    union all

    select a.id, 'ajuste', a.fecha, a.created_at, a.monto,
      null, a.motivo, null, null, null, null, null, null
    from public.balance_adjustments a
    where a.payment_method_id = p_payment_method_id and a.fecha between p_from and p_to
  ) r;

  return jsonb_build_object('opening', v_opening, 'rows', v_rows);
end;
$$;

-- Mudanza: lo cargado en Ahorro a secas (el viejo "Ahorro general") pasa a un
-- ahorro "Mi ahorro" de cada usuario, con sus movimientos y ajustes. Los montos
-- no cambian. Solo movimientos personales (el hogar no usaba Ahorro a secas).
do $$
declare
  v_ahorro uuid;
  r record;
  v_new uuid;
begin
  select id into v_ahorro from public.categories where nombre = 'Ahorro' and es_sistema limit 1;
  for r in
    select distinct user_id from public.transactions
    where categoria_id = v_ahorro and household_id is null
    union
    select distinct user_id from public.savings_adjustments where goal_id is null
  loop
    insert into public.categories (nombre, color, icono, tipo, scope, user_id, household_id, parent_id, es_sistema, archivada, es_ahorro)
    values ('Mi ahorro', '#147A4A', 'wallet-outline', 'egreso', 'personal', r.user_id, null, v_ahorro, false, false, true)
    returning id into v_new;

    update public.transactions set categoria_id = v_new
    where categoria_id = v_ahorro and user_id = r.user_id and household_id is null;

    update public.savings_adjustments set goal_id = v_new
    where goal_id is null and user_id = r.user_id;
  end loop;
end $$;

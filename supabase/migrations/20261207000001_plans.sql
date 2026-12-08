-- Planes: Gratis · Premium · Pareja · Familia (todavía SIN cobro).
--
-- Los precios, funciones y límites viven en packages/shared/src/constants/plans.ts.
-- La base repite solo lo que necesita para hacer cumplir los límites de Gratis
-- (40 movimientos por mes, 3 gastos fijos, 1 tope). Si cambiás uno, cambialo
-- en los dos lados. El historial de 3 meses se oculta en la app: los datos
-- viejos NO se borran ni se esconden en la base.
--
-- Plan efectivo de una persona (private.effective_plan):
--   fundador (usuarios que ya existían)       → familia (no pierden nada de lo que tenían)
--   prueba de 14 días vigente                  → el plan que eligió probar
--   suscripción activa (hasta vacío o futuro)  → su plan
--   miembro aceptado de un hogar cuyo admin tiene Pareja/Familia → ese plan
--   si no                                      → gratis
-- La prueba vencida vuelve sola a Gratis por fecha: no hace falta un cron, no
-- se cobra nada y no se borra nada.

create table if not exists public.subscriptions (
  user_id uuid primary key references public.users(id) on delete cascade,
  plan text not null default 'gratis' check (plan in ('gratis', 'premium', 'pareja', 'familia')),
  estado text not null default 'gratis' check (estado in ('gratis', 'prueba', 'activa', 'vencida', 'cancelada')),
  periodo text check (periodo in ('mensual', 'anual')),
  prueba_inicio timestamptz,
  prueba_fin timestamptz,
  -- Fin del período pagado. Lo va a escribir el webhook de Mercado Pago (TODO, etapa de cobro).
  hasta timestamptz,
  fundador boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

-- Cada uno lee solo su fila. Nadie escribe desde el cliente: solo las RPC de
-- abajo (y, más adelante, la Edge Function del webhook con service_role).
drop policy if exists subscriptions_select_own on public.subscriptions;
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated using (user_id = auth.uid());

-- Usuarios que ya existen: fundadores (decisión del 2026-12-06).
insert into public.subscriptions (user_id, fundador)
select id, true from public.users
on conflict (user_id) do nothing;

-- ── Plan efectivo ─────────────────────────────────────────────────────────

create or replace function private.own_plan(p_uid uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((
    select case
      when s.fundador then 'familia'
      when s.estado = 'prueba' and s.prueba_fin > now() then s.plan
      when s.estado = 'activa' and (s.hasta is null or s.hasta > now()) then s.plan
      else 'gratis'
    end
    from public.subscriptions s
    where s.user_id = p_uid
  ), 'gratis');
$$;

create or replace function private.effective_plan(p_uid uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  with candidates as (
    select private.own_plan(p_uid) as plan
    union all
    -- Pareja/Familia cubre a los miembros aceptados del hogar del que paga.
    -- shortcut: no controla cuántos miembros entran (2 / 5); hacerlo al sumar el cobro.
    select p.plan
    from public.household_members m
    join public.households h on h.id = m.household_id
    cross join lateral (select private.own_plan(h.admin_user_id) as plan) p
    where m.user_id = p_uid
      and m.estado = 'aceptado'
      and p.plan in ('pareja', 'familia')
  )
  select plan
  from candidates
  order by array_position(array['gratis', 'premium', 'pareja', 'familia'], plan) desc
  limit 1;
$$;

-- ── RPCs para la app ──────────────────────────────────────────────────────

create or replace function public.get_my_plan()
returns json
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscriptions;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_sub from public.subscriptions where user_id = v_uid;

  return json_build_object(
    'plan', private.effective_plan(v_uid),
    'en_prueba', coalesce(v_sub.estado = 'prueba' and v_sub.prueba_fin > now(), false),
    'prueba_fin', v_sub.prueba_fin,
    'prueba_usada', v_sub.prueba_inicio is not null,
    'fundador', coalesce(v_sub.fundador, false),
    'periodo', v_sub.periodo
  );
end;
$$;

-- "Probar X": arranca la prueba de 14 días, sin tarjeta, una sola vez por
-- persona. Durante la prueba se puede cambiar de plan sin mover las fechas.
create or replace function public.start_trial(p_plan text)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscriptions;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_plan not in ('premium', 'pareja', 'familia') then
    raise exception 'invalid_plan';
  end if;

  select * into v_sub from public.subscriptions where user_id = v_uid for update;

  if v_sub.estado = 'prueba' and v_sub.prueba_fin > now() then
    update public.subscriptions set plan = p_plan, updated_at = now() where user_id = v_uid;
  elsif v_sub.prueba_inicio is not null then
    raise exception 'trial_used';
  else
    insert into public.subscriptions (user_id, plan, estado, prueba_inicio, prueba_fin)
    values (v_uid, p_plan, 'prueba', now(), now() + interval '14 days')
    on conflict (user_id) do update
      set plan = excluded.plan,
          estado = 'prueba',
          prueba_inicio = excluded.prueba_inicio,
          prueba_fin = excluded.prueba_fin,
          updated_at = now();
  end if;

  -- TODO(mail): el día 12 hay que mandar "Tu prueba termina en 2 días". Cuando
  -- haya SMTP propio: pg_cron diario que lea
  --   select user_id from subscriptions
  --   where estado = 'prueba' and prueba_fin::date = (now() + interval '2 days')::date
  -- y llame a una Edge Function de mails. Hoy el aviso es solo dentro de la app
  -- (bottom sheet + notificación local).

  return public.get_my_plan();
end;
$$;

revoke all on function public.get_my_plan() from public, anon;
revoke all on function public.start_trial(text) from public, anon;
grant execute on function public.get_my_plan() to authenticated;
grant execute on function public.start_trial(text) to authenticated;

-- ── Límites de Gratis, del lado del servidor ──────────────────────────────
-- El error 'plan_limit:<nombre>' lo reconoce la app (src/utils/planLimit.ts)
-- y abre la pantalla de Planes con el mensaje del límite.

create or replace function private.enforce_gratis_limits()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_mes timestamptz := date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires';
begin
  -- Sin sesión = service_role / procesos internos: no se limitan.
  if v_uid is null or private.effective_plan(v_uid) <> 'gratis' then
    return new;
  end if;

  if tg_table_name = 'transactions' then
    -- Una compra en cuotas inserta una fila por cuota: cuenta como un solo movimiento.
    if coalesce(new.cuota_numero, 1) > 1 then
      return new;
    end if;
    select count(*) into v_count
    from public.transactions t
    where t.user_id = new.user_id
      and t.deleted_at is null
      and t.created_at >= v_mes
      and coalesce(t.cuota_numero, 1) = 1;
    if v_count >= 40 then
      raise exception 'plan_limit:movimientos_mes' using errcode = 'P0001';
    end if;

  elsif tg_table_name = 'recurring_templates' then
    select count(*) into v_count
    from public.recurring_templates r
    where r.activa
      and (
        (new.household_id is null and r.household_id is null and r.user_id = new.user_id)
        or (new.household_id is not null and r.household_id = new.household_id)
      );
    if v_count >= 3 then
      raise exception 'plan_limit:gastos_fijos' using errcode = 'P0001';
    end if;

  elsif tg_table_name = 'budgets' then
    select count(*) into v_count
    from public.budgets b
    where b.activo
      and (
        (new.household_id is null and b.household_id is null and b.user_id = new.user_id)
        or (new.household_id is not null and b.household_id = new.household_id)
      );
    if v_count >= 1 then
      raise exception 'plan_limit:topes' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists gratis_limit_transactions on public.transactions;
create trigger gratis_limit_transactions
  before insert on public.transactions
  for each row execute function private.enforce_gratis_limits();

drop trigger if exists gratis_limit_recurring on public.recurring_templates;
create trigger gratis_limit_recurring
  before insert on public.recurring_templates
  for each row execute function private.enforce_gratis_limits();

drop trigger if exists gratis_limit_budgets on public.budgets;
create trigger gratis_limit_budgets
  before insert on public.budgets
  for each row execute function private.enforce_gratis_limits();

-- ── Personas por plan ─────────────────────────────────────────────────────
-- El hogar entra en el plan de quien lo administra: Gratis y Premium 1,
-- Pareja 2, Familia 5 (fundadores = Familia). Se controla al ACEPTAR a
-- alguien (alta directa o approve_member), no al pedir unirse: la solicitud
-- queda pendiente hasta que el admin pase a un plan con lugar.
-- No saca a nadie que ya esté adentro.

create or replace function private.plan_seats(p_plan text)
returns int
language sql
immutable
as $$
  select case p_plan when 'familia' then 5 when 'pareja' then 2 else 1 end;
$$;

create or replace function private.enforce_household_seats()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_admin uuid;
  v_count int;
begin
  if auth.uid() is null or new.estado <> 'aceptado' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.estado = 'aceptado' then
    return new;
  end if;

  select admin_user_id into v_admin from public.households where id = new.household_id;
  -- Quien crea el hogar entra solo: siempre hay lugar para el admin.
  if v_admin = new.user_id then
    return new;
  end if;

  select count(*) into v_count
  from public.household_members m
  where m.household_id = new.household_id
    and m.estado = 'aceptado'
    and m.user_id <> new.user_id;

  if v_count >= private.plan_seats(private.own_plan(v_admin)) then
    raise exception 'plan_limit:personas' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists plan_seats_household_members on public.household_members;
create trigger plan_seats_household_members
  before insert or update of estado on public.household_members
  for each row execute function private.enforce_household_seats();

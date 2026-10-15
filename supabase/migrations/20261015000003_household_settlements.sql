-- ============================================================
-- "Saldar" en Hogar (pedido del usuario, 2026-10-15)
--
-- Un pago entre dos miembros para quedar mitad y mitad en un mes. Es un
-- movimiento de plata real: el que paga elige de qué cuenta sale y el que
-- cobra elige en qué cuenta entra. Cualquiera de los dos lo puede cargar;
-- el otro completa su cuenta después. Cada lado es un ajuste de saldo
-- (balance_adjustments): mueve la cuenta pero no es ingreso ni gasto, así
-- que no hay que tocar get_account_balances ni el historial de la cuenta.
--
-- Todo pasa por las funciones de abajo (SECURITY DEFINER con validación):
-- cada lado escribe un ajuste en una cuenta de OTRO usuario solo cuando ese
-- usuario la elige, y deshacer borra los dos lados aunque sean de usuarios
-- distintos.
-- ============================================================

create table if not exists public.household_settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  periodo date not null,
  from_user_id uuid not null references public.users(id) on delete cascade,
  to_user_id uuid not null references public.users(id) on delete cascade,
  monto numeric(14, 2) not null check (monto > 0),
  from_payment_method_id uuid references public.payment_methods(id) on delete set null,
  to_payment_method_id uuid references public.payment_methods(id) on delete set null,
  from_adjustment_id uuid references public.balance_adjustments(id) on delete set null,
  to_adjustment_id uuid references public.balance_adjustments(id) on delete set null,
  fecha date not null default current_date,
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (from_user_id <> to_user_id)
);

create index if not exists household_settlements_household_periodo_idx
  on public.household_settlements (household_id, periodo) where deleted_at is null;

alter table public.household_settlements enable row level security;

-- Solo lectura para los miembros; las escrituras van por las funciones.
create policy household_settlements_select_member on public.household_settlements
  for select to authenticated using (private.is_household_member(household_id));

-- Un lado del pago en la cuenta de quien llama (negativo si pagó, positivo si cobró).
create or replace function private.settlement_adjustment(p_payment_method_id uuid, p_monto numeric, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_saldo numeric;
  v_id uuid;
begin
  if not exists (
    select 1 from public.payment_methods pm
    where pm.id = p_payment_method_id and pm.user_id = auth.uid() and pm.tipo <> 'credito' and not pm.archivado
  ) then
    raise exception 'Cuenta no encontrada';
  end if;

  select coalesce(b.saldo, 0) into v_saldo from public.get_account_balances() b
  where b.payment_method_id = p_payment_method_id;

  insert into public.balance_adjustments (user_id, payment_method_id, monto, saldo_anterior, saldo_nuevo, motivo)
  values (auth.uid(), p_payment_method_id, p_monto, coalesce(v_saldo, 0), coalesce(v_saldo, 0) + p_monto, p_motivo)
  returning id into v_id;
  return v_id;
end;
$function$;

revoke execute on function private.settlement_adjustment(uuid, numeric, text) from public, anon, authenticated;

create or replace function public.settle_household(
  p_household_id uuid,
  p_other_user_id uuid,
  p_i_paid boolean,
  p_monto numeric,
  p_periodo date,
  p_payment_method_id uuid
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me uuid := auth.uid();
  v_other text;
  v_adj uuid;
  v_id uuid;
begin
  if v_me is null then raise exception 'Tenés que iniciar sesión'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto tiene que ser mayor a cero'; end if;
  if p_other_user_id = v_me
    or not exists (select 1 from public.household_members m where m.household_id = p_household_id and m.user_id = v_me and m.estado = 'aceptado')
    or not exists (select 1 from public.household_members m where m.household_id = p_household_id and m.user_id = p_other_user_id and m.estado = 'aceptado')
  then
    raise exception 'Miembro no encontrado';
  end if;

  select split_part(u.nombre, ' ', 1) into v_other from public.users u where u.id = p_other_user_id;
  v_adj := private.settlement_adjustment(
    p_payment_method_id,
    case when p_i_paid then -p_monto else p_monto end,
    case when p_i_paid then 'Le pagaste a ' else 'Te pagó ' end || coalesce(v_other, 'un miembro')
  );

  insert into public.household_settlements (
    household_id, periodo, from_user_id, to_user_id, monto,
    from_payment_method_id, to_payment_method_id, from_adjustment_id, to_adjustment_id, created_by
  ) values (
    p_household_id, date_trunc('month', p_periodo)::date,
    case when p_i_paid then v_me else p_other_user_id end,
    case when p_i_paid then p_other_user_id else v_me end,
    p_monto,
    case when p_i_paid then p_payment_method_id end,
    case when p_i_paid then null else p_payment_method_id end,
    case when p_i_paid then v_adj end,
    case when p_i_paid then null else v_adj end,
    v_me
  ) returning id into v_id;
  return v_id;
end;
$function$;

-- El otro miembro elige su cuenta (de dónde salió / dónde entró).
create or replace function public.complete_settlement(p_settlement_id uuid, p_payment_method_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me uuid := auth.uid();
  s public.household_settlements;
  v_other text;
begin
  select * into s from public.household_settlements where id = p_settlement_id and deleted_at is null for update;
  if s.id is null then raise exception 'Pago no encontrado'; end if;

  if s.from_user_id = v_me and s.from_payment_method_id is null then
    select split_part(u.nombre, ' ', 1) into v_other from public.users u where u.id = s.to_user_id;
    update public.household_settlements
      set from_payment_method_id = p_payment_method_id,
          from_adjustment_id = private.settlement_adjustment(p_payment_method_id, -s.monto, 'Le pagaste a ' || coalesce(v_other, 'un miembro'))
      where id = s.id;
  elsif s.to_user_id = v_me and s.to_payment_method_id is null then
    select split_part(u.nombre, ' ', 1) into v_other from public.users u where u.id = s.from_user_id;
    update public.household_settlements
      set to_payment_method_id = p_payment_method_id,
          to_adjustment_id = private.settlement_adjustment(p_payment_method_id, s.monto, 'Te pagó ' || coalesce(v_other, 'un miembro'))
      where id = s.id;
  else
    raise exception 'No tenés nada que completar en este pago';
  end if;
end;
$function$;

-- Deshacer: lo puede hacer cualquiera de los dos; saca la plata de las dos cuentas.
create or replace function public.undo_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me uuid := auth.uid();
  s public.household_settlements;
begin
  select * into s from public.household_settlements where id = p_settlement_id and deleted_at is null for update;
  if s.id is null or v_me not in (s.from_user_id, s.to_user_id) then raise exception 'Pago no encontrado'; end if;

  update public.household_settlements
    set deleted_at = now(), from_adjustment_id = null, to_adjustment_id = null
    where id = s.id;
  delete from public.balance_adjustments where id in (s.from_adjustment_id, s.to_adjustment_id);
end;
$function$;

revoke execute on function public.settle_household(uuid, uuid, boolean, numeric, date, uuid) from public, anon;
revoke execute on function public.complete_settlement(uuid, uuid) from public, anon;
revoke execute on function public.undo_settlement(uuid) from public, anon;
grant execute on function public.settle_household(uuid, uuid, boolean, numeric, date, uuid) to authenticated;
grant execute on function public.complete_settlement(uuid, uuid) to authenticated;
grant execute on function public.undo_settlement(uuid) to authenticated;

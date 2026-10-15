-- ============================================================
-- Ajustar ahorros (pedido del usuario, 2026-10-14)
--
-- Igual que "Ajustar saldo" en las cuentas (20261009000001): el usuario dice
-- cuánto tiene de verdad en un objetivo o en el "Ahorro general" y se guarda la
-- diferencia como un ajuste con historial. Un ajuste NO es ingreso ni egreso:
-- suma a lo ahorrado (y al Total del Inicio) pero no a gráficos, presupuestos
-- ni "entró / salió". Sirve, por ejemplo, para cargar lo que ya se tenía
-- ahorrado antes de usar Fiaka.
--
-- goal_id NULL = "Ahorro general" (lo guardado en la categoría Ahorro sin
-- elegir objetivo). Solo objetivos personales: los del hogar se ajustan con aportes.
-- ============================================================

create table if not exists public.savings_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  goal_id uuid references public.categories(id) on delete cascade,
  monto numeric(14,2) not null check (monto <> 0),   -- diferencia: + suma, − resta
  saldo_anterior numeric(14,2) not null,
  saldo_nuevo numeric(14,2) not null check (saldo_nuevo >= 0),
  fecha date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists savings_adjustments_user_goal_idx on public.savings_adjustments(user_id, goal_id);

alter table public.savings_adjustments enable row level security;

create policy "savings_adjustments_select_own" on public.savings_adjustments
  for select to authenticated using (user_id = auth.uid());

create policy "savings_adjustments_insert_own" on public.savings_adjustments
  for insert to authenticated with check (
    user_id = auth.uid()
    and (
      goal_id is null
      or exists (select 1 from public.categories c where c.id = goal_id and c.user_id = auth.uid())
    )
  );

create policy "savings_adjustments_delete_own" on public.savings_adjustments
  for delete to authenticated using (user_id = auth.uid());

-- Lo ahorrado en un objetivo ahora suma también sus ajustes.
create or replace function public.get_goal_saved(p_category_id uuid)
returns numeric
language sql
stable
set search_path to 'public'
as $function$
  select coalesce((
      select sum(t.monto) from public.transactions t
      where t.categoria_id = p_category_id and t.tipo = 'egreso' and t.deleted_at is null
    ), 0)
    + coalesce((
      select sum(a.monto) from public.savings_adjustments a
      where a.goal_id = p_category_id
    ), 0);
$function$;

-- Registra la diferencia contra lo ahorrado hoy. Se calcula acá (no en el
-- cliente) para no depender de un monto viejo que el celular tenga en pantalla.
create or replace function public.adjust_savings(p_goal_id uuid, p_saldo_real numeric)
returns numeric
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_actual numeric;
  v_diff numeric;
  v_ahorro uuid;
begin
  if p_saldo_real is null or p_saldo_real < 0 then
    raise exception 'El ahorro no puede ser negativo';
  end if;

  if p_goal_id is null then
    select id into v_ahorro from public.categories where nombre = 'Ahorro' and es_sistema limit 1;
    v_actual := coalesce((
        select sum(t.monto) from public.transactions t
        where t.categoria_id = v_ahorro and t.user_id = auth.uid() and t.tipo = 'egreso' and t.deleted_at is null
      ), 0)
      + coalesce((
        select sum(a.monto) from public.savings_adjustments a
        where a.goal_id is null and a.user_id = auth.uid()
      ), 0);
  else
    if not exists (select 1 from public.categories c where c.id = p_goal_id and c.user_id = auth.uid()) then
      raise exception 'Objetivo no encontrado';
    end if;
    v_actual := public.get_goal_saved(p_goal_id);
  end if;

  v_diff := round(p_saldo_real - v_actual, 2);
  if v_diff <> 0 then
    insert into public.savings_adjustments (user_id, goal_id, monto, saldo_anterior, saldo_nuevo)
    values (auth.uid(), p_goal_id, v_diff, v_actual, p_saldo_real);
  end if;
  return v_diff;
end;
$function$;

revoke execute on function public.adjust_savings(uuid, numeric) from public, anon;
grant execute on function public.adjust_savings(uuid, numeric) to authenticated;

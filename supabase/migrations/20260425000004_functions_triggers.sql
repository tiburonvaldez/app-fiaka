-- ============================================================
-- Función: crear perfil de usuario automáticamente al registrarse
-- ============================================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, email, nombre, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Función: generar código de invitación único de 6 dígitos
-- ============================================================
create or replace function public.generate_invite_code()
returns char(6) as $$
declare
  code char(6);
  exists_already boolean;
begin
  loop
    code := lpad(floor(random() * 1000000)::text, 6, '0');
    select exists(
      select 1 from public.households where codigo_invitacion = code
    ) into exists_already;
    exit when not exists_already;
  end loop;
  return code;
end;
$$ language plpgsql security definer;

-- ============================================================
-- Función: calcular gastos del mes por categoría para presupuestos
-- ============================================================
create or replace function public.get_budget_spent(
  p_budget_id uuid
)
returns numeric as $$
declare
  v_budget public.budgets;
  v_spent numeric;
begin
  select * into v_budget from public.budgets where id = p_budget_id;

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
$$ language plpgsql security definer stable;

-- ============================================================
-- Función: obtener recurrentes próximos a vencer
-- ============================================================
create or replace function public.get_upcoming_recurrents(
  p_user_id uuid,
  p_days_ahead int default 7
)
returns setof public.transactions as $$
  select * from public.transactions
  where user_id = p_user_id
    and es_recurrente = true
    and deleted_at is null
    and (recurrencia_config->>'dia_del_mes')::int
      between extract(day from current_date)
      and extract(day from current_date + (p_days_ahead || ' days')::interval);
$$ language sql security definer stable;

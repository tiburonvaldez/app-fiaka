-- ============================================================
-- Reescritura de recurrentes: plantilla + ocurrencias con estado
-- ============================================================
-- Reemplaza el flag es_recurrente/recurrencia_config en transactions
-- (que trataba a la fila plantilla como una transacción real y no
-- dejaba historial de qué meses se pagaron) por dos tablas:
--   recurring_templates   — la configuración, no es una transacción
--   recurring_occurrences — una fila por período con estado
--     pendiente / confirmada / omitida

-- ============================================================
-- TABLA: recurring_templates
-- ============================================================
create table public.recurring_templates (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  tipo text not null check (tipo in ('ingreso', 'egreso')),
  monto numeric(12, 2) not null check (monto > 0),
  moneda text not null default 'ARS' check (moneda in ('ARS', 'USD', 'EUR', 'otro')),
  categoria_id uuid not null references public.categories(id),
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  descripcion text,
  frecuencia text not null default 'mensual' check (frecuencia in ('mensual', 'anual')),
  dia_del_mes int not null check (dia_del_mes between 1 and 31),
  monto_variable boolean not null default false,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  check (household_id is not null or user_id is not null)
);

create index idx_recurring_templates_household_id on public.recurring_templates(household_id);
create index idx_recurring_templates_user_id on public.recurring_templates(user_id);
create index idx_recurring_templates_activa on public.recurring_templates(activa) where activa = true;

-- ============================================================
-- TABLA: recurring_occurrences
-- ============================================================
create table public.recurring_occurrences (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.recurring_templates(id) on delete cascade,
  periodo date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'confirmada', 'omitida')),
  monto_confirmado numeric(12, 2),
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (template_id, periodo)
);

create index idx_recurring_occurrences_template_id on public.recurring_occurrences(template_id);
create index idx_recurring_occurrences_estado on public.recurring_occurrences(estado);

-- ============================================================
-- RLS
-- ============================================================
alter table public.recurring_templates enable row level security;
alter table public.recurring_occurrences enable row level security;

-- Plantillas: mismo criterio que budgets/objetivos — cualquier miembro
-- del hogar puede verlas, solo el admin las crea/edita/borra.
create policy "recurring_templates_select" on public.recurring_templates
  for select using (
    user_id = auth.uid()
    or (household_id is not null and is_household_member(household_id))
  );

create policy "recurring_templates_insert" on public.recurring_templates
  for insert with check (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

create policy "recurring_templates_update" on public.recurring_templates
  for update using (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

create policy "recurring_templates_delete" on public.recurring_templates
  for delete using (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

-- Ocurrencias: cualquier miembro del hogar puede verlas, generarlas
-- (lazy, desde el cliente) y confirmarlas/omitirlas — no hace falta
-- ser admin para decir "ya pagué el alquiler este mes".
create policy "recurring_occurrences_select" on public.recurring_occurrences
  for select using (
    exists (
      select 1 from public.recurring_templates t
      where t.id = recurring_occurrences.template_id
        and (t.user_id = auth.uid() or (t.household_id is not null and is_household_member(t.household_id)))
    )
  );

create policy "recurring_occurrences_insert" on public.recurring_occurrences
  for insert with check (
    exists (
      select 1 from public.recurring_templates t
      where t.id = recurring_occurrences.template_id
        and (t.user_id = auth.uid() or (t.household_id is not null and is_household_member(t.household_id)))
    )
  );

create policy "recurring_occurrences_update" on public.recurring_occurrences
  for update using (
    exists (
      select 1 from public.recurring_templates t
      where t.id = recurring_occurrences.template_id
        and (t.user_id = auth.uid() or (t.household_id is not null and is_household_member(t.household_id)))
    )
  );

-- ============================================================
-- FUNCIONES: confirmar / deshacer una ocurrencia
-- ============================================================
-- SECURITY INVOKER a propósito (RLS de transactions/recurring_occurrences
-- protege según quien llama) — el único motivo de que esto sea una función
-- en vez de dos statements sueltos del cliente es la atomicidad: si falla
-- el insert de la transacción, no queremos que la ocurrencia haya quedado
-- marcada como confirmada sin transacción real detrás.
create function public.confirm_recurring_occurrence(
  p_occurrence_id uuid,
  p_monto numeric,
  p_fecha date default current_date
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_occ public.recurring_occurrences;
  v_tpl public.recurring_templates;
  v_tx_id uuid;
begin
  select * into v_occ from public.recurring_occurrences where id = p_occurrence_id;
  if v_occ.id is null then
    raise exception 'Ocurrencia no encontrada';
  end if;
  if v_occ.estado <> 'pendiente' then
    raise exception 'La ocurrencia ya fue procesada';
  end if;
  if p_monto <= 0 then
    raise exception 'El monto tiene que ser mayor a cero';
  end if;

  select * into v_tpl from public.recurring_templates where id = v_occ.template_id;

  insert into public.transactions (
    user_id, household_id, tipo, monto, moneda, categoria_id,
    payment_method_id, descripcion, fecha, es_recurrente, es_compartida, estado_sync
  ) values (
    auth.uid(), v_tpl.household_id, v_tpl.tipo, p_monto, v_tpl.moneda, v_tpl.categoria_id,
    v_tpl.payment_method_id, v_tpl.descripcion, p_fecha, false, v_tpl.household_id is not null, 'synced'
  ) returning id into v_tx_id;

  update public.recurring_occurrences
  set estado = 'confirmada', monto_confirmado = p_monto, transaction_id = v_tx_id, confirmed_at = now()
  where id = p_occurrence_id;

  return v_tx_id;
end;
$$;

create function public.undo_recurring_occurrence(p_occurrence_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_occ public.recurring_occurrences;
begin
  select * into v_occ from public.recurring_occurrences where id = p_occurrence_id;
  if v_occ.id is null or v_occ.estado <> 'confirmada' then
    raise exception 'No se puede deshacer esta ocurrencia';
  end if;

  -- soft delete, como toda transacción (nunca se borra físicamente)
  update public.transactions set deleted_at = now() where id = v_occ.transaction_id;

  update public.recurring_occurrences
  set estado = 'pendiente', monto_confirmado = null, transaction_id = null, confirmed_at = null
  where id = p_occurrence_id;
end;
$$;

-- ============================================================
-- MIGRACIÓN DE DATOS: transactions.es_recurrente=true → plantillas
-- ============================================================
-- La transacción histórica que ya generaron NO se toca — sigue en el
-- historial tal cual. Solo se copia su configuración a la tabla nueva.
-- No se generan ocurrencias retroactivas: arranca limpio desde acá.
insert into public.recurring_templates (
  household_id, user_id, tipo, monto, moneda, categoria_id, payment_method_id,
  descripcion, frecuencia, dia_del_mes, monto_variable, activa
)
select
  t.household_id,
  t.user_id,
  t.tipo,
  t.monto,
  t.moneda,
  t.categoria_id,
  t.payment_method_id,
  t.descripcion,
  coalesce(t.recurrencia_config->>'frecuencia', 'mensual'),
  coalesce((t.recurrencia_config->>'dia_del_mes')::int, extract(day from t.fecha)::int),
  false,
  true
from public.transactions t
where t.es_recurrente = true
  and t.deleted_at is null;

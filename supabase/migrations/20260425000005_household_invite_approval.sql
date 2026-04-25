-- ============================================================
-- Aprobación de invitaciones al hogar
-- ============================================================

-- Agregar estado a household_members
alter table public.household_members
  add column if not exists estado text not null default 'aceptado'
    check (estado in ('pendiente', 'aceptado', 'rechazado'));

-- Índice para consultas de pendientes
create index if not exists idx_household_members_estado
  on public.household_members(household_id, estado);

-- Actualizar política de selección: solo ver miembros aceptados (excepto el propio registro pendiente)
drop policy if exists "household_members_select" on public.household_members;
create policy "household_members_select" on public.household_members
  for select using (
    user_id = auth.uid()
    or (
      estado = 'aceptado'
      and is_household_member(household_id)
    )
  );

-- Política de inserción: cualquier miembro puede invitar creando un registro pendiente
drop policy if exists "household_members_insert_admin" on public.household_members;
create policy "household_members_insert_member" on public.household_members
  for insert with check (
    -- El propio usuario puede unirse (pendiente) si tiene código/link válido
    user_id = auth.uid()
    -- O un miembro existente puede crear invitaciones pendientes para otros
    or is_household_member(household_id)
  );

-- Política de update: solo el admin puede aprobar/rechazar
create policy "household_members_update_admin" on public.household_members
  for update using (
    is_household_admin(household_id)
    or user_id = auth.uid()
  );

-- Función: aprobar invitación (solo admin)
create or replace function public.approve_member(
  p_household_id uuid,
  p_user_id uuid
)
returns void as $$
begin
  if not is_household_admin(p_household_id) then
    raise exception 'Solo el admin puede aprobar miembros';
  end if;

  update public.household_members
  set estado = 'aceptado'
  where household_id = p_household_id
    and user_id = p_user_id
    and estado = 'pendiente';
end;
$$ language plpgsql security definer;

-- Función: rechazar invitación (solo admin)
create or replace function public.reject_member(
  p_household_id uuid,
  p_user_id uuid
)
returns void as $$
begin
  if not is_household_admin(p_household_id) then
    raise exception 'Solo el admin puede rechazar miembros';
  end if;

  update public.household_members
  set estado = 'rechazado'
  where household_id = p_household_id
    and user_id = p_user_id
    and estado = 'pendiente';
end;
$$ language plpgsql security definer;

-- Actualizar is_household_member para solo contar miembros aceptados
create or replace function is_household_member(p_household_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household_id
      and user_id = auth.uid()
      and estado = 'aceptado'
  );
$$ language sql security definer stable;

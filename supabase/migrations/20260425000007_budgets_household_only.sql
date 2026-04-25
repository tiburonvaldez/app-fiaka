-- ============================================================
-- Presupuestos: solo del hogar, solo el admin los crea
-- ============================================================

-- Actualizar restricción de budgets: household_id es requerido
-- Los presupuestos personales no existen — todos son del hogar
alter table public.budgets
  drop constraint if exists budgets_check,
  alter column household_id set not null;

-- Quitar la restricción que permitía user_id sin household_id
-- y reemplazarla: siempre necesita household_id
alter table public.budgets
  alter column user_id drop not null;

-- Actualizar políticas de presupuestos
drop policy if exists "budgets_select" on public.budgets;
drop policy if exists "budgets_insert" on public.budgets;
drop policy if exists "budgets_update" on public.budgets;
drop policy if exists "budgets_delete" on public.budgets;

-- Todos los miembros del hogar pueden ver los presupuestos
create policy "budgets_select" on public.budgets
  for select using (is_household_member(household_id));

-- Solo el admin puede crear presupuestos
create policy "budgets_insert" on public.budgets
  for insert with check (is_household_admin(household_id));

-- Solo el admin puede editar presupuestos
create policy "budgets_update" on public.budgets
  for update using (is_household_admin(household_id));

-- Solo el admin puede eliminar presupuestos
create policy "budgets_delete" on public.budgets
  for delete using (is_household_admin(household_id));

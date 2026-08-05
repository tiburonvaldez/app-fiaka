-- Habilita presupuestos personales (sin hogar). get_budget_spent ya soportaba
-- esta rama (user_id is not null and t.user_id = v_budget.user_id), pero
-- household_id era NOT NULL y las RLS solo cubrían el camino de hogar.
alter table public.budgets alter column household_id drop not null;

alter table public.budgets
  add constraint budgets_scope_check
  check (household_id is not null or user_id is not null);

create policy budgets_select_personal on public.budgets
  for select using (household_id is null and user_id = auth.uid());

create policy budgets_insert_personal on public.budgets
  for insert with check (household_id is null and user_id = auth.uid());

create policy budgets_update_personal on public.budgets
  for update using (household_id is null and user_id = auth.uid());

create policy budgets_delete_personal on public.budgets
  for delete using (household_id is null and user_id = auth.uid());

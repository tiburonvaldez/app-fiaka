-- ============================================================
-- Row Level Security — todas las tablas
-- ============================================================

-- Habilitar RLS
alter table public.users enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.categories enable row level security;
alter table public.payment_methods enable row level security;
alter table public.budgets enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_splits enable row level security;
alter table public.attachments enable row level security;
alter table public.debts enable row level security;
alter table public.push_tokens enable row level security;
alter table public.admin_logs enable row level security;

-- ============================================================
-- FUNCIÓN AUXILIAR: verificar si el usuario es miembro de un hogar
-- ============================================================
create or replace function is_household_member(p_household_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household_id
      and user_id = auth.uid()
  );
$$ language sql security definer stable;

-- ============================================================
-- FUNCIÓN AUXILIAR: verificar si el usuario es admin de un hogar
-- ============================================================
create or replace function is_household_admin(p_household_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household_id
      and user_id = auth.uid()
      and rol = 'admin'
  );
$$ language sql security definer stable;

-- ============================================================
-- RLS: users
-- ============================================================
create policy "users_select_own" on public.users
  for select using (id = auth.uid() or deleted_at is null);

create policy "users_select_household_members" on public.users
  for select using (
    exists (
      select 1 from public.household_members hm1
      join public.household_members hm2 on hm1.household_id = hm2.household_id
      where hm1.user_id = auth.uid() and hm2.user_id = public.users.id
    )
  );

create policy "users_insert_own" on public.users
  for insert with check (id = auth.uid());

create policy "users_update_own" on public.users
  for update using (id = auth.uid());

-- ============================================================
-- RLS: households
-- ============================================================
create policy "households_select_member" on public.households
  for select using (is_household_member(id));

create policy "households_insert_authenticated" on public.households
  for insert with check (auth.uid() is not null and admin_user_id = auth.uid());

create policy "households_update_admin" on public.households
  for update using (is_household_admin(id));

-- ============================================================
-- RLS: household_members
-- ============================================================
create policy "household_members_select" on public.household_members
  for select using (is_household_member(household_id));

create policy "household_members_insert_admin" on public.household_members
  for insert with check (
    is_household_admin(household_id) or user_id = auth.uid()
  );

create policy "household_members_delete_admin" on public.household_members
  for delete using (is_household_admin(household_id) or user_id = auth.uid());

-- ============================================================
-- RLS: categories
-- ============================================================
create policy "categories_select" on public.categories
  for select using (
    es_sistema = true
    or user_id = auth.uid()
    or (household_id is not null and is_household_member(household_id))
  );

create policy "categories_insert" on public.categories
  for insert with check (
    user_id = auth.uid()
    or (household_id is not null and is_household_member(household_id))
  );

create policy "categories_update" on public.categories
  for update using (
    es_sistema = false
    and (
      user_id = auth.uid()
      or (household_id is not null and is_household_admin(household_id))
    )
  );

-- ============================================================
-- RLS: payment_methods
-- ============================================================
create policy "payment_methods_select_own" on public.payment_methods
  for select using (user_id = auth.uid());

create policy "payment_methods_insert_own" on public.payment_methods
  for insert with check (user_id = auth.uid());

create policy "payment_methods_update_own" on public.payment_methods
  for update using (user_id = auth.uid());

create policy "payment_methods_delete_own" on public.payment_methods
  for delete using (user_id = auth.uid());

-- ============================================================
-- RLS: budgets
-- ============================================================
create policy "budgets_select" on public.budgets
  for select using (
    user_id = auth.uid()
    or (household_id is not null and is_household_member(household_id))
  );

create policy "budgets_insert" on public.budgets
  for insert with check (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

create policy "budgets_update" on public.budgets
  for update using (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

create policy "budgets_delete" on public.budgets
  for delete using (
    user_id = auth.uid()
    or (household_id is not null and is_household_admin(household_id))
  );

-- ============================================================
-- RLS: transactions
-- ============================================================
create policy "transactions_select" on public.transactions
  for select using (
    user_id = auth.uid()
    or (household_id is not null and is_household_member(household_id))
  );

create policy "transactions_insert" on public.transactions
  for insert with check (
    user_id = auth.uid()
    and (
      household_id is null
      or is_household_member(household_id)
    )
  );

create policy "transactions_update_own" on public.transactions
  for update using (user_id = auth.uid());

create policy "transactions_delete_own" on public.transactions
  for delete using (user_id = auth.uid());

-- ============================================================
-- RLS: transaction_splits
-- ============================================================
create policy "transaction_splits_select" on public.transaction_splits
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and (t.user_id = auth.uid() or is_household_member(t.household_id))
    )
  );

create policy "transaction_splits_insert" on public.transaction_splits
  for insert with check (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id and t.user_id = auth.uid()
    )
  );

create policy "transaction_splits_update_own" on public.transaction_splits
  for update using (user_id = auth.uid());

-- ============================================================
-- RLS: attachments
-- ============================================================
create policy "attachments_select" on public.attachments
  for select using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and (t.user_id = auth.uid() or is_household_member(t.household_id))
    )
  );

create policy "attachments_insert" on public.attachments
  for insert with check (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id and t.user_id = auth.uid()
    )
  );

create policy "attachments_delete" on public.attachments
  for delete using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id and t.user_id = auth.uid()
    )
  );

-- ============================================================
-- RLS: debts
-- ============================================================
create policy "debts_select" on public.debts
  for select using (
    is_household_member(household_id)
    and (deudor_user_id = auth.uid() or acreedor_user_id = auth.uid())
  );

create policy "debts_insert" on public.debts
  for insert with check (is_household_member(household_id));

create policy "debts_update" on public.debts
  for update using (
    deudor_user_id = auth.uid() or acreedor_user_id = auth.uid()
  );

-- ============================================================
-- RLS: push_tokens
-- ============================================================
create policy "push_tokens_select_own" on public.push_tokens
  for select using (user_id = auth.uid());

create policy "push_tokens_insert_own" on public.push_tokens
  for insert with check (user_id = auth.uid());

create policy "push_tokens_update_own" on public.push_tokens
  for update using (user_id = auth.uid());

create policy "push_tokens_delete_own" on public.push_tokens
  for delete using (user_id = auth.uid());

-- ============================================================
-- RLS: admin_logs (solo lectura para superadmins)
-- ============================================================
create policy "admin_logs_superadmin_only" on public.admin_logs
  for all using (
    exists (
      select 1 from auth.users
      where id = auth.uid()
        and raw_app_meta_data->>'role' = 'superadmin'
    )
  );

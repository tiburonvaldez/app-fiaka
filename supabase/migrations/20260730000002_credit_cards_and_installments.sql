-- ============================================================
-- Tarjetas de crédito + compras en cuotas
--
-- Decisiones de diseño (ver spec en CLAUDE.md):
--  · El mes muestra la CUOTA, no el total de la compra.
--  · Por eso cada cuota se materializa como una fila en `transactions`
--    (con installment_plan_id + cuota_numero) en vez de vivir en una tabla
--    aparte: todas las agregaciones existentes (resúmenes, gráficos,
--    presupuestos) ya leen de `transactions` y siguen funcionando sin cambios.
--  · `installment_plans` guarda el plan en sí (total, cantidad, interés) para
--    poder mostrar deuda comprometida y el resumen por tarjeta.
-- ============================================================

-- ── Campos de tarjeta de crédito en payment_methods ─────────────────────────
-- Todos nullable: solo aplican cuando tipo = 'credito'.
-- Nunca se guarda el número de tarjeta ni los últimos 4 dígitos (decisión explícita).
alter table public.payment_methods
  add column if not exists banco text,
  add column if not exists marca text check (marca is null or marca in ('visa', 'mastercard', 'amex', 'otra')),
  add column if not exists dia_cierre int check (dia_cierre is null or (dia_cierre between 1 and 31)),
  add column if not exists dia_vencimiento int check (dia_vencimiento is null or (dia_vencimiento between 1 and 31)),
  add column if not exists limite numeric(14,2) check (limite is null or limite > 0),
  add column if not exists alerta_porcentaje int check (alerta_porcentaje is null or (alerta_porcentaje between 1 and 100)),
  add column if not exists color text;

-- ── Planes de cuotas ────────────────────────────────────────────────────────
create table if not exists public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  payment_method_id uuid not null references public.payment_methods(id) on delete cascade,
  categoria_id uuid not null references public.categories(id),
  descripcion text,
  moneda text not null default 'ARS',

  -- monto_total: precio de la compra (lo que dice el ticket).
  -- monto_final: total realmente pagado cuando hay interés. Null = sin interés.
  monto_total numeric(14,2) not null check (monto_total > 0),
  monto_final numeric(14,2) check (monto_final is null or monto_final > 0),
  cantidad_cuotas int not null check (cantidad_cuotas between 1 and 60),
  sin_interes boolean not null default true,
  -- Opcional a propósito: no siempre se tiene el CFT a mano y no debe frenar la carga.
  tasa_cft numeric(6,2) check (tasa_cft is null or tasa_cft >= 0),

  fecha_compra date not null,
  -- Fecha de la primera cuota, ya ajustada por el día de cierre de la tarjeta.
  primera_cuota_fecha date not null,

  created_at timestamptz not null default now()
);

create index if not exists installment_plans_user_idx on public.installment_plans(user_id);
create index if not exists installment_plans_pm_idx on public.installment_plans(payment_method_id);

-- ── Vínculo de cada cuota con su plan ───────────────────────────────────────
alter table public.transactions
  add column if not exists installment_plan_id uuid references public.installment_plans(id) on delete cascade,
  add column if not exists cuota_numero int check (cuota_numero is null or cuota_numero > 0);

create index if not exists transactions_installment_plan_idx on public.transactions(installment_plan_id);

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.installment_plans enable row level security;

drop policy if exists "installment_plans_select_own" on public.installment_plans;
create policy "installment_plans_select_own" on public.installment_plans
  for select using (user_id = auth.uid());

drop policy if exists "installment_plans_insert_own" on public.installment_plans;
create policy "installment_plans_insert_own" on public.installment_plans
  for insert with check (user_id = auth.uid());

drop policy if exists "installment_plans_update_own" on public.installment_plans;
create policy "installment_plans_update_own" on public.installment_plans
  for update using (user_id = auth.uid());

drop policy if exists "installment_plans_delete_own" on public.installment_plans;
create policy "installment_plans_delete_own" on public.installment_plans
  for delete using (user_id = auth.uid());

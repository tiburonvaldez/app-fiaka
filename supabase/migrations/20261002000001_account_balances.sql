-- ============================================================
-- Saldos por cuenta (pestañas estilo Mercado Pago en Inicio)
--
-- Decisiones (ver spec en CLAUDE.md):
--  · Cada método de pago tiene un saldo inicial; el saldo es
--    saldo_inicial + ingresos − egresos ± transferencias.
--    "Ajustar saldo" mueve el saldo inicial por la diferencia — no se
--    crean movimientos de ajuste, así no ensucian gráficos ni presupuestos.
--  · Todo movimiento tiene método de pago (obligatorio).
--  · Las transferencias entre cuentas propias (extraer del cajero, pasar
--    plata a Mercado Pago, pagar el resumen de la tarjeta) viven en una
--    tabla aparte: no son ingreso ni egreso, y así ninguna agregación
--    existente sobre `transactions` las cuenta por error.
--  · Los métodos de pago se archivan en vez de borrarse: borrar uno
--    arrastraba en cascada sus planes de cuotas (y con ellos las cuotas).
-- ============================================================

-- ── Métodos de pago: saldo inicial + archivado ───────────────────────────────
alter table public.payment_methods
  add column if not exists saldo_inicial numeric(14,2) not null default 0,
  add column if not exists archivado boolean not null default false;

-- ── Método de pago obligatorio en cada movimiento ───────────────────────────
-- Los movimientos viejos sin método van al Efectivo de su dueño.
update public.transactions t
set payment_method_id = (
  select pm.id from public.payment_methods pm
  where pm.user_id = t.user_id and pm.tipo = 'efectivo'
  order by pm.created_at limit 1
)
where t.payment_method_id is null;

alter table public.transactions alter column payment_method_id set not null;

alter table public.transactions drop constraint transactions_payment_method_id_fkey;
alter table public.transactions
  add constraint transactions_payment_method_id_fkey
  foreign key (payment_method_id) references public.payment_methods(id) on delete restrict;

-- ── Transferencias entre cuentas propias ────────────────────────────────────
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  from_payment_method_id uuid not null references public.payment_methods(id) on delete restrict,
  to_payment_method_id uuid not null references public.payment_methods(id) on delete restrict,
  monto numeric(14,2) not null check (monto > 0),
  moneda text not null default 'ARS',
  fecha date not null default current_date,
  descripcion text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (from_payment_method_id <> to_payment_method_id)
);

create index if not exists transfers_user_idx on public.transfers(user_id);
create index if not exists transfers_from_idx on public.transfers(from_payment_method_id);
create index if not exists transfers_to_idx on public.transfers(to_payment_method_id);

alter table public.transfers enable row level security;

create policy "transfers_select_own" on public.transfers
  for select using (user_id = auth.uid());

-- Las dos puntas tienen que ser métodos propios.
create policy "transfers_insert_own" on public.transfers
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.payment_methods pm where pm.id = from_payment_method_id and pm.user_id = auth.uid())
    and exists (select 1 from public.payment_methods pm where pm.id = to_payment_method_id and pm.user_id = auth.uid())
  );

create policy "transfers_update_own" on public.transfers
  for update using (user_id = auth.uid());

create policy "transfers_delete_own" on public.transfers
  for delete using (user_id = auth.uid());

-- ── Recurrentes: el movimiento confirmado siempre lleva método ──────────────
-- Si la plantilla no tiene método, o es de otro miembro del hogar (los
-- métodos son personales), se usa el Efectivo de quien confirma.
create or replace function public.confirm_recurring_occurrence(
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
  v_pm uuid;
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

  select pm.id into v_pm from public.payment_methods pm
  where pm.id = v_tpl.payment_method_id and pm.user_id = auth.uid() and not pm.archivado;

  if v_pm is null then
    select pm.id into v_pm from public.payment_methods pm
    where pm.user_id = auth.uid() and pm.tipo = 'efectivo' and not pm.archivado
    order by pm.created_at limit 1;
  end if;

  if v_pm is null then
    raise exception 'No tenés un método de pago para registrar este movimiento';
  end if;

  insert into public.transactions (
    user_id, household_id, tipo, monto, moneda, categoria_id,
    payment_method_id, descripcion, fecha, es_recurrente, es_compartida, estado_sync
  ) values (
    auth.uid(), v_tpl.household_id, v_tpl.tipo, p_monto, v_tpl.moneda, v_tpl.categoria_id,
    v_pm, v_tpl.descripcion, p_fecha, false, v_tpl.household_id is not null, 'synced'
  ) returning id into v_tx_id;

  update public.recurring_occurrences
  set estado = 'confirmada', monto_confirmado = p_monto, transaction_id = v_tx_id, confirmed_at = now()
  where id = p_occurrence_id;

  return v_tx_id;
end;
$$;

-- ── Saldos de todas las cuentas del usuario, en una sola consulta ───────────
-- Solo pesos (ARS): los dólares quedan para un paquete aparte.
--  · saldo: para efectivo/cuentas, plata disponible hoy (los movimientos con
--    fecha futura no cuentan todavía).
--  · Tarjetas de crédito (las compras se guardan con fecha de VENCIMIENTO):
--      deuda_total     = todo lo cargado (incluye cuotas futuras) − pagos.
--      a_pagar_proximo = lo que vence hasta el próximo vencimiento − pagos.
--      proximo_vencimiento = fecha de ese próximo vencimiento.
--  · mes_*: movimiento del mes en curso (mes_egresos de una tarjeta = lo que
--    vence este mes).
-- SECURITY INVOKER: RLS ya limita lo que cada uno puede sumar.
create or replace function public.get_account_balances(p_today date default current_date)
returns table (
  payment_method_id uuid,
  nombre text,
  tipo text,
  banco text,
  color text,
  limite numeric,
  saldo_inicial numeric,
  saldo numeric,
  mes_ingresos numeric,
  mes_egresos numeric,
  mes_transfer_in numeric,
  mes_transfer_out numeric,
  deuda_total numeric,
  a_pagar_proximo numeric,
  proximo_vencimiento date
)
language sql
stable
set search_path = public
as $$
  with pm as (
    select p.*,
      case
        when p.tipo <> 'credito' then null
        when p_today <= make_date(extract(year from p_today)::int, extract(month from p_today)::int,
               least(coalesce(p.dia_vencimiento, 31), extract(day from (date_trunc('month', p_today) + interval '1 month - 1 day'))::int))
          then make_date(extract(year from p_today)::int, extract(month from p_today)::int,
               least(coalesce(p.dia_vencimiento, 31), extract(day from (date_trunc('month', p_today) + interval '1 month - 1 day'))::int))
        else make_date(extract(year from (p_today + interval '1 month'))::int, extract(month from (p_today + interval '1 month'))::int,
               least(coalesce(p.dia_vencimiento, 31), extract(day from (date_trunc('month', p_today) + interval '2 month - 1 day'))::int))
      end as next_due
    from public.payment_methods p
    where p.user_id = auth.uid() and not p.archivado
  ),
  tx as (
    select t.payment_method_id as pm_id,
      sum(case when t.tipo = 'ingreso' and t.fecha <= p_today then t.monto else 0 end) as ing_hoy,
      sum(case when t.tipo = 'egreso'  and t.fecha <= p_today then t.monto else 0 end) as egr_hoy,
      sum(case when t.tipo = 'ingreso' and date_trunc('month', t.fecha) = date_trunc('month', p_today) then t.monto else 0 end) as ing_mes,
      sum(case when t.tipo = 'egreso'  and date_trunc('month', t.fecha) = date_trunc('month', p_today) then t.monto else 0 end) as egr_mes,
      sum(case when t.tipo = 'egreso' then t.monto else 0 end) as egr_total,
      sum(case when t.tipo = 'ingreso' then t.monto else 0 end) as ing_total
    from public.transactions t
    where t.deleted_at is null and t.moneda = 'ARS'
      and t.payment_method_id in (select id from pm)
    group by t.payment_method_id
  ),
  tx_due as (
    select t.payment_method_id as pm_id, sum(t.monto) as egr_hasta_venc
    from public.transactions t
    join pm on pm.id = t.payment_method_id and pm.tipo = 'credito'
    where t.deleted_at is null and t.moneda = 'ARS' and t.tipo = 'egreso' and t.fecha <= pm.next_due
    group by t.payment_method_id
  ),
  tr as (
    select x.pm_id,
      sum(case when x.dir = 'in'  and x.fecha <= p_today then x.monto else 0 end) as in_hoy,
      sum(case when x.dir = 'out' and x.fecha <= p_today then x.monto else 0 end) as out_hoy,
      sum(case when x.dir = 'in'  and date_trunc('month', x.fecha) = date_trunc('month', p_today) then x.monto else 0 end) as in_mes,
      sum(case when x.dir = 'out' and date_trunc('month', x.fecha) = date_trunc('month', p_today) then x.monto else 0 end) as out_mes,
      sum(case when x.dir = 'in' then x.monto else 0 end) as in_total
    from (
      select to_payment_method_id as pm_id, 'in' as dir, monto, fecha from public.transfers
        where deleted_at is null and moneda = 'ARS' and user_id = auth.uid()
      union all
      select from_payment_method_id, 'out', monto, fecha from public.transfers
        where deleted_at is null and moneda = 'ARS' and user_id = auth.uid()
    ) x
    group by x.pm_id
  )
  select
    pm.id, pm.nombre, pm.tipo, pm.banco, pm.color, pm.limite, pm.saldo_inicial,
    case when pm.tipo = 'credito' then null
      else pm.saldo_inicial + coalesce(tx.ing_hoy, 0) - coalesce(tx.egr_hoy, 0) + coalesce(tr.in_hoy, 0) - coalesce(tr.out_hoy, 0)
    end as saldo,
    coalesce(tx.ing_mes, 0), coalesce(tx.egr_mes, 0), coalesce(tr.in_mes, 0), coalesce(tr.out_mes, 0),
    case when pm.tipo = 'credito'
      then greatest(0, pm.saldo_inicial + coalesce(tx.egr_total, 0) - coalesce(tx.ing_total, 0) - coalesce(tr.in_total, 0))
    end as deuda_total,
    case when pm.tipo = 'credito'
      then greatest(0, pm.saldo_inicial + coalesce(tx_due.egr_hasta_venc, 0) - coalesce(tx.ing_total, 0) - coalesce(tr.in_total, 0))
    end as a_pagar_proximo,
    pm.next_due
  from pm
  left join tx on tx.pm_id = pm.id
  left join tx_due on tx_due.pm_id = pm.id
  left join tr on tr.pm_id = pm.id
  order by pm.created_at;
$$;

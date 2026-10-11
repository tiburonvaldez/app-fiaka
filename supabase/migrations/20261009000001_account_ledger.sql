-- ============================================================
-- Vista de cuenta (Efectivo / Bancos / Ahorros) con historial
--
--  · "Ajustar saldo" ahora deja rastro: cada ajuste es una fila en
--    balance_adjustments con la fecha y la diferencia. Antes se movía
--    payment_methods.saldo_inicial, lo que reescribía el saldo de TODOS
--    los meses pasados. Los ajustes viejos ya quedaron absorbidos en
--    saldo_inicial; de acá en adelante cada uno queda registrado.
--  · Un ajuste no es ingreso ni egreso: solo cuenta para el saldo, nunca
--    para gráficos, presupuestos ni resúmenes del mes.
--  · get_account_ledger: saldo al arrancar el período + movimientos del
--    período (movimientos, pagos de tarjeta/transferencias y ajustes).
--    El saldo fila por fila se calcula en el cliente.
-- ============================================================

-- ── Ajustes de saldo ────────────────────────────────────────────────────────
create table if not exists public.balance_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  payment_method_id uuid not null references public.payment_methods(id) on delete restrict,
  monto numeric(14,2) not null check (monto <> 0),   -- diferencia: + suma, − resta
  saldo_anterior numeric(14,2) not null,
  saldo_nuevo numeric(14,2) not null,
  fecha date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists balance_adjustments_pm_idx on public.balance_adjustments(payment_method_id, fecha);

alter table public.balance_adjustments enable row level security;

create policy "balance_adjustments_select_own" on public.balance_adjustments
  for select using (user_id = auth.uid());

create policy "balance_adjustments_insert_own" on public.balance_adjustments
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.payment_methods pm where pm.id = payment_method_id and pm.user_id = auth.uid())
  );

create policy "balance_adjustments_delete_own" on public.balance_adjustments
  for delete using (user_id = auth.uid());

-- ── Saldos: ahora suman los ajustes ─────────────────────────────────────────
-- Igual que en 20261002000001, más el CTE adj (solo cuentas, no tarjetas).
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
  ),
  adj as (
    select a.payment_method_id as pm_id, sum(a.monto) as adj_hoy
    from public.balance_adjustments a
    where a.user_id = auth.uid() and a.fecha <= p_today
    group by a.payment_method_id
  )
  select
    pm.id, pm.nombre, pm.tipo, pm.banco, pm.color, pm.limite, pm.saldo_inicial,
    case when pm.tipo = 'credito' then null
      else pm.saldo_inicial + coalesce(tx.ing_hoy, 0) - coalesce(tx.egr_hoy, 0) + coalesce(tr.in_hoy, 0) - coalesce(tr.out_hoy, 0)
           + coalesce(adj.adj_hoy, 0)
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
  left join adj on adj.pm_id = pm.id
  order by pm.created_at;
$$;

-- ── Ajustar saldo: registra la diferencia contra el saldo real de hoy ──────
-- La diferencia se calcula acá (no en el cliente) para que no dependa de un
-- saldo viejo que el celular tenga en pantalla.
create or replace function public.adjust_account_balance(p_payment_method_id uuid, p_saldo_real numeric)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actual numeric;
  v_diff numeric;
begin
  select b.saldo into v_actual from public.get_account_balances() b
  where b.payment_method_id = p_payment_method_id and b.tipo <> 'credito';

  if v_actual is null then
    raise exception 'Cuenta no encontrada';
  end if;

  v_diff := round(p_saldo_real - v_actual, 2);
  if v_diff <> 0 then
    insert into public.balance_adjustments (user_id, payment_method_id, monto, saldo_anterior, saldo_nuevo)
    values (auth.uid(), p_payment_method_id, v_diff, v_actual, p_saldo_real);
  end if;
  return v_diff;
end;
$$;

-- ── Historial de una cuenta en un período ───────────────────────────────────
-- Devuelve { opening, rows: [...] } con rows en orden cronológico.
-- monto viene con signo: + entra a la cuenta, − sale.
create or replace function public.get_account_ledger(p_payment_method_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_pm public.payment_methods;
  v_opening numeric;
  v_rows jsonb;
begin
  select * into v_pm from public.payment_methods
  where id = p_payment_method_id and user_id = auth.uid();
  if v_pm.id is null then
    raise exception 'Cuenta no encontrada';
  end if;

  v_opening := v_pm.saldo_inicial
    + coalesce((select sum(case when t.tipo = 'ingreso' then t.monto else -t.monto end)
                from public.transactions t
                where t.payment_method_id = p_payment_method_id and t.deleted_at is null
                  and t.moneda = 'ARS' and t.fecha < p_from), 0)
    + coalesce((select sum(tr.monto) from public.transfers tr
                where tr.to_payment_method_id = p_payment_method_id and tr.deleted_at is null
                  and tr.moneda = 'ARS' and tr.fecha < p_from), 0)
    - coalesce((select sum(tr.monto) from public.transfers tr
                where tr.from_payment_method_id = p_payment_method_id and tr.deleted_at is null
                  and tr.moneda = 'ARS' and tr.fecha < p_from), 0)
    + coalesce((select sum(a.monto) from public.balance_adjustments a
                where a.payment_method_id = p_payment_method_id and a.fecha < p_from), 0);

  select coalesce(jsonb_agg(r order by r.fecha, r.created_at), '[]'::jsonb) into v_rows
  from (
    select t.id, 'movimiento' as kind, t.fecha, t.created_at,
      case when t.tipo = 'ingreso' then t.monto else -t.monto end as monto,
      t.tipo, t.descripcion,
      c.nombre as categoria, c.icono as categoria_icono, c.color as categoria_color,
      t.cuota_numero, ip.cantidad_cuotas, null::text as contraparte
    from public.transactions t
    left join public.categories c on c.id = t.categoria_id
    left join public.installment_plans ip on ip.id = t.installment_plan_id
    where t.payment_method_id = p_payment_method_id and t.deleted_at is null
      and t.moneda = 'ARS' and t.fecha between p_from and p_to

    union all

    select tr.id, 'transferencia', tr.fecha, tr.created_at,
      case when tr.to_payment_method_id = p_payment_method_id then tr.monto else -tr.monto end,
      null, tr.descripcion, null, null, null, null, null,
      other.nombre
    from public.transfers tr
    join public.payment_methods other on other.id =
      case when tr.to_payment_method_id = p_payment_method_id then tr.from_payment_method_id else tr.to_payment_method_id end
    where (tr.to_payment_method_id = p_payment_method_id or tr.from_payment_method_id = p_payment_method_id)
      and tr.deleted_at is null and tr.moneda = 'ARS' and tr.fecha between p_from and p_to

    union all

    select a.id, 'ajuste', a.fecha, a.created_at, a.monto,
      null, null, null, null, null, null, null, null
    from public.balance_adjustments a
    where a.payment_method_id = p_payment_method_id and a.fecha between p_from and p_to
  ) r;

  return jsonb_build_object('opening', v_opening, 'rows', v_rows);
end;
$$;

grant execute on function public.adjust_account_balance(uuid, numeric) to authenticated;
grant execute on function public.get_account_ledger(uuid, date, date) to authenticated;
revoke execute on function public.adjust_account_balance(uuid, numeric) from anon;
revoke execute on function public.get_account_ledger(uuid, date, date) from anon;

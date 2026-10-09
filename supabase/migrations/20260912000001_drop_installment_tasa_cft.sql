-- ============================================================
-- Sacar la tasa anual (TNA/CFT) de las compras en cuotas.
--
-- Decisión (ver CLAUDE.md): pedir la tasa era poco realista — nadie la tiene
-- a mano al comprar. Se reemplaza por "monto de cada cuota" (lo que dice el
-- ticket/posnet), que ya se resuelve con la columna existente `monto_final`
-- (total = monto de cada cuota × cantidad_cuotas), calculado del lado de la
-- app antes de guardar el plan. No hace falta ninguna columna nueva.
-- ============================================================

alter table public.installment_plans
  drop column if exists tasa_cft;

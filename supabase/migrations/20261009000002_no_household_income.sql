-- ============================================================
-- El hogar no tiene ingresos (decisión del usuario, 2026-10-09)
--
-- El hogar solo agrupa gastos compartidos: un ingreso es siempre personal.
-- La app ya no ofrece la opción, y esta regla lo garantiza también para
-- cualquier otro cliente (dashboard web, bot de WhatsApp).
-- Al aplicarla no había ninguna fila que la violara.
-- ============================================================

alter table public.transactions
  add constraint transactions_ingreso_no_hogar
  check (tipo <> 'ingreso' or (household_id is null and not es_compartida));

alter table public.recurring_templates
  add constraint recurring_templates_ingreso_no_hogar
  check (tipo <> 'ingreso' or household_id is null);

-- ============================================================
-- Tipo de hogar (pedido del usuario, 2026-10-15): que no sea solo "Hogar"
-- sino también Departamento, Casa, Pareja, Familia o Amigos. Solo cambia
-- cómo se nombra en la pantalla (lo edita el admin, como el nombre).
-- ============================================================

alter table public.households
  add column if not exists tipo text not null default 'hogar'
  check (tipo in ('hogar', 'departamento', 'casa', 'pareja', 'familia', 'amigos'));

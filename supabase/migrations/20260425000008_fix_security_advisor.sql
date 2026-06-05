-- ============================================================
-- Fix: Security Advisor warnings
-- ============================================================

-- Fix "Security Definer View": categories_for_user debe respetar
-- los permisos del usuario que la llama, no del owner de la vista.
create or replace view public.categories_for_user
  with (security_invoker = true)
as
select
  c.id,
  coalesce(p.nombre_personalizado, c.nombre) as nombre,
  coalesce(p.color_personalizado, c.color) as color,
  coalesce(p.icono_personalizado, c.icono) as icono,
  c.tipo,
  c.scope,
  c.household_id,
  c.user_id,
  c.es_sistema,
  coalesce(p.hidden, c.archivada) as archivada,
  c.created_at,
  (p.nombre_personalizado is not null
    or p.color_personalizado is not null
    or p.icono_personalizado is not null) as tiene_personalizacion
from public.categories c
left join public.user_category_preferences p
  on p.category_id = c.id and p.user_id = auth.uid()
where
  c.es_sistema = true
  or c.user_id = auth.uid()
  or (c.household_id is not null and is_household_member(c.household_id));

-- Fix: agregar search_path a funciones SECURITY DEFINER
-- para evitar ataques de search_path hijacking
alter function public.handle_new_user() set search_path = public;
alter function public.generate_invite_code() set search_path = public;
alter function public.get_budget_spent(uuid) set search_path = public;
alter function public.get_upcoming_recurrents(uuid, int) set search_path = public;
alter function public.approve_member(uuid, uuid) set search_path = public;
alter function public.reject_member(uuid, uuid) set search_path = public;
alter function public.is_household_member(uuid) set search_path = public;
alter function public.is_household_admin(uuid) set search_path = public;

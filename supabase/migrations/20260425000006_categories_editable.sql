-- ============================================================
-- Categorías completamente editables por el usuario
-- Las del sistema son "sugerencias" que el usuario puede
-- modificar, ocultar o reemplazar. es_sistema ahora solo
-- indica el origen, no restringe la edición.
-- ============================================================

-- Agregar campo user_hidden para que el usuario pueda ocultar
-- categorías del sistema sin eliminarlas globalmente
create table if not exists public.user_category_preferences (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  hidden boolean not null default false,
  nombre_personalizado text,
  color_personalizado text,
  icono_personalizado text,
  updated_at timestamptz not null default now(),
  unique(user_id, category_id)
);

alter table public.user_category_preferences enable row level security;

create policy "user_category_prefs_own" on public.user_category_preferences
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Actualizar política de categorías: el usuario puede editar
-- las categorías del sistema via sus preferencias personales
drop policy if exists "categories_update" on public.categories;
create policy "categories_update" on public.categories
  for update using (
    -- Categorías propias del usuario
    user_id = auth.uid()
    -- Categorías del hogar (admin)
    or (household_id is not null and is_household_admin(household_id))
    -- Categorías del sistema: el usuario las edita via user_category_preferences
    -- (no se edita la fila global, se usa la tabla de preferencias)
  );

-- Vista que combina categoría + preferencias del usuario actual
create or replace view public.categories_for_user as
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
  p.nombre_personalizado is not null
    or p.color_personalizado is not null
    or p.icono_personalizado is not null as tiene_personalizacion
from public.categories c
left join public.user_category_preferences p
  on p.category_id = c.id and p.user_id = auth.uid()
where
  c.es_sistema = true
  or c.user_id = auth.uid()
  or (c.household_id is not null and is_household_member(c.household_id));

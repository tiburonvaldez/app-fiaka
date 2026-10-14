-- ============================================================
-- Seguridad: avisos del security advisor de Supabase (Fase 3, 2026-10-14)
--
-- 1. approve_member, reject_member, generate_invite_code y
--    regenerate_household_invite se podían llamar SIN iniciar sesión (rol
--    anon). La app solo las usa con sesión. approve/reject ya validaban que
--    quien llama sea admin del hogar, pero no tienen por qué estar abiertas
--    a anónimos. Hay que revocar de PUBLIC además de anon: anon hereda el
--    EXECUTE de PUBLIC (ver 20260813000002).
--
-- 2. Los helpers de RLS (is_household_member, is_household_admin,
--    shares_household_with) se mudan al schema `private`, que la API REST
--    no expone: dejan de poder llamarse por /rest/v1/rpc, pero las
--    políticas los siguen usando sin cambios (guardan la función por OID,
--    no por nombre). A propósito NO se les saca EXECUTE a anon: 26 políticas
--    de public son "to public" y una consulta sin sesión pasaría a fallar con
--    "permission denied for function" en vez de devolver vacío.
--
-- 3. pg_trgm sale de public al schema `extensions`. El índice GIN sobre
--    transactions.descripcion sigue andando (también referencia por OID) y
--    ninguna función ni consulta de la app usa sus funciones por nombre.
--
-- REGLA para migraciones nuevas: los helpers se llaman con schema,
--   private.is_household_member(...), private.is_household_admin(...).
-- ============================================================

-- 2. Helpers de RLS fuera de la API
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

alter function public.is_household_member(uuid) set schema private;
alter function public.is_household_admin(uuid) set schema private;
alter function public.shares_household_with(text) set schema private;

-- approve/reject llaman a is_household_admin sin schema: que lo encuentren en private.
alter function public.approve_member(uuid, uuid) set search_path = public, private;
alter function public.reject_member(uuid, uuid) set search_path = public, private;

-- 1. Solo usuarios con sesión
revoke execute on function public.approve_member(uuid, uuid) from public, anon;
revoke execute on function public.reject_member(uuid, uuid) from public, anon;
revoke execute on function public.generate_invite_code() from public, anon;
revoke execute on function public.regenerate_household_invite(uuid) from public, anon;

grant execute on function public.approve_member(uuid, uuid) to authenticated;
grant execute on function public.reject_member(uuid, uuid) to authenticated;
grant execute on function public.generate_invite_code() to authenticated;
grant execute on function public.regenerate_household_invite(uuid) to authenticated;

-- 3. Extensión fuera de public
alter extension pg_trgm set schema extensions;

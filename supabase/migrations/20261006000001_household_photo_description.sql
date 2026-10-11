-- ============================================================
-- Hogar: foto + descripción, y regenerar invitación desde la base
--
--  · `descripcion` (opcional, hasta 280 caracteres) y `foto_path` (ruta del
--    archivo en Storage, NO una URL: la app pide una URL firmada al mostrarla,
--    como manda CLAUDE.md para los adjuntos).
--  · Bucket privado `household-photos`, una carpeta por hogar
--    (`<household_id>/foto.<ext>`). Ven la foto los miembros; la sube/cambia
--    el admin.
--  · `regenerate_household_invite`: la app generaba el link nuevo con
--    crypto.randomUUID(), que no existe en el celular (Hermes) y rompía. Ahora
--    código y link se generan acá.
-- ============================================================

alter table public.households
  add column if not exists descripcion text check (descripcion is null or char_length(descripcion) <= 280),
  add column if not exists foto_path text;

-- ── Storage ────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('household-photos', 'household-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "household_photos_select_member" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'household-photos'
    and public.is_household_member(((storage.foldername(name))[1])::uuid)
  );

create policy "household_photos_insert_admin" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'household-photos'
    and public.is_household_admin(((storage.foldername(name))[1])::uuid)
  );

create policy "household_photos_update_admin" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'household-photos'
    and public.is_household_admin(((storage.foldername(name))[1])::uuid)
  );

create policy "household_photos_delete_admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'household-photos'
    and public.is_household_admin(((storage.foldername(name))[1])::uuid)
  );

-- ── Regenerar invitación ───────────────────────────────────────────────────
-- SECURITY INVOKER: el UPDATE pasa por la RLS de households (solo el admin).
create or replace function public.regenerate_household_invite(p_household_id uuid)
returns public.households
language plpgsql
security invoker
set search_path = public
as $$
declare
  v public.households;
begin
  update public.households
  set codigo_invitacion = public.generate_invite_code(),
      link_invitacion = gen_random_uuid()
  where id = p_household_id
  returning * into v;

  if v.id is null then
    raise exception 'No se pudo regenerar la invitación (¿sos el admin del hogar?)';
  end if;
  return v;
end;
$$;

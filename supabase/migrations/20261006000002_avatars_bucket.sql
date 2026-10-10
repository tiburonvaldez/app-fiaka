-- ============================================================
-- Avatares de usuario: bucket privado `avatars`
--
--  · Una carpeta por usuario: `<user_id>/avatar.<ext>` (la ruta es relativa
--    al bucket — NO lleva el prefijo `avatars/`). `users.avatar_url` guarda
--    esa ruta, no una URL: la app pide una URL firmada al mostrarla, como
--    manda CLAUDE.md para los adjuntos.
--  · Escritura (insert/update/delete): solo el dueño, en su propia carpeta.
--  · Lectura: el dueño y quienes compartan con él un hogar con membresía
--    `aceptado` (ambos lados). Decisión: la app ya muestra a los otros
--    miembros en Hogar (lista de miembros, deudas, movimientos del hogar,
--    todos seleccionan `users.avatar_url`), así que sin esto el avatar de los
--    demás nunca se podría ver. Invitaciones pendientes/rechazadas NO dan
--    acceso. El resto de los usuarios no ve nada.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ¿El usuario actual comparte algún hogar (ambos aceptados) con p_user_id?
-- Recibe text y compara como text: el nombre de la carpeta viene del cliente
-- y un cast a uuid de algo mal formado haría fallar la consulta entera.
-- SECURITY DEFINER para no depender de la RLS de household_members (mismo
-- patrón que is_household_member).
create or replace function public.shares_household_with(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members me
    join public.household_members other
      on other.household_id = me.household_id
    where me.user_id = auth.uid()
      and me.estado = 'aceptado'
      and other.user_id::text = p_user_id
      and other.estado = 'aceptado'
  );
$$;

revoke execute on function public.shares_household_with(text) from public, anon;
grant execute on function public.shares_household_with(text) to authenticated;

create policy "avatars_select_own_or_household" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.shares_household_with((storage.foldername(name))[1])
    )
  );

create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

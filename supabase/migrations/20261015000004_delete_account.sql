-- Borrado real de cuenta (lo exigen Google Play y la Ley 25.326; antes solo se
-- marcaba users.deleted_at). Lo llama la Edge Function `delete-account` con la
-- service key: esta función borra lo que la cascada no puede (FK sin cascada o
-- con RESTRICT) y resuelve los hogares; después la Edge Function borra los
-- archivos y el usuario de auth, que arrastra en cascada todo lo demás.
-- Devuelve las fotos de los hogares borrados (la base no deja borrar archivos por SQL).
create or replace function public.delete_account_data(p_user uuid)
returns text[]
language plpgsql
set search_path = public
as $$
declare
  h record;
  v_heir uuid;
  v_photos text[] := '{}';
begin
  delete from transaction_splits where user_id = p_user;
  delete from debts where acreedor_user_id = p_user or deudor_user_id = p_user;
  -- Antes que la cascada de users: transfers y ajustes tienen RESTRICT sobre payment_methods.
  delete from transfers where user_id = p_user;
  delete from balance_adjustments
    where user_id = p_user or payment_method_id in (select id from payment_methods where user_id = p_user);
  -- Incluye los que están en la papelera: borrar la cuenta es borrar todo.
  delete from transactions where user_id = p_user;

  -- Hogares que administra: pasan al miembro más antiguo; si no queda nadie, se borran.
  -- shortcut: si un ex miembro dejó movimientos con categorías propias del hogar, el
  -- borrado del hogar falla (categoria_id sin cascada) y hay que resolverlo a mano.
  for h in select id, foto_path from households where admin_user_id = p_user loop
    select user_id into v_heir from household_members
      where household_id = h.id and user_id <> p_user and estado = 'aceptado'
      order by joined_at
      limit 1;
    if v_heir is null then
      if h.foto_path is not null then v_photos := v_photos || h.foto_path; end if;
      delete from households where id = h.id;
    else
      update households set admin_user_id = v_heir where id = h.id;
      update household_members set rol = 'admin' where household_id = h.id and user_id = v_heir;
    end if;
  end loop;

  return v_photos;
end $$;

revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;

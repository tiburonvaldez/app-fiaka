-- Agregar apellido y apodo al perfil de usuario
alter table public.users
  add column if not exists apellido text,
  add column if not exists apodo text;

-- Actualizar trigger para guardar apellido desde el registro
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, email, nombre, apellido, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'apellido',
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

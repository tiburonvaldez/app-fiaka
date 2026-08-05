-- ============================================================
-- Función: sembrar métodos de pago por defecto al crear un usuario
-- ============================================================
create or replace function public.seed_default_payment_methods()
returns trigger as $$
begin
  insert into public.payment_methods (nombre, tipo, user_id) values
    ('Efectivo', 'efectivo', new.id),
    ('Débito', 'debito', new.id);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_user_created_seed_payment_methods
  after insert on public.users
  for each row execute function public.seed_default_payment_methods();

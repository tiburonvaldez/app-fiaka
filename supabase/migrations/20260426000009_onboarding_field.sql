alter table public.users
  add column if not exists onboarding_completado boolean not null default false;

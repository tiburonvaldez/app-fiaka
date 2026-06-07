-- Add missing user profile columns (were applied directly to prod without migration)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS apellido text,
  ADD COLUMN IF NOT EXISTS apodo text,
  ADD COLUMN IF NOT EXISTS onboarding_completado boolean NOT NULL DEFAULT false;

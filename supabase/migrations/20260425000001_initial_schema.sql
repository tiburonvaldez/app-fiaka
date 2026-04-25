-- ============================================================
-- Migración inicial: esquema completo de la app Fiaka
-- ============================================================

-- Extensiones necesarias
create extension if not exists "uuid-ossp";
create extension if not exists "pg_trgm";

-- ============================================================
-- TABLA: users (perfil público de Supabase Auth)
-- ============================================================
create table public.users (
  id uuid references auth.users(id) on delete cascade primary key,
  email text not null unique,
  nombre text not null,
  avatar_url text,
  telefono text,
  moneda_preferida text not null default 'ARS',
  notificaciones_config jsonb not null default '{
    "egresos_recurrentes": true,
    "presupuesto_80": true,
    "presupuesto_100": true,
    "gasto_compartido": true,
    "resumen_semanal": true,
    "limite_personalizado": false
  }',
  biometrico_activo boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================================
-- TABLA: households
-- ============================================================
create table public.households (
  id uuid primary key default uuid_generate_v4(),
  nombre text not null,
  admin_user_id uuid not null references public.users(id),
  codigo_invitacion char(6) not null unique,
  link_invitacion uuid not null default uuid_generate_v4() unique,
  created_at timestamptz not null default now()
);

-- ============================================================
-- TABLA: household_members
-- ============================================================
create table public.household_members (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  rol text not null default 'miembro' check (rol in ('admin', 'miembro')),
  joined_at timestamptz not null default now(),
  unique(household_id, user_id)
);

-- ============================================================
-- TABLA: categories
-- ============================================================
create table public.categories (
  id uuid primary key default uuid_generate_v4(),
  nombre text not null,
  color text not null,
  icono text not null,
  tipo text not null check (tipo in ('ingreso', 'egreso', 'ambos')),
  scope text not null check (scope in ('personal', 'hogar', 'ambos')),
  household_id uuid references public.households(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  es_sistema boolean not null default false,
  archivada boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================
-- TABLA: payment_methods
-- ============================================================
create table public.payment_methods (
  id uuid primary key default uuid_generate_v4(),
  nombre text not null,
  tipo text not null check (tipo in ('efectivo', 'transferencia', 'debito', 'credito', 'billetera_virtual', 'otro')),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ============================================================
-- TABLA: budgets
-- ============================================================
create table public.budgets (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid references public.households(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  monto_limite numeric(12, 2) not null check (monto_limite > 0),
  periodo text not null default 'mensual' check (periodo in ('mensual')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  check (household_id is not null or user_id is not null)
);

-- ============================================================
-- TABLA: transactions
-- ============================================================
create table public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id),
  household_id uuid references public.households(id) on delete set null,
  tipo text not null check (tipo in ('ingreso', 'egreso')),
  monto numeric(12, 2) not null check (monto > 0),
  moneda text not null default 'ARS' check (moneda in ('ARS', 'USD', 'EUR', 'otro')),
  categoria_id uuid not null references public.categories(id),
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  descripcion text,
  nota text,
  tipo_producto text,
  fecha date not null,
  es_recurrente boolean not null default false,
  recurrencia_config jsonb,
  es_compartida boolean not null default false,
  estado_sync text not null default 'synced' check (estado_sync in ('synced', 'pending', 'conflict')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Índices para consultas frecuentes
create index idx_transactions_user_id on public.transactions(user_id);
create index idx_transactions_household_id on public.transactions(household_id);
create index idx_transactions_fecha on public.transactions(fecha);
create index idx_transactions_deleted_at on public.transactions(deleted_at) where deleted_at is null;
create index idx_transactions_categoria_id on public.transactions(categoria_id);
create index idx_transactions_descripcion_trgm on public.transactions using gin(descripcion gin_trgm_ops);

-- Trigger para updated_at
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function update_updated_at();

-- ============================================================
-- TABLA: transaction_splits
-- ============================================================
create table public.transaction_splits (
  id uuid primary key default uuid_generate_v4(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  user_id uuid not null references public.users(id),
  monto numeric(12, 2) not null check (monto >= 0),
  porcentaje numeric(5, 2) not null check (porcentaje >= 0 and porcentaje <= 100),
  pagado boolean not null default false,
  fecha_pago timestamptz,
  unique(transaction_id, user_id)
);

-- ============================================================
-- TABLA: attachments
-- ============================================================
create table public.attachments (
  id uuid primary key default uuid_generate_v4(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  url text not null,
  tipo text not null check (tipo in ('imagen', 'pdf')),
  nombre_archivo text not null,
  tamano_bytes integer not null check (tamano_bytes > 0),
  ocr_resultado jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================
-- TABLA: debts
-- ============================================================
create table public.debts (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid not null references public.households(id) on delete cascade,
  deudor_user_id uuid not null references public.users(id),
  acreedor_user_id uuid not null references public.users(id),
  monto numeric(12, 2) not null check (monto > 0),
  moneda text not null default 'ARS',
  transaction_id uuid references public.transactions(id) on delete set null,
  pagada boolean not null default false,
  fecha_pago timestamptz,
  historial_pagos jsonb not null default '[]',
  created_at timestamptz not null default now(),
  check (deudor_user_id != acreedor_user_id)
);

-- ============================================================
-- TABLA: push_tokens
-- ============================================================
create table public.push_tokens (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null unique,
  plataforma text not null check (plataforma in ('ios', 'android')),
  created_at timestamptz not null default now()
);

-- ============================================================
-- TABLA: admin_logs
-- ============================================================
create table public.admin_logs (
  id uuid primary key default uuid_generate_v4(),
  admin_user_id uuid not null references public.users(id),
  accion text not null,
  entidad text not null,
  entidad_id text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

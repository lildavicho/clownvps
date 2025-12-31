-- 001_init.sql - Core schema for multi-tenant POS
create extension if not exists "pgcrypto";

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenants_slug_unique unique (slug)
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  code text not null,
  timezone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint branches_tenant_code_unique unique (tenant_id, code)
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  constraint roles_name_unique unique (name)
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint user_roles_unique unique (tenant_id, user_id, role_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  description text,
  category text,
  status text not null default 'active',
  base_price numeric(12,2) not null default 0,
  tax_rate numeric(6,4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_price_non_negative check (base_price >= 0),
  constraint products_tax_non_negative check (tax_rate >= 0)
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  sku text,
  attributes jsonb not null default '{}'::jsonb,
  price numeric(12,2) not null,
  cost numeric(12,2) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_sku_unique unique (tenant_id, sku),
  constraint product_variants_price_non_negative check (price >= 0),
  constraint product_variants_cost_non_negative check (cost >= 0)
);

create table if not exists public.barcodes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_variant_id uuid not null references public.product_variants(id) on delete cascade,
  barcode text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint barcodes_unique unique (tenant_id, barcode)
);

create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_variant_id uuid not null references public.product_variants(id) on delete cascade,
  quantity numeric(12,3) not null default 0,
  reorder_level numeric(12,3) not null default 0,
  updated_at timestamptz not null default now(),
  constraint inventory_unique unique (tenant_id, branch_id, product_variant_id),
  constraint inventory_quantity_non_negative check (quantity >= 0),
  constraint inventory_reorder_non_negative check (reorder_level >= 0)
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_variant_id uuid not null references public.product_variants(id) on delete cascade,
  movement_type text not null,
  quantity numeric(12,3) not null,
  reason text,
  reference_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  constraint inventory_movements_quantity_positive check (quantity > 0)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  cashier_id uuid references auth.users(id),
  customer_id uuid references public.customers(id),
  status text not null default 'open',
  total_amount numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  constraint sales_total_non_negative check (total_amount >= 0),
  constraint sales_tax_non_negative check (tax_amount >= 0),
  constraint sales_discount_non_negative check (discount_amount >= 0),
  constraint sales_paid_non_negative check (paid_amount >= 0)
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity numeric(12,3) not null,
  unit_price numeric(12,2) not null,
  discount_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null,
  created_at timestamptz not null default now(),
  constraint sale_items_quantity_positive check (quantity > 0),
  constraint sale_items_unit_non_negative check (unit_price >= 0),
  constraint sale_items_discount_non_negative check (discount_amount >= 0),
  constraint sale_items_total_non_negative check (total_amount >= 0)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  method text not null,
  amount numeric(12,2) not null,
  status text not null default 'captured',
  reference text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  constraint payments_amount_positive check (amount > 0)
);

create table if not exists public.whatsapp_threads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  state_jsonb jsonb not null default '{}'::jsonb,
  human_mode boolean not null default false,
  paused boolean not null default false,
  last_message_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  title text not null,
  body text,
  level text not null default 'info',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  plan text not null,
  status text not null default 'active',
  expires_at timestamptz,
  limits jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint licenses_tenant_unique unique (tenant_id)
);

insert into public.roles (name, description)
values
  ('tenant_admin', 'Full access within tenant'),
  ('cashier', 'Sales and inventory operations')
on conflict (name) do nothing;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at_tenants on public.tenants;
create trigger set_updated_at_tenants
before update on public.tenants
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_branches on public.branches;
create trigger set_updated_at_branches
before update on public.branches
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_products on public.products;
create trigger set_updated_at_products
before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_product_variants on public.product_variants;
create trigger set_updated_at_product_variants
before update on public.product_variants
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_inventory on public.inventory;
create trigger set_updated_at_inventory
before update on public.inventory
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_licenses on public.licenses;
create trigger set_updated_at_licenses
before update on public.licenses
for each row execute function public.set_updated_at();

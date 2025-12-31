-- 0001_init.sql - Core schema for Neon (Postgres)
create extension if not exists pgcrypto;

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.resellers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_jsonb jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  reseller_id uuid references public.resellers(id) on delete set null,
  name text not null,
  tax_id text,
  settings_jsonb jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  address_jsonb jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint branches_id_tenant_unique unique (id, tenant_id)
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  constraint roles_tenant_name_unique unique (tenant_id, name)
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  role_name text not null,
  branch_id uuid,
  constraint user_roles_role_name_check check (role_name in ('tenant_admin', 'cashier')),
  constraint user_roles_branch_tenant_fk
    foreign key (branch_id, tenant_id)
    references public.branches(id, tenant_id)
    on delete set null
);

create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  plan text not null,
  status text not null,
  expires_at timestamptz,
  max_users integer,
  max_branches integer,
  constraint licenses_max_users_non_negative check (max_users is null or max_users >= 0),
  constraint licenses_max_branches_non_negative check (max_branches is null or max_branches >= 0)
);

create table if not exists public.license_keys (
  id uuid primary key default gen_random_uuid(),
  reseller_id uuid not null references public.resellers(id) on delete cascade,
  key text not null unique,
  plan text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  used_by_tenant uuid references public.tenants(id) on delete set null
);

create table if not exists public.installations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  device_fingerprint text not null,
  app_version text,
  last_seen_at timestamptz,
  constraint installations_tenant_device_unique unique (tenant_id, device_fingerprint)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint products_id_tenant_unique unique (id, tenant_id)
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id uuid not null,
  sku text,
  attributes jsonb not null default '{}'::jsonb,
  price numeric(12,2) not null,
  cost numeric(12,2) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint product_variants_id_tenant_unique unique (id, tenant_id),
  constraint product_variants_price_non_negative check (price >= 0),
  constraint product_variants_cost_non_negative check (cost >= 0),
  constraint product_variants_product_fk
    foreign key (product_id, tenant_id)
    references public.products(id, tenant_id)
    on delete cascade
);

create table if not exists public.barcodes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  variant_id uuid not null,
  code text not null,
  active boolean not null default true,
  constraint barcodes_tenant_code_unique unique (tenant_id, code),
  constraint barcodes_variant_fk
    foreign key (variant_id, tenant_id)
    references public.product_variants(id, tenant_id)
    on delete cascade
);

create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null,
  variant_id uuid not null,
  stock numeric(12,3) not null default 0,
  updated_at timestamptz not null default now(),
  constraint inventory_unique unique (tenant_id, branch_id, variant_id),
  constraint inventory_stock_non_negative check (stock >= 0),
  constraint inventory_branch_fk
    foreign key (branch_id, tenant_id)
    references public.branches(id, tenant_id)
    on delete cascade,
  constraint inventory_variant_fk
    foreign key (variant_id, tenant_id)
    references public.product_variants(id, tenant_id)
    on delete cascade
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null,
  variant_id uuid not null,
  type text not null,
  qty numeric(12,3) not null,
  ref_type text,
  ref_id uuid,
  created_at timestamptz not null default now(),
  constraint inventory_movements_qty_positive check (qty > 0),
  constraint inventory_movements_branch_fk
    foreign key (branch_id, tenant_id)
    references public.branches(id, tenant_id)
    on delete cascade,
  constraint inventory_movements_variant_fk
    foreign key (variant_id, tenant_id)
    references public.product_variants(id, tenant_id)
    on delete cascade
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  phone text,
  address_jsonb jsonb not null default '{}'::jsonb,
  constraint customers_id_tenant_unique unique (id, tenant_id)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null,
  customer_id uuid,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  status text not null,
  created_at timestamptz not null default now(),
  constraint sales_id_tenant_unique unique (id, tenant_id),
  constraint sales_subtotal_non_negative check (subtotal >= 0),
  constraint sales_discount_non_negative check (discount >= 0),
  constraint sales_tax_non_negative check (tax >= 0),
  constraint sales_total_non_negative check (total >= 0),
  constraint sales_branch_fk
    foreign key (branch_id, tenant_id)
    references public.branches(id, tenant_id)
    on delete restrict,
  constraint sales_customer_fk
    foreign key (customer_id, tenant_id)
    references public.customers(id, tenant_id)
    on delete set null
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sale_id uuid not null,
  variant_id uuid not null,
  qty numeric(12,3) not null,
  price numeric(12,2) not null,
  line_total numeric(12,2) not null,
  constraint sale_items_qty_positive check (qty > 0),
  constraint sale_items_price_non_negative check (price >= 0),
  constraint sale_items_line_total_non_negative check (line_total >= 0),
  constraint sale_items_sale_fk
    foreign key (sale_id, tenant_id)
    references public.sales(id, tenant_id)
    on delete cascade,
  constraint sale_items_variant_fk
    foreign key (variant_id, tenant_id)
    references public.product_variants(id, tenant_id)
    on delete restrict
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sale_id uuid not null,
  method text not null,
  amount numeric(12,2) not null,
  reference text,
  created_at timestamptz not null default now(),
  constraint payments_amount_positive check (amount > 0),
  constraint payments_sale_fk
    foreign key (sale_id, tenant_id)
    references public.sales(id, tenant_id)
    on delete cascade
);

create table if not exists public.whatsapp_threads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  phone text not null,
  state_jsonb jsonb not null default '{}'::jsonb,
  human_mode boolean not null default false,
  paused boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  type text not null,
  payload_jsonb jsonb not null default '{}'::jsonb,
  status text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  type text not null,
  payload_jsonb jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.app_events (
  id bigserial primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  type text not null,
  entity text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigserial primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid,
  action text not null,
  entity text,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at_inventory on public.inventory;
create trigger set_updated_at_inventory
before update on public.inventory
for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at_whatsapp_threads on public.whatsapp_threads;
create trigger set_updated_at_whatsapp_threads
before update on public.whatsapp_threads
for each row execute function public.set_updated_at();

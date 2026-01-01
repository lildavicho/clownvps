-- 0006_pending_sales.sql - Pending sales awaiting human approval (WhatsApp -> Admin)

create table if not exists public.pending_sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null,
  customer_phone text not null,
  customer_name text,
  items jsonb not null,
  subtotal numeric(12, 2) not null,
  shipping_cost numeric(12, 2) not null default 0,
  shipping_address text,
  shipping_coords jsonb,
  total numeric(12, 2) not null,
  payment_method text not null,
  status text not null default 'pending',
  order_number text not null unique,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references public.app_users(id) on delete set null,
  notes text,
  constraint pending_sales_status_check check (status in ('pending', 'confirmed', 'cancelled')),
  constraint pending_sales_branch_tenant_fk
    foreign key (branch_id, tenant_id)
    references public.branches(id, tenant_id)
    on delete cascade
);

create index if not exists idx_pending_sales_status_pending
  on public.pending_sales(status)
  where status = 'pending';

create index if not exists idx_pending_sales_phone
  on public.pending_sales(customer_phone);

create index if not exists idx_pending_sales_created_desc
  on public.pending_sales(created_at desc);

create index if not exists idx_pending_sales_order_number
  on public.pending_sales(order_number);

comment on table public.pending_sales is 'Ventas pendientes de aprobación humana (bot crea, admin confirma)';


-- 0011_categories.sql - Product categories (groups)

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  description text,
  color_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_tenant_name_unique unique (tenant_id, name)
);

alter table public.categories
  add column if not exists color_index integer not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'categories_id_tenant_unique'
      and conrelid = 'public.categories'::regclass
  ) then
    alter table public.categories
      add constraint categories_id_tenant_unique unique (id, tenant_id);
  end if;
end $$;

alter table public.categories enable row level security;
alter table public.categories force row level security;

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists categories_insert on public.categories;
create policy categories_insert on public.categories
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists categories_update on public.categories;
create policy categories_update on public.categories
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists categories_delete on public.categories;
create policy categories_delete on public.categories
for delete
using (public.is_tenant_admin(tenant_id));

create index if not exists categories_tenant_idx
  on public.categories(tenant_id, created_at desc);

-- Optional link: allow products to belong to a category.
alter table public.products
  add column if not exists category_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_category_fk'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_category_fk
      foreign key (category_id, tenant_id)
      references public.categories(id, tenant_id)
      on delete set null;
  end if;
end $$;

create index if not exists products_category_idx
  on public.products(tenant_id, category_id);

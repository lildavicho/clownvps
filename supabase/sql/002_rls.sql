-- 002_rls.sql - RLS policies for multi-tenant access

create or replace function public.is_tenant_member(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.tenant_id = p_tenant
  );
$$;

create or replace function public.has_role(p_tenant uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and ur.tenant_id = p_tenant
      and r.name = p_role
  );
$$;

alter table public.tenants enable row level security;
alter table public.branches enable row level security;
alter table public.roles enable row level security;
alter table public.user_roles enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.barcodes enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.customers enable row level security;
alter table public.whatsapp_threads enable row level security;
alter table public.notifications enable row level security;
alter table public.licenses enable row level security;

drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants
for select to authenticated
using (public.is_tenant_member(id) or auth.role() = 'service_role');

drop policy if exists tenants_insert on public.tenants;
create policy tenants_insert on public.tenants
for insert to authenticated
with check (auth.role() = 'service_role');

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
for update to authenticated
using (public.has_role(id, 'tenant_admin') or auth.role() = 'service_role')
with check (public.has_role(id, 'tenant_admin') or auth.role() = 'service_role');

drop policy if exists tenants_delete on public.tenants;
create policy tenants_delete on public.tenants
for delete to authenticated
using (public.has_role(id, 'tenant_admin') or auth.role() = 'service_role');

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches
for select to authenticated
using (public.is_tenant_member(tenant_id) or auth.role() = 'service_role');

drop policy if exists branches_insert on public.branches;
create policy branches_insert on public.branches
for insert to authenticated
with check (public.has_role(tenant_id, 'tenant_admin') or auth.role() = 'service_role');

drop policy if exists branches_update on public.branches;
create policy branches_update on public.branches
for update to authenticated
using (public.has_role(tenant_id, 'tenant_admin') or auth.role() = 'service_role')
with check (public.has_role(tenant_id, 'tenant_admin') or auth.role() = 'service_role');

drop policy if exists branches_delete on public.branches;
create policy branches_delete on public.branches
for delete to authenticated
using (public.has_role(tenant_id, 'tenant_admin') or auth.role() = 'service_role');

drop policy if exists roles_select on public.roles;
create policy roles_select on public.roles
for select to authenticated
using (auth.role() = 'authenticated' or auth.role() = 'service_role');

drop policy if exists roles_insert on public.roles;
create policy roles_insert on public.roles
for insert to authenticated
with check (auth.role() = 'service_role');

drop policy if exists roles_update on public.roles;
create policy roles_update on public.roles
for update to authenticated
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

drop policy if exists roles_delete on public.roles;
create policy roles_delete on public.roles
for delete to authenticated
using (auth.role() = 'service_role');

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
for select to authenticated
using (
  user_id = auth.uid()
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists user_roles_insert on public.user_roles;
create policy user_roles_insert on public.user_roles
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists user_roles_update on public.user_roles;
create policy user_roles_update on public.user_roles
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists user_roles_delete on public.user_roles;
create policy user_roles_delete on public.user_roles
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists products_select on public.products;
create policy products_select on public.products
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists products_insert on public.products;
create policy products_insert on public.products
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists products_update on public.products;
create policy products_update on public.products
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists products_delete on public.products;
create policy products_delete on public.products
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists product_variants_select on public.product_variants;
create policy product_variants_select on public.product_variants
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists product_variants_insert on public.product_variants;
create policy product_variants_insert on public.product_variants
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists product_variants_update on public.product_variants;
create policy product_variants_update on public.product_variants
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists product_variants_delete on public.product_variants;
create policy product_variants_delete on public.product_variants
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists barcodes_select on public.barcodes;
create policy barcodes_select on public.barcodes
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists barcodes_insert on public.barcodes;
create policy barcodes_insert on public.barcodes
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists barcodes_update on public.barcodes;
create policy barcodes_update on public.barcodes
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists barcodes_delete on public.barcodes;
create policy barcodes_delete on public.barcodes
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_select on public.inventory;
create policy inventory_select on public.inventory
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_insert on public.inventory;
create policy inventory_insert on public.inventory
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_update on public.inventory;
create policy inventory_update on public.inventory
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_delete on public.inventory;
create policy inventory_delete on public.inventory
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select on public.inventory_movements
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_movements_insert on public.inventory_movements;
create policy inventory_movements_insert on public.inventory_movements
for insert to authenticated
with check (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_movements_update on public.inventory_movements;
create policy inventory_movements_update on public.inventory_movements
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists inventory_movements_delete on public.inventory_movements;
create policy inventory_movements_delete on public.inventory_movements
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sales_select on public.sales;
create policy sales_select on public.sales
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sales_insert on public.sales;
create policy sales_insert on public.sales
for insert to authenticated
with check (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sales_update on public.sales;
create policy sales_update on public.sales
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sales_delete on public.sales;
create policy sales_delete on public.sales
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sale_items_select on public.sale_items;
create policy sale_items_select on public.sale_items
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sale_items_insert on public.sale_items;
create policy sale_items_insert on public.sale_items
for insert to authenticated
with check (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sale_items_update on public.sale_items;
create policy sale_items_update on public.sale_items
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists sale_items_delete on public.sale_items;
create policy sale_items_delete on public.sale_items
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments
for insert to authenticated
with check (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists payments_update on public.payments;
create policy payments_update on public.payments
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists payments_delete on public.payments;
create policy payments_delete on public.payments
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers
for select to authenticated
using (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists customers_insert on public.customers;
create policy customers_insert on public.customers
for insert to authenticated
with check (
  public.has_role(tenant_id, 'cashier')
  or public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists customers_update on public.customers;
create policy customers_update on public.customers
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists customers_delete on public.customers;
create policy customers_delete on public.customers
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists whatsapp_threads_select on public.whatsapp_threads;
create policy whatsapp_threads_select on public.whatsapp_threads
for select to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists whatsapp_threads_insert on public.whatsapp_threads;
create policy whatsapp_threads_insert on public.whatsapp_threads
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists whatsapp_threads_update on public.whatsapp_threads;
create policy whatsapp_threads_update on public.whatsapp_threads
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists whatsapp_threads_delete on public.whatsapp_threads;
create policy whatsapp_threads_delete on public.whatsapp_threads
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
for select to authenticated
using (
  public.is_tenant_member(tenant_id)
  or auth.role() = 'service_role'
);

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
for insert to authenticated
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists licenses_select on public.licenses;
create policy licenses_select on public.licenses
for select to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists licenses_insert on public.licenses;
create policy licenses_insert on public.licenses
for insert to authenticated
with check (auth.role() = 'service_role');

drop policy if exists licenses_update on public.licenses;
create policy licenses_update on public.licenses
for update to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
)
with check (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

drop policy if exists licenses_delete on public.licenses;
create policy licenses_delete on public.licenses
for delete to authenticated
using (
  public.has_role(tenant_id, 'tenant_admin')
  or auth.role() = 'service_role'
);

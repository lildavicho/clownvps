-- 0002_rls.sql - RLS policies using app settings

create or replace function public.app_tenant_id()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

create or replace function public.app_user_id()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function public.app_role()
returns text
language sql
stable
as $$
  select nullif(current_setting('app.role', true), '')
$$;

create or replace function public.is_tenant_admin(p_tenant uuid)
returns boolean
language sql
stable
as $$
  select public.app_role() = 'tenant_admin'
    and public.app_tenant_id() = p_tenant
$$;

create or replace function public.is_cashier(p_tenant uuid)
returns boolean
language sql
stable
as $$
  select public.app_role() = 'cashier'
    and public.app_tenant_id() = p_tenant
$$;

create or replace function public.has_tenant_access(p_tenant uuid)
returns boolean
language sql
stable
as $$
  select public.app_tenant_id() = p_tenant
    and public.app_role() in ('tenant_admin', 'cashier')
$$;

create or replace function public.is_reseller_admin()
returns boolean
language sql
stable
as $$
  select public.app_role() = 'reseller_admin'
$$;

alter table public.app_users enable row level security;
alter table public.user_sessions enable row level security;
alter table public.password_resets enable row level security;
alter table public.resellers enable row level security;
alter table public.tenants enable row level security;
alter table public.branches enable row level security;
alter table public.roles enable row level security;
alter table public.user_roles enable row level security;
alter table public.licenses enable row level security;
alter table public.license_keys enable row level security;
alter table public.installations enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.barcodes enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.whatsapp_threads enable row level security;
alter table public.notifications enable row level security;
alter table public.outbox_events enable row level security;
alter table public.app_events enable row level security;
alter table public.audit_logs enable row level security;

alter table public.app_users force row level security;
alter table public.user_sessions force row level security;
alter table public.password_resets force row level security;
alter table public.resellers force row level security;
alter table public.tenants force row level security;
alter table public.branches force row level security;
alter table public.roles force row level security;
alter table public.user_roles force row level security;
alter table public.licenses force row level security;
alter table public.license_keys force row level security;
alter table public.installations force row level security;
alter table public.products force row level security;
alter table public.product_variants force row level security;
alter table public.barcodes force row level security;
alter table public.inventory force row level security;
alter table public.inventory_movements force row level security;
alter table public.customers force row level security;
alter table public.sales force row level security;
alter table public.sale_items force row level security;
alter table public.payments force row level security;
alter table public.whatsapp_threads force row level security;
alter table public.notifications force row level security;
alter table public.outbox_events force row level security;
alter table public.app_events force row level security;
alter table public.audit_logs force row level security;

drop policy if exists app_users_select on public.app_users;
create policy app_users_select on public.app_users
for select
using (
  id = public.app_user_id()
  or (
    public.app_role() = 'tenant_admin'
    and exists (
      select 1
      from public.user_roles ur
      where ur.user_id = app_users.id
        and ur.tenant_id = public.app_tenant_id()
    )
  )
);

drop policy if exists app_users_insert on public.app_users;
create policy app_users_insert on public.app_users
for insert
with check (public.app_role() = 'tenant_admin');

drop policy if exists app_users_update on public.app_users;
create policy app_users_update on public.app_users
for update
using (
  id = public.app_user_id()
  or (
    public.app_role() = 'tenant_admin'
    and exists (
      select 1
      from public.user_roles ur
      where ur.user_id = app_users.id
        and ur.tenant_id = public.app_tenant_id()
    )
  )
)
with check (
  id = public.app_user_id()
  or (
    public.app_role() = 'tenant_admin'
    and exists (
      select 1
      from public.user_roles ur
      where ur.user_id = app_users.id
        and ur.tenant_id = public.app_tenant_id()
    )
  )
);

drop policy if exists app_users_delete on public.app_users;
create policy app_users_delete on public.app_users
for delete
using (
  public.app_role() = 'tenant_admin'
  and exists (
    select 1
    from public.user_roles ur
    where ur.user_id = app_users.id
      and ur.tenant_id = public.app_tenant_id()
  )
);

drop policy if exists user_sessions_select on public.user_sessions;
create policy user_sessions_select on public.user_sessions
for select
using (user_id = public.app_user_id());

drop policy if exists user_sessions_insert on public.user_sessions;
create policy user_sessions_insert on public.user_sessions
for insert
with check (user_id = public.app_user_id());

drop policy if exists user_sessions_update on public.user_sessions;
create policy user_sessions_update on public.user_sessions
for update
using (user_id = public.app_user_id())
with check (user_id = public.app_user_id());

drop policy if exists user_sessions_delete on public.user_sessions;
create policy user_sessions_delete on public.user_sessions
for delete
using (user_id = public.app_user_id());

drop policy if exists password_resets_select on public.password_resets;
create policy password_resets_select on public.password_resets
for select
using (user_id = public.app_user_id());

drop policy if exists password_resets_insert on public.password_resets;
create policy password_resets_insert on public.password_resets
for insert
with check (user_id = public.app_user_id());

drop policy if exists password_resets_update on public.password_resets;
create policy password_resets_update on public.password_resets
for update
using (user_id = public.app_user_id())
with check (user_id = public.app_user_id());

drop policy if exists password_resets_delete on public.password_resets;
create policy password_resets_delete on public.password_resets
for delete
using (user_id = public.app_user_id());

drop policy if exists resellers_select on public.resellers;
create policy resellers_select on public.resellers
for select
using (public.is_reseller_admin() and id = public.app_tenant_id());

drop policy if exists resellers_insert on public.resellers;
create policy resellers_insert on public.resellers
for insert
with check (public.is_reseller_admin() and id = public.app_tenant_id());

drop policy if exists resellers_update on public.resellers;
create policy resellers_update on public.resellers
for update
using (public.is_reseller_admin() and id = public.app_tenant_id())
with check (public.is_reseller_admin() and id = public.app_tenant_id());

drop policy if exists resellers_delete on public.resellers;
create policy resellers_delete on public.resellers
for delete
using (public.is_reseller_admin() and id = public.app_tenant_id());

drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants
for select
using (
  public.is_tenant_admin(id)
  or (
    public.is_reseller_admin()
    and reseller_id = public.app_tenant_id()
  )
);

drop policy if exists tenants_insert on public.tenants;
create policy tenants_insert on public.tenants
for insert
with check (
  public.is_reseller_admin()
  and reseller_id = public.app_tenant_id()
);

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants
for update
using (public.is_tenant_admin(id))
with check (public.is_tenant_admin(id));

drop policy if exists tenants_delete on public.tenants;
create policy tenants_delete on public.tenants
for delete
using (public.is_tenant_admin(id));

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists branches_insert on public.branches;
create policy branches_insert on public.branches
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists branches_update on public.branches;
create policy branches_update on public.branches
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists branches_delete on public.branches;
create policy branches_delete on public.branches
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists roles_select on public.roles;
create policy roles_select on public.roles
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists roles_insert on public.roles;
create policy roles_insert on public.roles
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists roles_update on public.roles;
create policy roles_update on public.roles
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists roles_delete on public.roles;
create policy roles_delete on public.roles
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
for select
using (
  tenant_id = public.app_tenant_id()
  and (
    public.app_role() = 'tenant_admin'
    or user_id = public.app_user_id()
  )
);

drop policy if exists user_roles_insert on public.user_roles;
create policy user_roles_insert on public.user_roles
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists user_roles_update on public.user_roles;
create policy user_roles_update on public.user_roles
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists user_roles_delete on public.user_roles;
create policy user_roles_delete on public.user_roles
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists licenses_select on public.licenses;
create policy licenses_select on public.licenses
for select
using (
  public.is_tenant_admin(tenant_id)
  or (
    public.is_reseller_admin()
    and exists (
      select 1
      from public.tenants t
      where t.id = licenses.tenant_id
        and t.reseller_id = public.app_tenant_id()
    )
  )
);

drop policy if exists licenses_insert on public.licenses;
create policy licenses_insert on public.licenses
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists licenses_update on public.licenses;
create policy licenses_update on public.licenses
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists licenses_delete on public.licenses;
create policy licenses_delete on public.licenses
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists license_keys_select on public.license_keys;
create policy license_keys_select on public.license_keys
for select
using (public.is_reseller_admin() and reseller_id = public.app_tenant_id());

drop policy if exists license_keys_insert on public.license_keys;
create policy license_keys_insert on public.license_keys
for insert
with check (public.is_reseller_admin() and reseller_id = public.app_tenant_id());

drop policy if exists license_keys_update on public.license_keys;
create policy license_keys_update on public.license_keys
for update
using (public.is_reseller_admin() and reseller_id = public.app_tenant_id())
with check (public.is_reseller_admin() and reseller_id = public.app_tenant_id());

drop policy if exists license_keys_delete on public.license_keys;
create policy license_keys_delete on public.license_keys
for delete
using (public.is_reseller_admin() and reseller_id = public.app_tenant_id());

drop policy if exists installations_select on public.installations;
create policy installations_select on public.installations
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists installations_insert on public.installations;
create policy installations_insert on public.installations
for insert
with check (public.has_tenant_access(tenant_id));

drop policy if exists installations_update on public.installations;
create policy installations_update on public.installations
for update
using (public.has_tenant_access(tenant_id))
with check (public.has_tenant_access(tenant_id));

drop policy if exists installations_delete on public.installations;
create policy installations_delete on public.installations
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists products_select on public.products;
create policy products_select on public.products
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists products_insert on public.products;
create policy products_insert on public.products
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists products_update on public.products;
create policy products_update on public.products
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists products_delete on public.products;
create policy products_delete on public.products
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists product_variants_select on public.product_variants;
create policy product_variants_select on public.product_variants
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists product_variants_insert on public.product_variants;
create policy product_variants_insert on public.product_variants
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists product_variants_update on public.product_variants;
create policy product_variants_update on public.product_variants
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists product_variants_delete on public.product_variants;
create policy product_variants_delete on public.product_variants
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists barcodes_select on public.barcodes;
create policy barcodes_select on public.barcodes
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists barcodes_insert on public.barcodes;
create policy barcodes_insert on public.barcodes
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists barcodes_update on public.barcodes;
create policy barcodes_update on public.barcodes
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists barcodes_delete on public.barcodes;
create policy barcodes_delete on public.barcodes
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists inventory_select on public.inventory;
create policy inventory_select on public.inventory
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists inventory_insert on public.inventory;
create policy inventory_insert on public.inventory
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists inventory_update on public.inventory;
create policy inventory_update on public.inventory
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists inventory_delete on public.inventory;
create policy inventory_delete on public.inventory
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists inventory_movements_select on public.inventory_movements;
create policy inventory_movements_select on public.inventory_movements
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists inventory_movements_insert on public.inventory_movements;
create policy inventory_movements_insert on public.inventory_movements
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists inventory_movements_update on public.inventory_movements;
create policy inventory_movements_update on public.inventory_movements
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists inventory_movements_delete on public.inventory_movements;
create policy inventory_movements_delete on public.inventory_movements
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists customers_insert on public.customers;
create policy customers_insert on public.customers
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists customers_update on public.customers;
create policy customers_update on public.customers
for update
using (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
)
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists customers_delete on public.customers;
create policy customers_delete on public.customers
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists sales_select on public.sales;
create policy sales_select on public.sales
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists sales_insert on public.sales;
create policy sales_insert on public.sales
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists sales_update on public.sales;
create policy sales_update on public.sales
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists sales_delete on public.sales;
create policy sales_delete on public.sales
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists sale_items_select on public.sale_items;
create policy sale_items_select on public.sale_items
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists sale_items_insert on public.sale_items;
create policy sale_items_insert on public.sale_items
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists sale_items_update on public.sale_items;
create policy sale_items_update on public.sale_items
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists sale_items_delete on public.sale_items;
create policy sale_items_delete on public.sale_items
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists payments_update on public.payments;
create policy payments_update on public.payments
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists payments_delete on public.payments;
create policy payments_delete on public.payments
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists whatsapp_threads_select on public.whatsapp_threads;
create policy whatsapp_threads_select on public.whatsapp_threads
for select
using (public.is_tenant_admin(tenant_id));

drop policy if exists whatsapp_threads_insert on public.whatsapp_threads;
create policy whatsapp_threads_insert on public.whatsapp_threads
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists whatsapp_threads_update on public.whatsapp_threads;
create policy whatsapp_threads_update on public.whatsapp_threads
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists whatsapp_threads_delete on public.whatsapp_threads;
create policy whatsapp_threads_delete on public.whatsapp_threads
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
for insert
with check (public.is_tenant_admin(tenant_id));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists outbox_events_select on public.outbox_events;
create policy outbox_events_select on public.outbox_events
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists outbox_events_insert on public.outbox_events;
create policy outbox_events_insert on public.outbox_events
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists outbox_events_update on public.outbox_events;
create policy outbox_events_update on public.outbox_events
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists outbox_events_delete on public.outbox_events;
create policy outbox_events_delete on public.outbox_events
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists app_events_select on public.app_events;
create policy app_events_select on public.app_events
for select
using (public.has_tenant_access(tenant_id));

drop policy if exists app_events_insert on public.app_events;
create policy app_events_insert on public.app_events
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists app_events_update on public.app_events;
create policy app_events_update on public.app_events
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists app_events_delete on public.app_events;
create policy app_events_delete on public.app_events
for delete
using (public.is_tenant_admin(tenant_id));

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
for select
using (public.is_tenant_admin(tenant_id));

drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs
for insert
with check (
  public.is_tenant_admin(tenant_id)
  or public.is_cashier(tenant_id)
);

drop policy if exists audit_logs_update on public.audit_logs;
create policy audit_logs_update on public.audit_logs
for update
using (public.is_tenant_admin(tenant_id))
with check (public.is_tenant_admin(tenant_id));

drop policy if exists audit_logs_delete on public.audit_logs;
create policy audit_logs_delete on public.audit_logs
for delete
using (public.is_tenant_admin(tenant_id));

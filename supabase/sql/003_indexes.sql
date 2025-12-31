-- 003_indexes.sql - Performance indexes

create index if not exists idx_branches_tenant on public.branches(tenant_id);

create index if not exists idx_user_roles_user on public.user_roles(user_id);
create index if not exists idx_user_roles_tenant on public.user_roles(tenant_id);
create index if not exists idx_user_roles_tenant_user on public.user_roles(tenant_id, user_id);

create index if not exists idx_products_tenant on public.products(tenant_id);
create index if not exists idx_products_tenant_status on public.products(tenant_id, status);

create index if not exists idx_product_variants_tenant on public.product_variants(tenant_id);
create index if not exists idx_product_variants_product on public.product_variants(tenant_id, product_id);

create index if not exists idx_barcodes_variant on public.barcodes(product_variant_id);

create index if not exists idx_inventory_tenant_branch on public.inventory(tenant_id, branch_id);
create index if not exists idx_inventory_tenant_variant on public.inventory(tenant_id, product_variant_id);

create index if not exists idx_inventory_movements_tenant_branch_created
  on public.inventory_movements(tenant_id, branch_id, created_at desc);
create index if not exists idx_inventory_movements_tenant_variant_created
  on public.inventory_movements(tenant_id, product_variant_id, created_at desc);

create index if not exists idx_sales_tenant_branch_created
  on public.sales(tenant_id, branch_id, created_at desc);
create index if not exists idx_sales_tenant_cashier_created
  on public.sales(tenant_id, cashier_id, created_at desc);
create index if not exists idx_sales_tenant_customer on public.sales(tenant_id, customer_id);

create index if not exists idx_sale_items_tenant_sale on public.sale_items(tenant_id, sale_id);
create index if not exists idx_sale_items_variant on public.sale_items(product_variant_id);

create index if not exists idx_payments_tenant_sale on public.payments(tenant_id, sale_id);
create index if not exists idx_payments_tenant_created
  on public.payments(tenant_id, created_at desc);

create index if not exists idx_customers_tenant_phone on public.customers(tenant_id, phone);
create index if not exists idx_customers_tenant_email on public.customers(tenant_id, email);

create index if not exists idx_whatsapp_threads_tenant_customer
  on public.whatsapp_threads(tenant_id, customer_id);
create index if not exists idx_whatsapp_threads_tenant_last
  on public.whatsapp_threads(tenant_id, last_message_at desc);

create index if not exists idx_notifications_tenant_created
  on public.notifications(tenant_id, created_at desc);
create index if not exists idx_notifications_unread
  on public.notifications(tenant_id)
  where read_at is null;

create index if not exists idx_licenses_status on public.licenses(status);

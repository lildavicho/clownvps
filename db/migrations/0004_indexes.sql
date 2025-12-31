-- 0004_indexes.sql - Performance indexes

create index if not exists idx_barcodes_tenant_code
  on public.barcodes(tenant_id, code);

create index if not exists idx_product_variants_tenant_product
  on public.product_variants(tenant_id, product_id);

create index if not exists idx_inventory_tenant_branch_variant
  on public.inventory(tenant_id, branch_id, variant_id);

create index if not exists idx_inventory_movements_tenant_branch_created
  on public.inventory_movements(tenant_id, branch_id, created_at desc);

create index if not exists idx_sales_tenant_branch_created
  on public.sales(tenant_id, branch_id, created_at desc);

create index if not exists idx_sale_items_tenant_sale
  on public.sale_items(tenant_id, sale_id);

create index if not exists idx_payments_tenant_sale
  on public.payments(tenant_id, sale_id);

create index if not exists idx_app_events_tenant_branch_id_desc
  on public.app_events(tenant_id, branch_id, id desc);

create index if not exists idx_outbox_events_tenant_created
  on public.outbox_events(tenant_id, created_at);

create index if not exists idx_user_roles_tenant_user
  on public.user_roles(tenant_id, user_id);

create index if not exists idx_tenants_reseller
  on public.tenants(reseller_id);

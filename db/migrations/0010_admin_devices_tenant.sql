-- 0010_admin_devices_tenant.sql - Make admin_devices tenant-scoped

alter table public.admin_devices
  add column if not exists tenant_id uuid references public.tenants(id) on delete cascade;

-- Backfill best-effort: keep nulls if unknown (existing API can still work without tenant filter).
create index if not exists admin_devices_tenant_idx
  on public.admin_devices(tenant_id, last_active desc);


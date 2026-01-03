-- 0009_rbac_permissions.sql - RBAC tables (permissions + role/user mappings)

do $$
begin
  -- Newer RBAC schema already exists (roles/permissions are global, mappings use role_id/permission_id).
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'role_permissions'
      and column_name = 'role_id'
  ) then
    raise notice 'Skipping legacy RBAC migration (0009): role_permissions(role_id, permission_id) detected.';
    return;
  end if;

  -- Legacy (tenant-scoped) RBAC schema.
  create table if not exists public.permissions (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    name text not null,
    category text not null,
    description text,
    is_active boolean not null default true,
    created_at timestamptz not null default now()
  );

  create table if not exists public.role_permissions (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenants(id) on delete cascade,
    role_slug text not null,
    permission_slug text not null references public.permissions(slug) on delete cascade,
    created_at timestamptz not null default now(),
    constraint role_permissions_unique unique (tenant_id, role_slug, permission_slug)
  );

  create index if not exists role_permissions_tenant_role_idx
    on public.role_permissions(tenant_id, role_slug);

  create table if not exists public.user_custom_permissions (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenants(id) on delete cascade,
    user_id uuid not null references public.app_users(id) on delete cascade,
    permission_slug text not null references public.permissions(slug) on delete cascade,
    granted boolean not null,
    created_at timestamptz not null default now(),
    constraint user_custom_permissions_unique unique (tenant_id, user_id, permission_slug)
  );

  create index if not exists user_custom_permissions_tenant_user_idx
    on public.user_custom_permissions(tenant_id, user_id);
end $$;

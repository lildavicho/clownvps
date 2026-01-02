/**
 * RBAC authorization middleware.
 *
 * Resolves permissions for the authenticated user and checks OR-match against required permissions.
 */

import type { NextFunction, Request, Response } from 'express';
import type { PoolClient } from 'pg';

function uniq(items: string[]): string[] {
  return Array.from(new Set(items));
}

function normalizeRoleSlug(role: string): string {
  if (role === 'tenant_admin') return 'store_admin';
  return role;
}

function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === '42703' /* undefined_column */ || code === '42P01' /* undefined_table */;
}

async function loadRolePermissionsV2(client: PoolClient, roleSlug: string): Promise<string[]> {
  const result = await client.query<{ permission_slug: string }>(
    `
      select p.slug as permission_slug
      from public.role_permissions rp
      join public.roles r on r.id = rp.role_id
      join public.permissions p on p.id = rp.permission_id
      where r.slug = $1
    `,
    [roleSlug]
  );
  return result.rows.map((row) => row.permission_slug);
}

async function loadRolePermissionsLegacy(client: PoolClient, tenantId: string, roleSlug: string): Promise<string[]> {
  const result = await client.query<{ permission_slug: string }>(
    `
      select permission_slug
      from public.role_permissions
      where tenant_id = $1 and role_slug = $2
    `,
    [tenantId, roleSlug]
  );
  return result.rows.map((row) => row.permission_slug);
}

async function loadRolePermissions(client: PoolClient, tenantId: string, roleSlug: string): Promise<string[]> {
  const normalized = normalizeRoleSlug(roleSlug);
  try {
    return await loadRolePermissionsV2(client, normalized);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    return loadRolePermissionsLegacy(client, tenantId, normalized);
  }
}

async function loadUserOverrides(
  client: PoolClient,
  tenantId: string,
  userId: string
): Promise<Array<{ permission_slug: string; granted: boolean }>> {
  try {
    const result = await client.query<{ permission_slug: string; granted: boolean }>(
      `
        select p.slug as permission_slug, ucp.granted
        from public.user_custom_permissions ucp
        join public.permissions p on p.id = ucp.permission_id
        where ucp.user_id = $1
      `,
      [userId]
    );
    return result.rows.map((row) => ({ permission_slug: row.permission_slug, granted: row.granted }));
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;

    const result = await client.query<{ permission_slug: string; granted: boolean }>(
      `
        select permission_slug, granted
        from public.user_custom_permissions
        where tenant_id = $1 and user_id = $2
      `,
      [tenantId, userId]
    );
    return result.rows.map((row) => ({ permission_slug: row.permission_slug, granted: row.granted }));
  }
}

async function resolveUserPermissions(req: Request): Promise<string[]> {
  if (!req.db || !req.tenant_id || !req.user_id || !req.role) return [];

  // Super admin bypass (API-level; you can keep this role outside tenant scope if desired).
  if (req.role === 'super_admin') {
    return ['*'];
  }

  const base = await loadRolePermissions(req.db, req.tenant_id, req.role);
  const overrides = await loadUserOverrides(req.db, req.tenant_id, req.user_id);

  const granted = new Set<string>(base);
  for (const o of overrides) {
    if (o.granted) granted.add(o.permission_slug);
    else granted.delete(o.permission_slug);
  }

  return uniq(Array.from(granted));
}

export function authorize(...required: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.tenant_id || !req.user_id || !req.role || !req.db) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    try {
      const permissions = await resolveUserPermissions(req);
      req.userPermissions = permissions;

      if (permissions.includes('*')) {
        next();
        return;
      }

      const ok = required.length === 0 || required.some((p) => permissions.includes(p));
      if (!ok) {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireSuperAdmin() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.role !== 'super_admin') {
      res.status(403).json({ success: false, error: 'Forbidden' });
      return;
    }
    next();
  };
}

export default authorize;

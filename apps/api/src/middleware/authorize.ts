/**
 * RBAC authorization middleware.
 *
 * Resolves permissions for the authenticated user and checks OR-match against required permissions.
 */

import type { NextFunction, Request, Response } from 'express';

function uniq(items: string[]): string[] {
  return Array.from(new Set(items));
}

async function loadRolePermissions(client: import('pg').PoolClient, tenantId: string, roleSlug: string): Promise<string[]> {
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

async function loadUserOverrides(
  client: import('pg').PoolClient,
  tenantId: string,
  userId: string
): Promise<Array<{ permission_slug: string; granted: boolean }>> {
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


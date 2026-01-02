/**
 * Users Routes (multi-tenant)
 *
 * Data model (repo schema):
 * - public.app_users: global user identity (email/password)
 * - public.user_roles: tenant-scoped role assignment
 * - public.user_custom_permissions: per-tenant overrides (optional)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { logAudit } from '../utils/auditLogger.js';

const router: ExpressRouter = Router();

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(1).max(255).optional(),
  role: z.string().min(1).max(64),
  branch_id: z.string().uuid().optional(),
  permissions: z
    .array(
      z.object({
        permission_slug: z.string().min(1),
        granted: z.boolean(),
      })
    )
    .optional(),
});

const updateUserSchema = z.object({
  full_name: z.string().min(1).max(255).optional(),
  is_active: z.boolean().optional(),
});

const updateRoleSchema = z.object({
  role: z.string().min(1).max(64),
});

const updatePermissionSchema = z.object({
  permission_slug: z.string().min(1).optional(),
  permission_id: z.string().uuid().optional(),
  granted: z.boolean(),
});

type UserRow = {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
};

type TenantUserRow = UserRow & {
  role: string;
  branch_id: string | null;
};

// GET /api/users
router.get(
  '/',
  tenantAuth,
  authorize('view_users'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const client = req.db!;

    const result = await client.query<TenantUserRow>(
      `
        select u.id, u.email, u.full_name, u.is_active,
               ur.role_name as role,
               ur.branch_id
        from public.user_roles ur
        join public.app_users u on u.id = ur.user_id
        where ur.tenant_id = $1
        order by coalesce(u.full_name, u.email) asc
      `,
      [tenantId]
    );

    res.json({
      success: true,
      data: result.rows.map((row) => ({
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        is_active: row.is_active,
        role: row.role,
        branch_id: row.branch_id,
      })),
      count: result.rowCount ?? result.rows.length,
    });
  })
);

// POST /api/users
router.post(
  '/',
  tenantAuth,
  authorize('create_users'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const client = req.db!;

    const existing = await client.query<{ id: string }>('select id from public.app_users where email = $1 limit 1', [
      parsed.data.email,
    ]);
    if (existing.rows.length > 0) {
      res.status(409).json({ success: false, error: 'Email ya registrado' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);

    await client.query('begin');
    try {
      const userInsert = await client.query<UserRow>(
        `
          insert into public.app_users (email, password_hash, full_name, is_active)
          values ($1, $2, $3, true)
          returning id, email, full_name, is_active
        `,
        [parsed.data.email, passwordHash, parsed.data.full_name ?? null]
      );

      const user = userInsert.rows[0];
      if (!user) throw new Error('Failed to create user');

      await client.query(
        `
          insert into public.user_roles (tenant_id, user_id, role_name, branch_id)
          values ($1, $2, $3, $4)
        `,
        [tenantId, user.id, parsed.data.role, parsed.data.branch_id ?? null]
      );

      if (parsed.data.permissions && parsed.data.permissions.length > 0) {
        for (const p of parsed.data.permissions) {
          await client.query(
            `
              insert into public.user_custom_permissions (tenant_id, user_id, permission_slug, granted)
              values ($1, $2, $3, $4)
              on conflict (tenant_id, user_id, permission_slug)
              do update set granted = excluded.granted
            `,
            [tenantId, user.id, p.permission_slug, p.granted]
          );
        }
      }

      await client.query('commit');

      await logAudit({
        client: req.db!,
        tenant_id: tenantId,
        user_id: req.user_id ?? null,
        action: 'CREATE',
        entity: 'user',
        entity_id: user.id,
        new_values: { email: user.email, full_name: user.full_name, role: parsed.data.role, branch_id: parsed.data.branch_id ?? null },
        ip_address: req.ip,
        user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
      });

      res.status(201).json({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          is_active: user.is_active,
          role: parsed.data.role,
          branch_id: parsed.data.branch_id ?? null,
        },
      });
    } catch (error: unknown) {
      await client.query('rollback');
      throw error;
    }
  })
);

// PUT /api/users/:id
router.put(
  '/:id',
  tenantAuth,
  authorize('edit_users'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateUserSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const userId = req.params.id;
    const client = req.db!;

    const membership = await client.query<{ user_id: string; role_name: string; branch_id: string | null }>(
      'select user_id, role_name, branch_id from public.user_roles where tenant_id = $1 and user_id = $2 limit 1',
      [tenantId, userId]
    );
    if (membership.rows.length === 0) {
      res.status(404).json({ success: false, error: 'User not found in this tenant' });
      return;
    }

    const before = await client.query<UserRow>('select id, email, full_name, is_active from public.app_users where id = $1', [userId]);
    if (before.rows.length === 0) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const updated = await client.query<UserRow>(
      `
        update public.app_users
        set
          full_name = coalesce($2, full_name),
          is_active = coalesce($3, is_active)
        where id = $1
        returning id, email, full_name, is_active
      `,
      [userId, parsed.data.full_name ?? null, parsed.data.is_active ?? null]
    );

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'UPDATE',
      entity: 'user',
      entity_id: userId,
      old_values: before.rows[0],
      new_values: updated.rows[0],
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({
      success: true,
      data: {
        ...updated.rows[0],
        role: membership.rows[0].role_name,
        branch_id: membership.rows[0].branch_id,
      },
    });
  })
);

// DELETE /api/users/:id
router.delete(
  '/:id',
  tenantAuth,
  authorize('delete_users'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const userId = req.params.id;
    const client = req.db!;

    const existing = await client.query<TenantUserRow>(
      `
        select u.id, u.email, u.full_name, u.is_active,
               ur.role_name as role,
               ur.branch_id
        from public.user_roles ur
        join public.app_users u on u.id = ur.user_id
        where ur.tenant_id = $1 and ur.user_id = $2
        limit 1
      `,
      [tenantId, userId]
    );
    if (existing.rows.length === 0) {
      res.status(404).json({ success: false, error: 'User not found in this tenant' });
      return;
    }

    await client.query('delete from public.user_custom_permissions where tenant_id = $1 and user_id = $2', [tenantId, userId]);
    await client.query('delete from public.user_roles where tenant_id = $1 and user_id = $2', [tenantId, userId]);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'DELETE',
      entity: 'user',
      entity_id: userId,
      old_values: existing.rows[0],
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({ success: true });
  })
);

// PUT /api/users/:id/role
router.put(
  '/:id/role',
  tenantAuth,
  authorize('assign_roles'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const userId = req.params.id;
    const client = req.db!;

    const before = await client.query<{ role_name: string }>(
      'select role_name from public.user_roles where tenant_id = $1 and user_id = $2 limit 1',
      [tenantId, userId]
    );
    if (before.rows.length === 0) {
      res.status(404).json({ success: false, error: 'User not found in this tenant' });
      return;
    }

    await client.query('update public.user_roles set role_name = $3 where tenant_id = $1 and user_id = $2', [
      tenantId,
      userId,
      parsed.data.role,
    ]);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'UPDATE',
      entity: 'user_role',
      entity_id: userId,
      old_values: { role: before.rows[0].role_name },
      new_values: { role: parsed.data.role },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({ success: true });
  })
);

// POST /api/users/:id/permissions
router.post(
  '/:id/permissions',
  tenantAuth,
  authorize('assign_roles'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updatePermissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const userId = req.params.id;
    const client = req.db!;

    let slug = parsed.data.permission_slug ?? null;
    if (!slug && parsed.data.permission_id) {
      const perm = await client.query<{ slug: string }>('select slug from public.permissions where id = $1 limit 1', [
        parsed.data.permission_id,
      ]);
      slug = perm.rows[0]?.slug ?? null;
    }

    if (!slug) {
      res.status(400).json({ success: false, error: 'permission_slug or permission_id is required' });
      return;
    }

    await client.query(
      `
        insert into public.user_custom_permissions (tenant_id, user_id, permission_slug, granted)
        values ($1, $2, $3, $4)
        on conflict (tenant_id, user_id, permission_slug)
        do update set granted = excluded.granted
      `,
      [tenantId, userId, slug, parsed.data.granted]
    );

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'UPDATE',
      entity: 'user_permission',
      entity_id: userId,
      new_values: { permission_slug: slug, granted: parsed.data.granted },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({ success: true });
  })
);

export default router;

/**
 * Auth Routes (JWT)
 *
 * - POST /api/auth/login
 * - POST /api/auth/register (guarded by x-api-key)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../config/database.js';

const router: ExpressRouter = Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  tenant_id: z.string().uuid().optional(),
  branch_id: z.string().uuid().optional(),
});

const RegisterSchema = z.object({
  tenant_id: z.string().uuid(),
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(1).optional(),
  role: z.enum(['tenant_admin', 'cashier']).optional(),
  branch_id: z.string().uuid().optional(),
});

type TenantLicenseStatus = {
  exists: boolean;
  licenseActive: boolean;
  licenseExpired: boolean;
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is required');
  return secret;
}

async function loadTenantStatus(tenantId: string): Promise<TenantLicenseStatus> {
  const tenant = await pool.query<{ id: string }>('select id from public.tenants where id = $1', [tenantId]);
  if (tenant.rows.length === 0) return { exists: false, licenseActive: false, licenseExpired: false };

  const license = await pool.query<{ status: string; expires_at: string | null }>(
    `
      select status, expires_at
      from public.licenses
      where tenant_id = $1
      order by expires_at desc nulls last
      limit 1
    `,
    [tenantId]
  );

  if (license.rows.length === 0) {
    return { exists: true, licenseActive: false, licenseExpired: true };
  }

  const row = license.rows[0];
  const status = row.status;
  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : null;
  const now = Date.now();
  const expired = expiresAt !== null ? expiresAt < now : false;
  const active = status === 'active' && !expired;
  return { exists: true, licenseActive: active, licenseExpired: expired || status !== 'active' };
}

function readApiKey(req: Request): string | null {
  const header = req.headers['x-api-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return null;
}

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password, tenant_id, branch_id } = LoginSchema.parse(req.body);

    const userResult = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string | null;
      is_active: boolean;
    }>(
      `
        select id, email, password_hash, full_name, is_active
        from public.app_users
        where email = $1
        limit 1
      `,
      [email]
    );

    if (userResult.rows.length === 0) {
      res.status(401).json({ success: false, error: 'Credenciales inválidas' });
      return;
    }

    const user = userResult.rows[0];
    if (!user.is_active) {
      res.status(403).json({ success: false, error: 'Usuario desactivado' });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      res.status(401).json({ success: false, error: 'Credenciales inválidas' });
      return;
    }

    const rolesResult = await pool.query<{
      tenant_id: string;
      role_name: string;
      branch_id: string | null;
    }>(
      `
        select tenant_id, role_name, branch_id
        from public.user_roles
        where user_id = $1
      `,
      [user.id]
    );

    if (rolesResult.rows.length === 0) {
      res.status(403).json({ success: false, error: 'Usuario sin acceso a ningún tenant' });
      return;
    }

    const candidates = rolesResult.rows;
    const selected =
      tenant_id
        ? candidates.find((r) => r.tenant_id === tenant_id) ?? null
        : candidates.length === 1
          ? candidates[0]
          : null;

    if (!selected) {
      res.status(400).json({
        success: false,
        error: tenant_id ? 'Tenant inválido para este usuario' : 'tenant_id requerido (usuario tiene múltiples tenants)',
        tenants: candidates.map((r) => ({ tenant_id: r.tenant_id, role: r.role_name, branch_id: r.branch_id })),
      });
      return;
    }

    const status = await loadTenantStatus(selected.tenant_id);
    if (!status.exists) {
      res.status(403).json({ success: false, error: 'Tenant no encontrado' });
      return;
    }
    if (!status.licenseActive) {
      res.status(402).json({ success: false, error: 'Suscripción expirada' });
      return;
    }

    const token = jwt.sign(
      {
        user_id: user.id,
        tenant_id: selected.tenant_id,
        role: selected.role_name,
        branch_id: branch_id ?? selected.branch_id ?? undefined,
      },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        tenant_id: selected.tenant_id,
        role: selected.role_name,
        branch_id: branch_id ?? selected.branch_id,
      },
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: 'Validation failed', details: error.flatten() });
      return;
    }
    console.error('[Auth] Login error:', error);
    res.status(500).json({ success: false, error: 'Error interno al iniciar sesión' });
  }
});

// POST /api/auth/register
// Guarded by x-api-key (use AUTHENTICATION_API_KEY).
router.post('/register', async (req: Request, res: Response) => {
  try {
    const expectedKey = process.env.AUTHENTICATION_API_KEY ?? null;
    if (!expectedKey) {
      res.status(503).json({ success: false, error: 'Registration disabled (missing AUTHENTICATION_API_KEY)' });
      return;
    }
    const providedKey = readApiKey(req);
    if (providedKey !== expectedKey) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    const { tenant_id, email, password, full_name, role, branch_id } = RegisterSchema.parse(req.body);

    const tenantStatus = await loadTenantStatus(tenant_id);
    if (!tenantStatus.exists) {
      res.status(400).json({ success: false, error: 'Tenant no encontrado' });
      return;
    }

    const existing = await pool.query<{ id: string }>('select id from public.app_users where email = $1 limit 1', [email]);
    if (existing.rows.length > 0) {
      res.status(409).json({ success: false, error: 'Email ya registrado' });
      return;
    }

    const password_hash = await bcrypt.hash(password, 10);

    const client = await pool.connect();
    try {
      await client.query('begin');

      const userInsert = await client.query<{ id: string; email: string; full_name: string | null }>(
        `
          insert into public.app_users (email, password_hash, full_name, is_active)
          values ($1, $2, $3, true)
          returning id, email, full_name
        `,
        [email, password_hash, full_name ?? null]
      );

      const newUser = userInsert.rows[0];
      if (!newUser) throw new Error('Failed to create user');

      const roleName = role ?? 'tenant_admin';

      await client.query(
        `
          insert into public.user_roles (tenant_id, user_id, role_name, branch_id)
          values ($1, $2, $3, $4)
        `,
        [tenant_id, newUser.id, roleName, branch_id ?? null]
      );

      await client.query('commit');

      res.json({
        success: true,
        user: {
          id: newUser.id,
          email: newUser.email,
          full_name: newUser.full_name,
          tenant_id,
          role: roleName,
          branch_id: branch_id ?? null,
        },
      });
    } catch (e: unknown) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: 'Validation failed', details: error.flatten() });
      return;
    }
    console.error('[Auth] Register error:', error);
    res.status(500).json({ success: false, error: 'Error interno al registrar usuario' });
  }
});

export default router;

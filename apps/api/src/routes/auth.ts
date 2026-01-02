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

function uniq(items: string[]): string[] {
  return Array.from(new Set(items));
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;

  const env = (process.env.NODE_ENV || 'development').toLowerCase();
  if (env !== 'production') {
    console.warn('[Auth] ⚠️ JWT_SECRET is missing; using insecure development fallback');
    return 'clownvps_jwt_secret_2025_secure_key_xyz';
  }

  throw new Error('JWT_SECRET is required');
}

async function loadTenantStatus(tenantId: string): Promise<TenantLicenseStatus> {
  const now = Date.now();

  let tenant: { id: string; status?: string | null; subscription_ends_at?: string | null; trial_ends_at?: string | null; is_active?: boolean | null } | null =
    null;

  try {
    const result = await pool.query<{
      id: string;
      status?: string | null;
      subscription_ends_at?: string | null;
      trial_ends_at?: string | null;
      is_active?: boolean | null;
    }>(
      `
        select id, status, subscription_ends_at, trial_ends_at, is_active
        from public.tenants
        where id = $1
        limit 1
      `,
      [tenantId]
    );
    tenant = result.rows[0] ?? null;
  } catch {
    const result = await pool.query<{ id: string }>('select id from public.tenants where id = $1 limit 1', [tenantId]);
    tenant = result.rows[0] ?? null;
  }

  if (!tenant) return { exists: false, licenseActive: false, licenseExpired: false };

  const tenantStatus = typeof tenant.status === 'string' ? tenant.status.toLowerCase() : null;
  const tenantActiveFlag = typeof tenant.is_active === 'boolean' ? tenant.is_active : true;
  const subscriptionEndsAt = typeof tenant.subscription_ends_at === 'string' ? Date.parse(tenant.subscription_ends_at) : NaN;
  const trialEndsAt = typeof tenant.trial_ends_at === 'string' ? Date.parse(tenant.trial_ends_at) : NaN;
  const tenantEnd = Number.isFinite(subscriptionEndsAt) ? subscriptionEndsAt : Number.isFinite(trialEndsAt) ? trialEndsAt : null;
  const tenantExpired = tenantEnd !== null ? tenantEnd < now : false;
  const tenantActive = tenantActiveFlag && (!tenantStatus || tenantStatus === 'active' || tenantStatus === 'trial') && !tenantExpired;

  if (tenantActive) return { exists: true, licenseActive: true, licenseExpired: false };

  const readLicense = async (): Promise<{ status: string; end: number | null } | null> => {
    try {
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
      const row = license.rows[0];
      if (!row) return null;
      const end = row.expires_at ? Date.parse(row.expires_at) : null;
      return { status: row.status, end: Number.isFinite(end) ? end : null };
    } catch (e: unknown) {
      if (!(e && typeof e === 'object' && 'code' in e)) return null;
      const code = (e as { code?: unknown }).code;
      if (code !== '42703' && code !== '42P01') return null;

      const license = await pool.query<{ status: string; period_end: string | null }>(
        `
          select status, period_end
          from public.licenses
          where tenant_id = $1
          order by period_end desc nulls last
          limit 1
        `,
        [tenantId]
      );
      const row = license.rows[0];
      if (!row) return null;
      const end = row.period_end ? Date.parse(row.period_end) : null;
      return { status: row.status, end: Number.isFinite(end) ? end : null };
    }
  };

  const license = await readLicense();
  if (!license) {
    return { exists: true, licenseActive: false, licenseExpired: true };
  }

  const licenseStatus = license.status.toLowerCase();
  const expired = license.end !== null ? license.end < now : false;
  const statusActive = licenseStatus === 'active' || licenseStatus === 'paid' || licenseStatus === 'trial';
  const active = statusActive && !expired;
  return { exists: true, licenseActive: active, licenseExpired: !active };
}

function readApiKey(req: Request): string | null {
  const header = req.headers['x-api-key'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return null;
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

async function loadRolePermissionsV2(roleSlug: string): Promise<string[]> {
  const result = await pool.query<{ permission_slug: string }>(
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

async function loadRolePermissionsLegacy(tenantId: string, roleSlug: string): Promise<string[]> {
  const result = await pool.query<{ permission_slug: string }>(
    `
      select permission_slug
      from public.role_permissions
      where tenant_id = $1 and role_slug = $2
    `,
    [tenantId, roleSlug]
  );
  return result.rows.map((row) => row.permission_slug);
}

async function loadRolePermissions(tenantId: string, roleSlug: string): Promise<string[]> {
  const normalized = normalizeRoleSlug(roleSlug);
  try {
    return await loadRolePermissionsV2(normalized);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    return loadRolePermissionsLegacy(tenantId, normalized);
  }
}

async function loadUserOverrides(
  tenantId: string,
  userId: string
): Promise<Array<{ permission_slug: string; granted: boolean }>> {
  try {
    const result = await pool.query<{ permission_slug: string; granted: boolean }>(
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

    const result = await pool.query<{ permission_slug: string; granted: boolean }>(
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

async function resolveUserPermissions(tenantId: string, userId: string, role: string): Promise<string[]> {
  if (role === 'super_admin' || role === 'reseller_admin') {
    return ['*'];
  }

  const base = await loadRolePermissions(tenantId, role);
  const overrides = await loadUserOverrides(tenantId, userId);

  const granted = new Set<string>(base);
  for (const o of overrides) {
    if (o.granted) granted.add(o.permission_slug);
    else granted.delete(o.permission_slug);
  }

  return uniq(Array.from(granted));
}

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password, tenant_id, branch_id } = LoginSchema.parse(req.body);

    console.log('[Auth] Login attempt:', email);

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
      console.log('[Auth] ❌ User not found:', email);
      res.status(401).json({ success: false, error: 'Credenciales invalidas' });
      return;
    }

    const user = userResult.rows[0];
    if (!user.is_active) {
      console.log('[Auth] ❌ User inactive:', email);
      res.status(403).json({ success: false, error: 'Usuario desactivado' });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      console.log('[Auth] ❌ Invalid password:', email);
      res.status(401).json({ success: false, error: 'Credenciales invalidas' });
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
      console.log('[Auth] ❌ No tenant roles:', email);
      res.status(403).json({ success: false, error: 'Usuario sin acceso a ningun tenant' });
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
      console.log('[Auth] ⚠️ Tenant selection required:', email);
      res.status(400).json({
        success: false,
        error: tenant_id ? 'Tenant invalido para este usuario' : 'tenant_id requerido (usuario tiene multiples tenants)',
        tenants: candidates.map((r) => ({ tenant_id: r.tenant_id, role: r.role_name, branch_id: r.branch_id })),
      });
      return;
    }

    const status = await loadTenantStatus(selected.tenant_id);
    if (!status.exists) {
      console.log('[Auth] ❌ Tenant not found:', selected.tenant_id);
      res.status(403).json({ success: false, error: 'Tenant no encontrado' });
      return;
    }
    if (!status.licenseActive) {
      console.log('[Auth] ❌ Subscription expired:', selected.tenant_id);
      res.status(402).json({ success: false, error: 'Suscripcion expirada' });
      return;
    }

    const permissions = await resolveUserPermissions(selected.tenant_id, user.id, selected.role_name);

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

    console.log('[Auth] ✅ Login successful:', email);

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
        permissions,
      },
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      console.log('[Auth] ❌ Validation failed:', error.flatten());
      res.status(400).json({ success: false, error: 'Datos invalidos', details: error.flatten() });
      return;
    }
    console.error('[Auth] Login error:', error);
    res.status(500).json({ success: false, error: 'Error interno al iniciar sesion' });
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

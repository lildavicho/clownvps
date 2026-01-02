/**
 * Multi-tenant authentication middleware.
 *
 * Verifies JWT from `Authorization: Bearer <token>` and attaches tenant/user context.
 * Also binds Postgres RLS settings on a request-scoped client via `set_config`.
 */

import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';

type JwtPayload = {
  tenant_id: string;
  user_id: string;
  role: string;
  branch_id?: string;
  exp?: number;
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required');
  }
  return secret;
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

async function loadTenantStatus(client: import('pg').PoolClient, tenantId: string): Promise<{
  exists: boolean;
  licenseActive: boolean;
  licenseExpired: boolean;
}> {
  const now = Date.now();
  let tenantRow:
    | {
        id: string;
        status?: unknown;
        subscription_ends_at?: unknown;
        trial_ends_at?: unknown;
        is_active?: unknown;
      }
    | null = null;

  try {
    const tenant = await client.query<{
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
    tenantRow = tenant.rows[0] ?? null;
  } catch {
    const tenant = await client.query<{ id: string }>('select id from public.tenants where id = $1 limit 1', [tenantId]);
    tenantRow = tenant.rows[0] ?? null;
  }

  if (!tenantRow) return { exists: false, licenseActive: false, licenseExpired: false };

  const statusRaw = typeof tenantRow.status === 'string' ? tenantRow.status.toLowerCase() : null;
  const isActiveFlag = typeof tenantRow.is_active === 'boolean' ? tenantRow.is_active : true;
  const subscriptionEndsAt = typeof tenantRow.subscription_ends_at === 'string' ? Date.parse(tenantRow.subscription_ends_at) : NaN;
  const trialEndsAt = typeof tenantRow.trial_ends_at === 'string' ? Date.parse(tenantRow.trial_ends_at) : NaN;

  const tenantEnd = Number.isFinite(subscriptionEndsAt) ? subscriptionEndsAt : Number.isFinite(trialEndsAt) ? trialEndsAt : null;
  const tenantExpired = tenantEnd !== null ? tenantEnd < now : false;
  const tenantActive = isActiveFlag && (!statusRaw || statusRaw === 'active' || statusRaw === 'trial') && !tenantExpired;

  // Prefer the tenant subscription fields when present; fall back to licenses table.
  if (tenantActive) return { exists: true, licenseActive: true, licenseExpired: false };

  const readLicense = async (): Promise<{ status: string; end: number | null } | null> => {
    try {
      const license = await client.query<{ status: string; expires_at: string | null }>(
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

      const license = await client.query<{ status: string; period_end: string | null }>(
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

export async function tenantAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readBearerToken(req);
  if (!token) {
    res.status(401).json({ success: false, error: 'Missing bearer token' });
    return;
  }

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
  } catch {
    res.status(401).json({ success: false, error: 'Invalid token' });
    return;
  }

  if (!decoded.tenant_id || !decoded.user_id || !decoded.role) {
    res.status(401).json({ success: false, error: 'Invalid token payload' });
    return;
  }

  const client = await pool.connect();
  try {
    const status = await loadTenantStatus(client, decoded.tenant_id);
    if (!status.exists) {
      res.status(403).json({ success: false, error: 'Tenant not found' });
      return;
    }
    if (!status.licenseActive) {
      res.status(402).json({ success: false, error: 'Subscription expired' });
      return;
    }

    // Bind RLS settings for this request connection.
    await client.query("select set_config('app.tenant_id', $1, true)", [decoded.tenant_id]);
    await client.query("select set_config('app.user_id', $1, true)", [decoded.user_id]);
    await client.query("select set_config('app.role', $1, true)", [decoded.role]);

    req.tenant_id = decoded.tenant_id;
    req.user_id = decoded.user_id;
    req.role = decoded.role;
    req.branch_id = decoded.branch_id ?? null;
    req.db = client;

    res.on('finish', () => {
      client.release();
    });

    next();
  } catch (error) {
    client.release();
    next(error);
  }
}

export default tenantAuth;

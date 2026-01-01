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
  const tenant = await client.query<{ id: string }>('select id from public.tenants where id = $1', [tenantId]);
  if (tenant.rows.length === 0) return { exists: false, licenseActive: false, licenseExpired: false };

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


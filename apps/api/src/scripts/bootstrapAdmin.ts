/**
 * Development helper: bootstrap an initial admin user.
 *
 * Usage:
 *   pnpm --filter @clownvaps/api bootstrap:admin
 *
 * Optional env vars:
 *   BOOTSTRAP_ADMIN_EMAIL
 *   BOOTSTRAP_ADMIN_PASSWORD
 *   TENANT_ID
 */

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required`);
    return value;
}

function randomPassword(length = 16): string {
    const bytes = crypto.randomBytes(Math.ceil(length * 0.75));
    return bytes
        .toString('base64')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, length);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readUuidEnv(name: string): string | undefined {
    const raw = process.env[name];
    if (!raw) return undefined;
    const trimmed = raw.trim();
    return UUID_RE.test(trimmed) ? trimmed : undefined;
}

async function main(): Promise<void> {
    const databaseUrl = requireEnv('DATABASE_URL');

    const pool = new Pool({
        connectionString: databaseUrl,
        ssl: { rejectUnauthorized: false },
        max: 1,
    });

    try {
        const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@clownvps.com').trim().toLowerCase();
        const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || randomPassword(18);

        const tenantId =
            readUuidEnv('TENANT_ID') ||
            (
                await pool.query<{ id: string }>(
                    'select id from public.tenants order by created_at asc nulls last limit 1'
                )
            ).rows[0]?.id;

        if (!tenantId) {
            throw new Error('No tenant found. Create a tenant first (public.tenants).');
        }

        const branch = await pool.query<{ id: string; name: string }>(
            'select id, name from public.branches where tenant_id = $1 order by created_at asc nulls last limit 1',
            [tenantId]
        );

        let branchId: string;
        let branchName: string;

        if (branch.rows.length > 0) {
            branchId = branch.rows[0].id;
            branchName = branch.rows[0].name;
        } else {
            const inserted = await pool.query<{ id: string; name: string }>(
                'insert into public.branches (tenant_id, name) values ($1, $2) returning id, name',
                [tenantId, 'Sucursal Principal']
            );
            branchId = inserted.rows[0].id;
            branchName = inserted.rows[0].name;
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const existingUser = await pool.query<{ id: string }>(
            'select id from public.app_users where email = $1 limit 1',
            [email]
        );

        let userId: string;
        if (existingUser.rows.length > 0) {
            userId = existingUser.rows[0].id;
            await pool.query('update public.app_users set password_hash = $2, is_active = true where id = $1', [
                userId,
                passwordHash,
            ]);
        } else {
            const inserted = await pool.query<{ id: string }>(
                'insert into public.app_users (email, password_hash, full_name, is_active) values ($1, $2, $3, true) returning id',
                [email, passwordHash, 'Admin',]
            );
            userId = inserted.rows[0].id;
        }

        const existingRole = await pool.query<{ id: string }>(
            'select id from public.user_roles where tenant_id = $1 and user_id = $2 limit 1',
            [tenantId, userId]
        );

        if (existingRole.rows.length > 0) {
            await pool.query('update public.user_roles set role_name = $2, branch_id = $3 where id = $1', [
                existingRole.rows[0].id,
                'super_admin',
                branchId,
            ]);
        } else {
            await pool.query(
                'insert into public.user_roles (tenant_id, user_id, role_name, branch_id) values ($1, $2, $3, $4)',
                [tenantId, userId, 'super_admin', branchId]
            );
        }

        console.log('');
        console.log('[Bootstrap] ✅ Admin user ready');
        console.log(`[Bootstrap] Email: ${email}`);
        console.log(`[Bootstrap] Password: ${password}`);
        console.log(`[Bootstrap] Tenant: ${tenantId}`);
        console.log(`[Bootstrap] Branch: ${branchName} (${branchId})`);
        console.log('');
    } finally {
        await pool.end();
    }
}

main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Bootstrap] ❌ Failed:', message);
    process.exit(1);
});

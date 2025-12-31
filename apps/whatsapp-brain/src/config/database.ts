/**
 * PostgreSQL Database Configuration
 * Connects to Neon PostgreSQL with SSL
 */

import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
    console.error('[DB] ERROR: DATABASE_URL environment variable is required');
    process.exit(1);
}

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false,
    },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

pool.on('connect', () => {
    console.log('[DB] Connected to Neon PostgreSQL');
});

pool.on('error', (err) => {
    console.error('[DB] Pool error:', err);
});

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
    text: string,
    params?: unknown[]
): Promise<pg.QueryResult<T>> {
    const start = Date.now();
    try {
        const result = await pool.query<T>(text, params);
        const duration = Date.now() - start;
        console.log('[DB] Query', { duration: `${duration}ms`, rows: result.rowCount });
        return result;
    } catch (error) {
        console.error('[DB] Query error:', error);
        throw error;
    }
}

export async function testConnection(): Promise<boolean> {
    try {
        await pool.query('SELECT NOW()');
        return true;
    } catch {
        return false;
    }
}

export default pool;

/**
 * PostgreSQL Database Configuration
 * Connects to Neon PostgreSQL with SSL
 */

import pg from 'pg';

const { Pool } = pg;

// Validate DATABASE_URL
if (!process.env.DATABASE_URL) {
    console.error('[DB] ERROR: DATABASE_URL environment variable is required');
    process.exit(1);
}

// Create connection pool with Neon-optimized settings
export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false, // Required for Neon
    },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

// Log connection events
pool.on('connect', () => {
    console.log('[DB] Client connected to Neon PostgreSQL');
});

pool.on('error', (err) => {
    console.error('[DB] Unexpected error on idle client:', err);
});

/**
 * Execute a SQL query with parameters
 */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
    text: string,
    params?: unknown[]
): Promise<pg.QueryResult<T>> {
    const start = Date.now();
    try {
        const result = await pool.query<T>(text, params);
        const duration = Date.now() - start;
        console.log('[DB] Query', {
            text: text.substring(0, 60).replace(/\s+/g, ' '),
            duration: `${duration}ms`,
            rows: result.rowCount,
        });
        return result;
    } catch (error) {
        console.error('[DB] Query error:', error);
        throw error;
    }
}

/**
 * Get a client from the pool for transactions
 */
export async function getClient(): Promise<pg.PoolClient> {
    const client = await pool.connect();
    return client;
}

/**
 * Execute a transaction with automatic BEGIN/COMMIT/ROLLBACK
 */
export async function transaction<T>(
    callback: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('[DB] Transaction rolled back:', error);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Test database connection
 */
export async function testConnection(): Promise<boolean> {
    try {
        const result = await pool.query('SELECT NOW() as now');
        console.log('[DB] Connection test successful:', result.rows[0].now);
        return true;
    } catch (error) {
        console.error('[DB] Connection test failed:', error);
        return false;
    }
}

export default pool;

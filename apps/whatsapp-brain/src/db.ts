import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { config } from "./config.js";

export const pool = new Pool({
  connectionString: config.databaseUrl,
});

pool.on("error", (error) => {
  console.error("Unexpected PG error:", error);
});

export const withClient = async <T>(fn: (client: PoolClient) => Promise<T>) => {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
};

export const withTransaction = async <T>(fn: (client: PoolClient) => Promise<T>) =>
  withClient(async (client) => {
    await client.query("BEGIN");
    try {
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });

export const query = async <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: readonly unknown[]
) => pool.query<T>(text, params ? [...params] : undefined);

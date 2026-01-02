/**
 * Audit Logger
 *
 * Persists security-relevant actions into `public.audit_logs`.
 *
 * Schema (from db/migrations/0001_init.sql):
 * - tenant_id (uuid, not null)
 * - user_id (uuid, nullable)
 * - action (text, not null)
 * - entity (text, nullable)
 * - entity_id (uuid, nullable)
 * - meta (jsonb, not null)
 */

import { pool } from '../config/database.js';

export type AuditLogParams = {
  client?: import('pg').PoolClient;
  tenant_id: string;
  user_id?: string | null;
  action: string;
  entity: string;
  entity_id?: string | null;
  old_values?: unknown;
  new_values?: unknown;
  ip_address?: string | null;
  user_agent?: string | null;
  meta?: Record<string, unknown>;
};

export async function logAudit(params: AuditLogParams): Promise<void> {
  try {
    const client = params.client ?? pool;
    const meta: Record<string, unknown> = {
      ...(params.meta ?? {}),
      ...(params.old_values !== undefined ? { old_values: params.old_values } : {}),
      ...(params.new_values !== undefined ? { new_values: params.new_values } : {}),
      ...(params.ip_address ? { ip_address: params.ip_address } : {}),
      ...(params.user_agent ? { user_agent: params.user_agent } : {}),
    };

    await client.query(
      `
        insert into public.audit_logs (tenant_id, user_id, action, entity, entity_id, meta)
        values ($1, $2, $3, $4, $5, $6::jsonb)
      `,
      [
        params.tenant_id,
        params.user_id ?? null,
        params.action,
        params.entity,
        params.entity_id ?? null,
        JSON.stringify(meta),
      ]
    );
  } catch (error) {
    // Avoid failing the main request flow on audit write errors.
    console.error('[Audit] Failed to write audit log:', error);
  }
}

export default logAudit;

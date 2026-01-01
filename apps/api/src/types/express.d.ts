import type { PoolClient } from 'pg';

declare global {
  namespace Express {
    interface Request {
      tenant_id?: string;
      user_id?: string;
      role?: string;
      branch_id?: string | null;
      userPermissions?: string[];
      db?: PoolClient;
    }
  }
}

export {};


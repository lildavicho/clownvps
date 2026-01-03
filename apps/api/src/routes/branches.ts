/**
 * Branches Routes (multi-tenant)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';

const router: ExpressRouter = Router();

// GET /api/branches
router.get(
  '/',
  tenantAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const client = req.db!;

    const result = await client.query<{ id: string; tenant_id: string; name: string }>(
      `
        select id, tenant_id, name
        from public.branches
        where tenant_id = $1
        order by name asc
      `,
      [tenantId]
    );

    res.json({ success: true, data: result.rows, count: result.rows.length });
  })
);

export default router;


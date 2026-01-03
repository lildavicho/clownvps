/**
 * Inventory Movements Routes (multi-tenant + RBAC)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';

const router: ExpressRouter = Router();

const listQuerySchema = z.object({
  branch_id: z.string().uuid().optional(),
  variant_id: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

type MovementRow = {
  id: string;
  tenant_id: string;
  branch_id: string;
  variant_id: string;
  type: string;
  qty: string | number;
  ref_type: string | null;
  ref_id: string | null;
  created_at: string;
  product_name: string;
  variant_sku: string | null;
};

function toNumber(value: string | number | null): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function getBranchId(req: Request): string {
  const fromReq = req.branch_id;
  if (typeof fromReq === 'string' && fromReq.length > 0) return fromReq;
  const header = req.headers['x-branch-id'];
  if (typeof header === 'string' && header.length > 0) return header;
  const env = process.env.BRANCH_ID;
  if (env && env.length > 0) return env;
  return '00000000-0000-0000-0000-000000000001';
}

// GET /api/inventory/movements
router.get(
  '/',
  tenantAuth,
  authorize('view_inventory'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const branchId = parsed.data.branch_id ?? getBranchId(req);
    const variantId = parsed.data.variant_id ?? null;
    const limit = parsed.data.limit ?? 25;
    const client = req.db!;

    const params: unknown[] = [tenantId, branchId];
    let where = 'where im.tenant_id = $1 and im.branch_id = $2';
    let idx = 3;
    if (variantId) {
      where += ` and im.variant_id = $${idx}`;
      params.push(variantId);
      idx += 1;
    }

    params.push(limit);

    const result = await client.query<MovementRow>(
      `
        select
          im.id,
          im.tenant_id,
          im.branch_id,
          im.variant_id,
          im.type,
          im.qty,
          im.ref_type,
          im.ref_id::text,
          im.created_at,
          p.name as product_name,
          pv.sku as variant_sku
        from public.inventory_movements im
        join public.product_variants pv
          on pv.tenant_id = im.tenant_id and pv.id = im.variant_id
        join public.products p
          on p.tenant_id = pv.tenant_id and p.id = pv.product_id
        ${where}
        order by im.created_at desc
        limit $${idx}
      `,
      params
    );

    const data = result.rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenant_id,
      branch_id: row.branch_id,
      variant_id: row.variant_id,
      type: row.type,
      qty: toNumber(row.qty),
      ref_type: row.ref_type,
      ref_id: row.ref_id,
      created_at: row.created_at,
      product_name: row.product_name,
      variant_sku: row.variant_sku,
    }));

    res.json({ success: true, data, count: data.length });
  })
);

export default router;


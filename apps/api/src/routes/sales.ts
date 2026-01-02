/**
 * Sales Routes (multi-tenant + RBAC)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';

import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateQuery, createSaleSchema, salesQuerySchema } from '../middleware/validation.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { salesService } from '../services/salesService.js';
import { logAudit } from '../utils/auditLogger.js';

const router: ExpressRouter = Router();

function getBranchId(req: Request): string {
  const fromReq = req.branch_id;
  if (typeof fromReq === 'string' && fromReq.length > 0) return fromReq;
  const header = req.headers['x-branch-id'];
  if (typeof header === 'string' && header.length > 0) return header;
  const env = process.env.BRANCH_ID;
  if (env && env.length > 0) return env;
  return '00000000-0000-0000-0000-000000000001';
}

// GET /api/sales
router.get(
  '/',
  tenantAuth,
  authorize('view_sales'),
  validateQuery(salesQuerySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const { page, limit, status, from, to } = req.query as {
      page?: number;
      limit?: number;
      status?: string;
      from?: string;
      to?: string;
    };

    const result = await salesService.getSales(
      {
        page: page || 1,
        limit: limit || 20,
        status,
        from,
        to,
      },
      tenantId
    );

    res.json({
      success: true,
      data: result.data,
      meta: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  })
);

// GET /api/sales/:id
router.get(
  '/:id',
  tenantAuth,
  authorize('view_sales'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const sale = await salesService.getSaleByIdForTenant(req.params.id, tenantId);

    res.json({
      success: true,
      data: sale,
    });
  })
);

// POST /api/sales
router.post(
  '/',
  tenantAuth,
  authorize('create_sales'),
  validateBody(createSaleSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const branchId = getBranchId(req);

    const sale = await salesService.createSaleForTenant(tenantId, branchId, req.body);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'CREATE',
      entity: 'sale',
      entity_id: sale.id,
      new_values: { total: sale.total, status: sale.status, branch_id: sale.branch_id },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.status(201).json({
      success: true,
      data: sale,
      message: `Sale ${sale.id} created successfully`,
    });
  })
);

// POST /api/sales/:id/cancel
router.post(
  '/:id/cancel',
  tenantAuth,
  authorize('cancel_sales'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const branchId = getBranchId(req);
    const sale = await salesService.cancelSaleForTenant(tenantId, branchId, req.params.id);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'UPDATE',
      entity: 'sale',
      entity_id: req.params.id,
      new_values: { status: 'cancelled' },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({
      success: true,
      data: sale,
      message: 'Sale cancelled and inventory restored',
    });
  })
);

export default router;

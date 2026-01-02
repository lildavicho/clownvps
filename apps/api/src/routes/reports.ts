/**
 * Reports Routes (multi-tenant + RBAC)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { reportService } from '../services/reportService.js';

const router: ExpressRouter = Router();

const dateRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function readRange(query: unknown): { from: string; to: string } | null {
  const parsed = dateRangeSchema.safeParse(query);
  if (!parsed.success) return null;
  const from = parsed.data.from ?? parsed.data.start_date ?? null;
  const to = parsed.data.to ?? parsed.data.end_date ?? null;
  if (!from || !to) return null;
  return { from, to };
}

// GET /api/reports/dashboard
router.get(
  '/dashboard',
  tenantAuth,
  authorize('view_sales_reports', 'view_inventory_reports'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const summary = await reportService.getDashboardSummary(tenantId);

    res.json({ success: true, data: summary });
  })
);

// GET /api/reports/sales
router.get(
  '/sales',
  tenantAuth,
  authorize('view_sales_reports'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const range = readRange(req.query);
    if (!range) {
      res.status(400).json({ success: false, error: 'Query params required: from/to (YYYY-MM-DD)' });
      return;
    }

    const report = await reportService.getSalesReport(range, tenantId);
    res.json({ success: true, data: report, filters: range });
  })
);

// GET /api/reports/top-products
router.get(
  '/top-products',
  tenantAuth,
  authorize('view_sales_reports'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const range = readRange(req.query);
    if (!range) {
      res.status(400).json({ success: false, error: 'Query params required: from/to (YYYY-MM-DD)' });
      return;
    }

    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 10;
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, limitRaw)) : 10;

    const data = await reportService.getTopProducts(range, tenantId, limit);
    res.json({ success: true, data, count: data.length });
  })
);

// GET /api/reports/inventory-value
router.get(
  '/inventory-value',
  tenantAuth,
  authorize('view_inventory_reports'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const branchId = typeof req.query.branch_id === 'string' ? req.query.branch_id : null;
    const data = await reportService.getInventoryValue(tenantId, branchId);
    res.json({ success: true, data });
  })
);

// GET /api/reports/financial
router.get(
  '/financial',
  tenantAuth,
  authorize('view_financial_reports'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const range = readRange(req.query);
    if (!range) {
      res.status(400).json({ success: false, error: 'Query params required: from/to (YYYY-MM-DD)' });
      return;
    }

    const data = await reportService.getFinancialReport(tenantId, range);
    res.json({ success: true, data });
  })
);

export default router;


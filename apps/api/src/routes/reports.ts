/**
 * Reports Routes
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { reportService } from '../services/reportService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateQuery, reportQuerySchema } from '../middleware/validation.js';

const router: ExpressRouter = Router();

/**
 * GET /api/reports/sales
 * Get sales report for date range
 */
router.get(
    '/sales',
    validateQuery(reportQuerySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { from, to } = req.query as { from: string; to: string };

        const report = await reportService.getSalesReport({ from, to });

        res.json({
            success: true,
            data: report,
            filters: { from, to },
        });
    })
);

/**
 * GET /api/reports/dashboard
 * Get dashboard summary (today + month)
 */
router.get(
    '/dashboard',
    asyncHandler(async (req: Request, res: Response) => {
        const summary = await reportService.getDashboardSummary();

        res.json({
            success: true,
            data: summary,
        });
    })
);

export default router;

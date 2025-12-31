/**
 * Sales Routes
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { salesService } from '../services/salesService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateQuery, createSaleSchema, salesQuerySchema } from '../middleware/validation.js';

const router: ExpressRouter = Router();

/**
 * GET /api/sales
 * Get sales with pagination and filters
 */
router.get(
    '/',
    validateQuery(salesQuerySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, status, from, to } = req.query as {
            page?: number;
            limit?: number;
            status?: string;
            from?: string;
            to?: string;
        };

        const result = await salesService.getSales({
            page: page || 1,
            limit: limit || 20,
            status,
            from,
            to,
        });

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

/**
 * GET /api/sales/:id
 * Get a single sale by ID
 */
router.get(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
        const sale = await salesService.getSaleById(req.params.id);

        res.json({
            success: true,
            data: sale,
        });
    })
);

/**
 * POST /api/sales
 * Create a new sale (TRANSACTIONAL)
 */
router.post(
    '/',
    validateBody(createSaleSchema),
    asyncHandler(async (req: Request, res: Response) => {
        const sale = await salesService.createSale(req.body);

        res.status(201).json({
            success: true,
            data: sale,
            message: `Sale ${sale.id} created successfully`,
        });
    })
);

/**
 * POST /api/sales/:id/cancel
 * Cancel a sale and restore inventory
 */
router.post(
    '/:id/cancel',
    asyncHandler(async (req: Request, res: Response) => {
        const sale = await salesService.cancelSale(req.params.id);

        res.json({
            success: true,
            data: sale,
            message: 'Sale cancelled and inventory restored',
        });
    })
);

export default router;

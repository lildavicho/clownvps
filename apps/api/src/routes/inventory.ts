/**
 * Inventory Routes
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { inventoryService } from '../services/inventoryService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateQuery, updateInventorySchema, inventoryQuerySchema } from '../middleware/validation.js';

const router: ExpressRouter = Router();

/**
 * GET /api/inventory
 * Get inventory with product details
 */
router.get(
    '/',
    validateQuery(inventoryQuerySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { branch_id, low_stock } = req.query as {
            branch_id?: string;
            low_stock?: string;
        };

        const inventory = await inventoryService.getInventory({
            branchId: branch_id,
            lowStock: low_stock === 'true',
        });

        res.json({
            success: true,
            data: inventory,
            count: inventory.length,
        });
    })
);

/**
 * GET /api/inventory/low-stock
 * Get items with low stock
 */
router.get(
    '/low-stock',
    asyncHandler(async (req: Request, res: Response) => {
        const threshold = parseInt(req.query.threshold as string) || 10;
        const items = await inventoryService.getLowStock(threshold);

        res.json({
            success: true,
            data: items,
            count: items.length,
        });
    })
);

/**
 * GET /api/inventory/:variantId
 * Get stock for a specific variant
 */
router.get(
    '/:variantId',
    asyncHandler(async (req: Request, res: Response) => {
        const stock = await inventoryService.getStock(req.params.variantId);

        res.json({
            success: true,
            data: { variant_id: req.params.variantId, stock },
        });
    })
);

/**
 * PUT /api/inventory/:variantId
 * Update stock for a variant
 */
router.put(
    '/:variantId',
    validateBody(updateInventorySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { quantity, reason } = req.body as { quantity: number; reason?: string };

        const inventory = await inventoryService.updateStock(
            req.params.variantId,
            quantity
        );

        console.log(`[Inventory] Stock updated: ${req.params.variantId} → ${quantity} (${reason || 'manual'})`);

        res.json({
            success: true,
            data: inventory,
            message: 'Stock updated successfully',
        });
    })
);

/**
 * POST /api/inventory/:variantId/adjust
 * Adjust stock (add or subtract)
 */
router.post(
    '/:variantId/adjust',
    validateBody(updateInventorySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { quantity, reason } = req.body as { quantity: number; reason?: string };

        const inventory = await inventoryService.adjustStock(
            req.params.variantId,
            quantity
        );

        console.log(`[Inventory] Stock adjusted: ${req.params.variantId} by ${quantity} (${reason || 'adjustment'})`);

        res.json({
            success: true,
            data: inventory,
            message: 'Stock adjusted successfully',
        });
    })
);

/**
 * POST /api/inventory/check
 * Check availability for multiple items
 */
router.post(
    '/check',
    asyncHandler(async (req: Request, res: Response) => {
        const items = req.body.items as Array<{ variantId: string; qty: number }>;
        const result = await inventoryService.checkAvailability(items);

        res.json({
            success: true,
            data: result,
        });
    })
);

export default router;

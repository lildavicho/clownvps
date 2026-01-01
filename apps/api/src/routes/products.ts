/**
 * Products Routes
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { productService } from '../services/productService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateQuery, searchQuerySchema } from '../middleware/validation.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { z } from 'zod';
import { notifyProductCreated } from '../websockets/syncServer.js';

const router: ExpressRouter = Router();

const productCreateSchema = z.object({
    name: z.string().min(3, 'Name must be at least 3 characters'),
    brand: z.string().min(1),
    model: z.string().optional(),
    flavor: z.string().min(1),
    nicotine: z.string().min(1),
    puffs: z.number().int().min(0),
    price: z.number().min(0.01),
    cost: z.number().min(0.01),
    stock: z.number().int().min(0),
    image_url: z.string().url(),
});

/**
 * GET /api/products
 * Get all products with optional search
 */
router.get(
    '/',
    tenantAuth,
    validateQuery(searchQuerySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { q, active, limit, offset } = req.query as {
            q?: string;
            active?: string;
            limit?: number;
            offset?: number;
        };

        let products;

        if (q) {
            products = await productService.searchProducts(q, req.tenant_id);
        } else {
            products = await productService.getProducts({
                active: active === undefined ? true : active === 'true',
                limit: limit || 100,
                offset: offset || 0,
            }, req.tenant_id);
        }

        res.json({
            success: true,
            data: products,
            count: products.length,
        });
    })
);

/**
 * GET /api/products/:id
 * Get a single product by ID
 */
router.get(
    '/:id',
    tenantAuth,
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.getProductById(req.params.id, req.tenant_id);

        res.json({
            success: true,
            data: product,
        });
    })
);

/**
 * POST /api/products
 * Create a new product with variant
 */
router.post(
    '/',
    tenantAuth,
    authorize('create_products'),
    asyncHandler(async (req: Request, res: Response) => {
        const parsed = productCreateSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
            return;
        }

        const tenantId = req.tenant_id as string;
        const branchId = (req.branch_id as string | null) || (typeof req.headers['x-branch-id'] === 'string' ? req.headers['x-branch-id'] : null) || process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';

        const dto = parsed.data;
        const product = await productService.createProductForTenant(tenantId, branchId, {
            name: dto.name,
            description: `${dto.brand}${dto.model ? ` ${dto.model}` : ''} - ${dto.flavor} - ${dto.nicotine} - ${dto.puffs} puffs`,
            variant: {
                sku: `${dto.brand.replace(/\s+/g, '-').toUpperCase()}-${dto.puffs}-${Date.now()}`,
                attributes: {
                    brand: dto.brand,
                    model: dto.model,
                    flavor: dto.flavor,
                    nicotine: dto.nicotine,
                    puffs: dto.puffs,
                },
                price: dto.price,
                cost: dto.cost,
                image_url: dto.image_url,
            },
            stock: dto.stock,
        });

        notifyProductCreated(tenantId, {
            product_id: product.id,
            name: product.name,
        });

        res.status(201).json({
            success: true,
            data: product,
            message: 'Product created successfully',
        });
    })
);

/**
 * GET /api/products/search/:query
 * Search products by name, brand, or flavor
 */
router.get(
    '/search/:query',
    tenantAuth,
    asyncHandler(async (req: Request, res: Response) => {
        const products = await productService.searchProducts(req.params.query, req.tenant_id);

        res.json({
            success: true,
            data: products,
            count: products.length,
        });
    })
);

export default router;

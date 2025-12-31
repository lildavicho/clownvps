/**
 * Products Routes
 */

import { Router, Request, Response, type Router as ExpressRouter } from 'express';
import { productService } from '../services/productService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateQuery, createProductSchema, searchQuerySchema } from '../middleware/validation.js';

const router: ExpressRouter = Router();

/**
 * GET /api/products
 * Get all products with optional search
 */
router.get(
    '/',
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
            products = await productService.searchProducts(q);
        } else {
            products = await productService.getProducts({
                active: active === undefined ? true : active === 'true',
                limit: limit || 100,
                offset: offset || 0,
            });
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
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.getProductById(req.params.id);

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
    validateBody(createProductSchema),
    asyncHandler(async (req: Request, res: Response) => {
        const product = await productService.createProduct(req.body);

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
    asyncHandler(async (req: Request, res: Response) => {
        const products = await productService.searchProducts(req.params.query);

        res.json({
            success: true,
            data: products,
            count: products.length,
        });
    })
);

export default router;

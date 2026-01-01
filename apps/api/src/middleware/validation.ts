/**
 * Zod Validation Schemas
 */

import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';

// =============================================================================
// PRODUCT SCHEMAS
// =============================================================================

export const variantAttributesSchema = z.object({
    brand: z.string().optional(),
    model: z.string().optional(),
    flavor: z.string().optional(),
    nicotine: z.string().optional(),
    puffs: z.number().int().positive().optional(),
}).passthrough();

export const createProductSchema = z.object({
    name: z.string().min(1, 'Product name is required').max(255),
    description: z.string().max(1000).optional(),
    variant: z.object({
        sku: z.string().max(50).optional(),
        attributes: variantAttributesSchema,
        price: z.number().positive('Price must be positive'),
        cost: z.number().nonnegative().optional(),
        image_url: z.string().url().optional().or(z.literal('')),
    }),
    stock: z.number().int().nonnegative().optional(),
});

export const searchQuerySchema = z.object({
    q: z.string().min(1).optional(),
    active: z.enum(['true', 'false']).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

// =============================================================================
// INVENTORY SCHEMAS
// =============================================================================

export const updateInventorySchema = z.object({
    quantity: z.number(),
    reason: z.string().max(255).optional(),
});

export const inventoryQuerySchema = z.object({
    branch_id: z.string().uuid().optional(),
    low_stock: z.enum(['true', 'false']).optional(),
});

// =============================================================================
// SALES SCHEMAS
// =============================================================================

export const saleItemSchema = z.object({
    variant_id: z.string().uuid('Invalid variant ID'),
    qty: z.number().positive('Quantity must be positive'),
    price: z.number().nonnegative('Price cannot be negative'),
});

export const paymentSchema = z.object({
    method: z.enum(['efectivo', 'transferencia', 'tarjeta']),
    amount: z.number().positive('Amount must be positive'),
    reference: z.string().max(100).optional(),
});

export const createSaleSchema = z.object({
    customer_phone: z.string().max(20).optional(),
    items: z.array(saleItemSchema).min(1, 'At least one item is required'),
    payments: z.array(paymentSchema).min(1, 'At least one payment is required'),
    discount: z.number().nonnegative().default(0),
    tax: z.number().nonnegative().default(0),
    shipping: z.number().nonnegative().default(0),
});

export const salesQuerySchema = z.object({
    page: z.string().regex(/^\d+$/).transform(Number).default('1'),
    limit: z.string().regex(/^\d+$/).transform(Number).default('20'),
    status: z.enum(['paid', 'pending', 'cancelled']).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
});

// =============================================================================
// REPORT SCHEMAS
// =============================================================================

export const reportQuerySchema = z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date format: YYYY-MM-DD'),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date format: YYYY-MM-DD'),
});

// =============================================================================
// VALIDATION HELPER
// =============================================================================

/**
 * Middleware factory for validating request body
 */
export function validateBody<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>) {
    return (req: Request, res: Response, next: NextFunction): void => {
        try {
            req.body = schema.parse(req.body);
            next();
        } catch (error) {
            next(error);
        }
    };
}

/**
 * Middleware factory for validating query params
 */
export function validateQuery<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>) {
    return (req: Request, res: Response, next: NextFunction): void => {
        try {
            req.query = schema.parse(req.query) as unknown as typeof req.query;
            next();
        } catch (error) {
            next(error);
        }
    };
}

/**
 * Middleware factory for validating URL params
 */
export function validateParams<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>) {
    return (req: Request, res: Response, next: NextFunction): void => {
        try {
            req.params = schema.parse(req.params) as unknown as typeof req.params;
            next();
        } catch (error) {
            next(error);
        }
    };
}

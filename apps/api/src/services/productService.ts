/**
 * Product Service
 * Handles product and variant operations
 */

import { pool, query } from '../config/database.js';
import { Product, ProductVariant, CreateProductDTO, NotFoundError } from '../types/index.js';
import crypto from 'crypto';

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';
const DEFAULT_BRANCH_ID = '00000000-0000-0000-0000-000000000001';

function getTenantIdFallback(): string {
    return process.env.TENANT_ID || DEFAULT_TENANT_ID;
}

function getBranchIdFallback(): string {
    return process.env.BRANCH_ID || DEFAULT_BRANCH_ID;
}

/**
 * Get all active products with their variants
 */
export async function getProducts(options?: {
    active?: boolean;
    limit?: number;
    offset?: number;
}, tenantId?: string): Promise<Product[]> {
    const { active = true, limit = 100, offset = 0 } = options || {};
    const scopedTenantId = tenantId || getTenantIdFallback();

    // Get products
    const productsResult = await query<Product>(
        `SELECT id, tenant_id, name, description, active, created_at
     FROM products
     WHERE tenant_id = $1
       AND ($2::boolean IS NULL OR active = $2)
     ORDER BY name ASC
     LIMIT $3 OFFSET $4`,
        [scopedTenantId, active, limit, offset]
    );

    if (productsResult.rows.length === 0) {
        return [];
    }

    // Get variants for all products
    const productIds = productsResult.rows.map((p) => p.id);
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, image_url, active
     FROM product_variants
     WHERE tenant_id = $1
       AND product_id = ANY($2)
       AND active = true
     ORDER BY sku`,
        [scopedTenantId, productIds]
    );

    // Group variants by product
    const variantsByProduct = new Map<string, ProductVariant[]>();
    for (const variant of variantsResult.rows) {
        const list = variantsByProduct.get(variant.product_id) || [];
        list.push({
            ...variant,
            price: Number(variant.price),
            cost: Number(variant.cost),
        });
        variantsByProduct.set(variant.product_id, list);
    }

    // Attach variants to products
    return productsResult.rows.map((product) => ({
        ...product,
        variants: variantsByProduct.get(product.id) || [],
    }));
}

/**
 * Get a single product by ID
 */
export async function getProductById(productId: string, tenantId?: string): Promise<Product> {
    const scopedTenantId = tenantId || getTenantIdFallback();
    const productResult = await query<Product>(
        `SELECT id, tenant_id, name, description, active, created_at
     FROM products
     WHERE tenant_id = $1 AND id = $2`,
        [scopedTenantId, productId]
    );

    if (productResult.rows.length === 0) {
        throw new NotFoundError('Product');
    }

    const product = productResult.rows[0];

    // Get variants
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, image_url, active
     FROM product_variants
     WHERE tenant_id = $1 AND product_id = $2`,
        [scopedTenantId, productId]
    );

    return {
        ...product,
        variants: variantsResult.rows.map((v) => ({
            ...v,
            price: Number(v.price),
            cost: Number(v.cost),
        })),
    };
}

/**
 * Search products by name, brand, or flavor
 */
export async function searchProducts(searchQuery: string, tenantId?: string): Promise<Product[]> {
    const pattern = `%${searchQuery}%`;
    const scopedTenantId = tenantId || getTenantIdFallback();

    const result = await query<Product & { variants: ProductVariant[] }>(
        `SELECT DISTINCT p.id, p.tenant_id, p.name, p.description, p.active, p.created_at
     FROM products p
     LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.tenant_id = p.tenant_id
     WHERE p.tenant_id = $1
       AND p.active = true
       AND (
         p.name ILIKE $2
         OR p.description ILIKE $2
         OR pv.sku ILIKE $2
         OR pv.attributes->>'brand' ILIKE $2
         OR pv.attributes->>'flavor' ILIKE $2
         OR pv.attributes->>'model' ILIKE $2
       )
     ORDER BY p.name
     LIMIT 20`,
        [scopedTenantId, pattern]
    );

    if (result.rows.length === 0) {
        return [];
    }

    // Get variants for found products
    const productIds = result.rows.map((p) => p.id);
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, image_url, active
     FROM product_variants
     WHERE tenant_id = $1
       AND product_id = ANY($2)
       AND active = true`,
        [scopedTenantId, productIds]
    );

    const variantsByProduct = new Map<string, ProductVariant[]>();
    for (const variant of variantsResult.rows) {
        const list = variantsByProduct.get(variant.product_id) || [];
        list.push({
            ...variant,
            price: Number(variant.price),
            cost: Number(variant.cost),
        });
        variantsByProduct.set(variant.product_id, list);
    }

    return result.rows.map((product) => ({
        ...product,
        variants: variantsByProduct.get(product.id) || [],
    }));
}

/**
 * Create a new product with variant and initial stock
 */
export async function createProduct(data: CreateProductDTO): Promise<Product> {
    return createProductForTenant(getTenantIdFallback(), getBranchIdFallback(), data);
}

export async function createProductForTenant(tenantId: string, branchId: string, data: CreateProductDTO): Promise<Product> {

    const client = await pool.connect();

    const sku = data.variant.sku && data.variant.sku.trim().length > 0
        ? data.variant.sku.trim()
        : `SKU-${Date.now().toString().slice(-8)}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;

    try {
        await client.query('BEGIN');

        // 1. Insert product
        const productResult = await client.query<Product>(
            `INSERT INTO products (tenant_id, name, description, active)
             VALUES ($1, $2, $3, true)
             RETURNING id, tenant_id, name, description, active, created_at`,
            [tenantId, data.name, data.description || null]
        );

        const product = productResult.rows[0];

        // 2. Insert variant (with image_url)
        const variantResult = await client.query<ProductVariant>(
            `INSERT INTO product_variants (tenant_id, product_id, sku, attributes, price, cost, image_url, active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, true)
             RETURNING id, tenant_id, product_id, sku, attributes, price, cost, image_url, active`,
            [
                tenantId,
                product.id,
                sku,
                JSON.stringify(data.variant.attributes),
                data.variant.price,
                data.variant.cost || 0,
                data.variant.image_url || null,
            ]
        );

        const variant = variantResult.rows[0];

        // 3. Insert initial stock if provided
        if (data.stock !== undefined && data.stock >= 0) {
            await client.query(
                `INSERT INTO inventory (tenant_id, branch_id, variant_id, stock, updated_at)
                 VALUES ($1, $2, $3, $4, NOW())
                 ON CONFLICT (tenant_id, branch_id, variant_id)
                 DO UPDATE SET stock = $4, updated_at = NOW()`,
                [tenantId, branchId, variant.id, data.stock]
            );
        }

        await client.query('COMMIT');

        return {
            ...product,
            variants: [
                {
                    ...variant,
                    price: Number(variant.price),
                    cost: Number(variant.cost),
                },
            ],
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export const productService = {
    getProducts,
    getProductById,
    searchProducts,
    createProduct,
    createProductForTenant,
};

export default productService;

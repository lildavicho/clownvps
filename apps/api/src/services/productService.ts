/**
 * Product Service
 * Handles product and variant operations
 */

import { query } from '../config/database.js';
import { Product, ProductVariant, CreateProductDTO, NotFoundError } from '../types/index.js';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';

/**
 * Get all active products with their variants
 */
export async function getProducts(options?: {
    active?: boolean;
    limit?: number;
    offset?: number;
}): Promise<Product[]> {
    const { active = true, limit = 100, offset = 0 } = options || {};

    // Get products
    const productsResult = await query<Product>(
        `SELECT id, tenant_id, name, description, active, created_at
     FROM products
     WHERE tenant_id = $1
       AND ($2::boolean IS NULL OR active = $2)
     ORDER BY name ASC
     LIMIT $3 OFFSET $4`,
        [TENANT_ID, active, limit, offset]
    );

    if (productsResult.rows.length === 0) {
        return [];
    }

    // Get variants for all products
    const productIds = productsResult.rows.map((p) => p.id);
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, active
     FROM product_variants
     WHERE tenant_id = $1
       AND product_id = ANY($2)
       AND active = true
     ORDER BY sku`,
        [TENANT_ID, productIds]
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
export async function getProductById(productId: string): Promise<Product> {
    const productResult = await query<Product>(
        `SELECT id, tenant_id, name, description, active, created_at
     FROM products
     WHERE tenant_id = $1 AND id = $2`,
        [TENANT_ID, productId]
    );

    if (productResult.rows.length === 0) {
        throw new NotFoundError('Product');
    }

    const product = productResult.rows[0];

    // Get variants
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, active
     FROM product_variants
     WHERE tenant_id = $1 AND product_id = $2`,
        [TENANT_ID, productId]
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
export async function searchProducts(searchQuery: string): Promise<Product[]> {
    const pattern = `%${searchQuery}%`;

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
        [TENANT_ID, pattern]
    );

    if (result.rows.length === 0) {
        return [];
    }

    // Get variants for found products
    const productIds = result.rows.map((p) => p.id);
    const variantsResult = await query<ProductVariant>(
        `SELECT id, tenant_id, product_id, sku, attributes, price, cost, active
     FROM product_variants
     WHERE tenant_id = $1
       AND product_id = ANY($2)
       AND active = true`,
        [TENANT_ID, productIds]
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
 * Create a new product with variant
 */
export async function createProduct(data: CreateProductDTO): Promise<Product> {
    // Insert product
    const productResult = await query<Product>(
        `INSERT INTO products (tenant_id, name, description, active)
     VALUES ($1, $2, $3, true)
     RETURNING id, tenant_id, name, description, active, created_at`,
        [TENANT_ID, data.name, data.description || null]
    );

    const product = productResult.rows[0];

    // Insert variant
    const variantResult = await query<ProductVariant>(
        `INSERT INTO product_variants (tenant_id, product_id, sku, attributes, price, cost, active)
     VALUES ($1, $2, $3, $4, $5, $6, true)
     RETURNING id, tenant_id, product_id, sku, attributes, price, cost, active`,
        [
            TENANT_ID,
            product.id,
            data.variant.sku || null,
            JSON.stringify(data.variant.attributes),
            data.variant.price,
            data.variant.cost || 0,
        ]
    );

    return {
        ...product,
        variants: [
            {
                ...variantResult.rows[0],
                price: Number(variantResult.rows[0].price),
                cost: Number(variantResult.rows[0].cost),
            },
        ],
    };
}

export const productService = {
    getProducts,
    getProductById,
    searchProducts,
    createProduct,
};

export default productService;

/**
 * Inventory Service for WhatsApp Brain
 * Searches products with stock information
 */

import { query } from '../config/database.js';
import { ProductVariant, VariantAttributes } from '../types/index.js';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';
const BRANCH_ID = process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';

interface ProductWithStock {
  variant_id: string;
  product_name: string;
  variant_sku: string;
  attributes: VariantAttributes;
  price: number;
  stock: number;
}

/**
 * Search products by text (name, brand, flavor, etc.)
 */
export async function searchProducts(searchQuery: string): Promise<ProductWithStock[]> {
  const pattern = `%${searchQuery}%`;

  const result = await query<{
    variant_id: string;
    product_name: string;
    variant_sku: string;
    attributes: VariantAttributes;
    price: string;
    stock: string;
  }>(
    `SELECT 
       pv.id as variant_id,
       p.name as product_name,
       pv.sku as variant_sku,
       pv.attributes,
       pv.price,
       COALESCE(i.stock, 0) as stock
     FROM products p
     JOIN product_variants pv ON p.id = pv.product_id AND pv.tenant_id = p.tenant_id
     LEFT JOIN inventory i ON pv.id = i.variant_id AND i.tenant_id = pv.tenant_id AND i.branch_id = $2
     WHERE p.tenant_id = $1
       AND p.active = true
       AND pv.active = true
       AND COALESCE(i.stock, 0) > 0
       AND (
         p.name ILIKE $3
         OR p.description ILIKE $3
         OR pv.sku ILIKE $3
         OR pv.attributes->>'brand' ILIKE $3
         OR pv.attributes->>'flavor' ILIKE $3
         OR pv.attributes->>'model' ILIKE $3
       )
     ORDER BY i.stock DESC, p.name
     LIMIT 5`,
    [TENANT_ID, BRANCH_ID, pattern]
  );

  return result.rows.map(row => ({
    variant_id: row.variant_id,
    product_name: row.product_name,
    variant_sku: row.variant_sku || 'N/A',
    attributes: row.attributes,
    price: parseFloat(row.price),
    stock: parseFloat(row.stock),
  }));
}

/**
 * Get stock for a specific variant
 */
export async function getStock(variantId: string): Promise<number> {
  const result = await query<{ stock: string }>(
    `SELECT COALESCE(stock, 0) as stock FROM inventory
     WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
    [TENANT_ID, BRANCH_ID, variantId]
  );

  return result.rows.length > 0 ? parseFloat(result.rows[0].stock) : 0;
}

/**
 * Check availability for multiple items
 */
export async function checkAvailability(
  items: Array<{ variantId: string; qty: number }>
): Promise<{ available: boolean; unavailable: Array<{ variantId: string; requested: number; available: number }> }> {
  const unavailable: Array<{ variantId: string; requested: number; available: number }> = [];

  for (const item of items) {
    const stock = await getStock(item.variantId);
    if (stock < item.qty) {
      unavailable.push({
        variantId: item.variantId,
        requested: item.qty,
        available: stock,
      });
    }
  }

  return { available: unavailable.length === 0, unavailable };
}

export const inventoryService = {
  searchProducts,
  getStock,
  checkAvailability,
};

export default inventoryService;

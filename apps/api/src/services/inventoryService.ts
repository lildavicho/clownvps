/**
 * Inventory Service
 * Handles stock management operations
 */

import { query } from '../config/database.js';
import { InventoryItem, StockCheckItem, NotFoundError, ConflictError } from '../types/index.js';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';
const BRANCH_ID = process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';

/**
 * Get inventory with product details
 */
export async function getInventory(options?: {
    branchId?: string;
    lowStock?: boolean;
}): Promise<InventoryItem[]> {
    const branchId = options?.branchId || BRANCH_ID;
    const lowStock = options?.lowStock || false;

    const result = await query<InventoryItem>(
        `SELECT 
       i.tenant_id,
       i.branch_id,
       i.variant_id,
       i.stock,
       i.updated_at,
       p.name as product_name,
       pv.sku as variant_sku,
       pv.attributes as variant_attributes,
       pv.price
     FROM inventory i
     JOIN product_variants pv ON i.variant_id = pv.id
     JOIN products p ON pv.product_id = p.id
     WHERE i.tenant_id = $1
       AND i.branch_id = $2
       AND pv.active = true
       AND p.active = true
       ${lowStock ? 'AND i.stock <= 10' : ''}
     ORDER BY p.name, pv.sku`,
        [TENANT_ID, branchId]
    );

    return result.rows.map((row) => ({
        ...row,
        stock: Number(row.stock),
        price: row.price ? Number(row.price) : undefined,
    }));
}

/**
 * Get stock for a specific variant
 */
export async function getStock(variantId: string, branchId?: string): Promise<number> {
    const result = await query<{ stock: number }>(
        `SELECT stock FROM inventory
     WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
        [TENANT_ID, branchId || BRANCH_ID, variantId]
    );

    if (result.rows.length === 0) {
        return 0;
    }

    return Number(result.rows[0].stock);
}

/**
 * Update stock for a variant
 */
export async function updateStock(
    variantId: string,
    quantity: number,
    branchId?: string
): Promise<InventoryItem> {
    const branch = branchId || BRANCH_ID;

    // Use UPSERT to create or update inventory record
    const result = await query<InventoryItem>(
        `INSERT INTO inventory (tenant_id, branch_id, variant_id, stock, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (tenant_id, branch_id, variant_id)
     DO UPDATE SET stock = $4, updated_at = NOW()
     RETURNING tenant_id, branch_id, variant_id, stock, updated_at`,
        [TENANT_ID, branch, variantId, quantity]
    );

    return {
        ...result.rows[0],
        stock: Number(result.rows[0].stock),
    };
}

/**
 * Adjust stock (add or subtract)
 */
export async function adjustStock(
    variantId: string,
    adjustment: number,
    branchId?: string
): Promise<InventoryItem> {
    const branch = branchId || BRANCH_ID;

    const result = await query<InventoryItem>(
        `INSERT INTO inventory (tenant_id, branch_id, variant_id, stock, updated_at)
     VALUES ($1, $2, $3, GREATEST(0, $4), NOW())
     ON CONFLICT (tenant_id, branch_id, variant_id)
     DO UPDATE SET 
       stock = GREATEST(0, inventory.stock + $4),
       updated_at = NOW()
     RETURNING tenant_id, branch_id, variant_id, stock, updated_at`,
        [TENANT_ID, branch, variantId, adjustment]
    );

    return {
        ...result.rows[0],
        stock: Number(result.rows[0].stock),
    };
}

/**
 * Check availability for multiple items
 */
export async function checkAvailability(
    items: StockCheckItem[],
    branchId?: string
): Promise<{
    available: boolean;
    unavailable: Array<{ variantId: string; requested: number; available: number }>;
}> {
    const branch = branchId || BRANCH_ID;
    const unavailable: Array<{ variantId: string; requested: number; available: number }> = [];

    for (const item of items) {
        const result = await query<{ stock: number }>(
            `SELECT COALESCE(stock, 0) as stock FROM inventory
       WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
            [TENANT_ID, branch, item.variantId]
        );

        const available = result.rows.length > 0 ? Number(result.rows[0].stock) : 0;

        if (available < item.qty) {
            unavailable.push({
                variantId: item.variantId,
                requested: item.qty,
                available,
            });
        }
    }

    return {
        available: unavailable.length === 0,
        unavailable,
    };
}

/**
 * Decrease stock for multiple items (used in sales)
 */
export async function decreaseStock(
    items: Array<{ variantId: string; qty: number }>,
    branchId?: string,
    client?: unknown
): Promise<void> {
    const branch = branchId || BRANCH_ID;
    const queryFn = client ? (client as { query: typeof query }).query.bind(client) : query;

    for (const item of items) {
        await queryFn(
            `UPDATE inventory
       SET stock = stock - $4, updated_at = NOW()
       WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
            [TENANT_ID, branch, item.variantId, item.qty]
        );
    }
}

/**
 * Increase stock for multiple items (used in sale cancellation)
 */
export async function increaseStock(
    items: Array<{ variantId: string; qty: number }>,
    branchId?: string
): Promise<void> {
    const branch = branchId || BRANCH_ID;

    for (const item of items) {
        await query(
            `UPDATE inventory
       SET stock = stock + $4, updated_at = NOW()
       WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
            [TENANT_ID, branch, item.variantId, item.qty]
        );
    }
}

/**
 * Get low stock items
 */
export async function getLowStock(threshold: number = 10): Promise<InventoryItem[]> {
    const result = await query<InventoryItem>(
        `SELECT 
       i.tenant_id,
       i.branch_id,
       i.variant_id,
       i.stock,
       i.updated_at,
       p.name as product_name,
       pv.sku as variant_sku,
       pv.attributes as variant_attributes,
       pv.price
     FROM inventory i
     JOIN product_variants pv ON i.variant_id = pv.id
     JOIN products p ON pv.product_id = p.id
     WHERE i.tenant_id = $1
       AND i.stock <= $2
       AND i.stock > 0
       AND pv.active = true
       AND p.active = true
     ORDER BY i.stock ASC`,
        [TENANT_ID, threshold]
    );

    return result.rows.map((row) => ({
        ...row,
        stock: Number(row.stock),
        price: row.price ? Number(row.price) : undefined,
    }));
}

export const inventoryService = {
    getInventory,
    getStock,
    updateStock,
    adjustStock,
    checkAvailability,
    decreaseStock,
    increaseStock,
    getLowStock,
};

export default inventoryService;

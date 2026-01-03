/**
 * Sales Service
 * Handles transactional sale operations
 */

import { query, transaction } from '../config/database.js';
import { Sale, SaleItem, Payment, CreateSaleDTO, NotFoundError, ConflictError } from '../types/index.js';

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';
const DEFAULT_BRANCH_ID = '00000000-0000-0000-0000-000000000001';

function getTenantIdFallback(): string {
    return process.env.TENANT_ID || DEFAULT_TENANT_ID;
}

function getBranchIdFallback(): string {
    return process.env.BRANCH_ID || DEFAULT_BRANCH_ID;
}

/**
 * Create a new sale with items and payments (TRANSACTIONAL)
 */
export async function createSale(data: CreateSaleDTO): Promise<Sale> {
    return createSaleForTenant(getTenantIdFallback(), getBranchIdFallback(), data);
}

export async function createSaleForTenant(tenantId: string, branchId: string, data: CreateSaleDTO): Promise<Sale> {
    // Calculate totals
    const subtotal = data.items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const discount = data.discount || 0;
    const tax = data.tax || 0;
    const shipping = data.shipping || 0;
    const total = subtotal - discount + tax + shipping;

    // Validate payment amount
    const paymentTotal = data.payments.reduce((sum, p) => sum + p.amount, 0);
    if (paymentTotal < total) {
        throw new ConflictError(
            `Payment amount ($${paymentTotal.toFixed(2)}) is less than total ($${total.toFixed(2)})`
        );
    }

    const qtyByVariantId = new Map<string, number>();
    for (const item of data.items) {
        qtyByVariantId.set(item.variant_id, (qtyByVariantId.get(item.variant_id) ?? 0) + item.qty);
    }

    // Execute transaction
    return await transaction(async (client) => {
        // 0. Validate stock (FOR UPDATE)
        for (const [variantId, qty] of qtyByVariantId.entries()) {
            const stockResult = await client.query<{ stock: string | number }>(
                `select stock
                 from inventory
                 where tenant_id = $1 and branch_id = $2 and variant_id = $3
                 for update`,
                [tenantId, branchId, variantId]
            );

            const current = stockResult.rows.length > 0 ? Number(stockResult.rows[0].stock) : 0;
            if (current < qty) {
                throw new ConflictError(`Insufficient stock for ${variantId}: requested ${qty}, available ${current}`);
            }
        }

        // 1. Insert sale
        const saleResult = await client.query<Sale>(
            `INSERT INTO sales (
         tenant_id, branch_id, customer_phone, 
         subtotal, discount, tax, shipping, total, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'paid')
       RETURNING id, tenant_id, branch_id, customer_id, customer_phone,
                 subtotal, discount, tax, shipping, total, status, created_at`,
            [tenantId, branchId, data.customer_phone || null, subtotal, discount, tax, shipping, total]
        );

        const sale = saleResult.rows[0];

        // 2. Insert sale items
        const itemsInserted: SaleItem[] = [];
        for (const item of data.items) {
            const lineTotal = item.price * item.qty;
            const itemResult = await client.query<SaleItem>(
                `INSERT INTO sale_items (tenant_id, sale_id, variant_id, qty, price, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, sale_id, variant_id, qty, price, line_total`,
                [tenantId, sale.id, item.variant_id, item.qty, item.price, lineTotal]
            );
            itemsInserted.push({
                ...itemResult.rows[0],
                qty: Number(itemResult.rows[0].qty),
                price: Number(itemResult.rows[0].price),
                line_total: Number(itemResult.rows[0].line_total),
            });
        }

        // 3. Update inventory (decrease stock)
        for (const [variantId, qty] of qtyByVariantId.entries()) {
            await client.query(
                `UPDATE inventory
         SET stock = stock - $4, updated_at = NOW()
         WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
                [tenantId, branchId, variantId, qty]
            );

            await client.query(
                `
                  insert into inventory_movements (tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id)
                  values ($1, $2, $3, 'sale', $4, 'sale', $5)
                `,
                [tenantId, branchId, variantId, qty, sale.id]
            );
        }

        // 4. Insert payments
        const paymentsInserted: Payment[] = [];
        for (const payment of data.payments) {
            const paymentResult = await client.query<Payment>(
                `INSERT INTO payments (tenant_id, sale_id, method, amount, reference)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, sale_id, method, amount, reference, created_at`,
                [tenantId, sale.id, payment.method, payment.amount, payment.reference || null]
            );
            paymentsInserted.push({
                ...paymentResult.rows[0],
                amount: Number(paymentResult.rows[0].amount),
            });
        }

        return {
            ...sale,
            subtotal: Number(sale.subtotal),
            discount: Number(sale.discount),
            tax: Number(sale.tax),
            shipping: Number(sale.shipping),
            total: Number(sale.total),
            items: itemsInserted,
            payments: paymentsInserted,
        };
    });
}

/**
 * Get a sale by ID with items and payments
 */
export async function getSaleById(saleId: string): Promise<Sale> {
    return getSaleByIdForTenant(saleId, getTenantIdFallback());
}

export async function getSaleByIdForTenant(saleId: string, tenantId: string): Promise<Sale> {
    const saleResult = await query<Sale>(
        `SELECT id, tenant_id, branch_id, customer_id, customer_phone,
            subtotal, discount, tax, shipping, total, status, created_at
     FROM sales
     WHERE tenant_id = $1 AND id = $2`,
        [tenantId, saleId]
    );

    if (saleResult.rows.length === 0) {
        throw new NotFoundError('Sale');
    }

    const sale = saleResult.rows[0];

    // Get items with product info
    const itemsResult = await query<SaleItem & { product_name: string; variant_sku: string }>(
        `SELECT si.id, si.sale_id, si.variant_id, si.qty, si.price, si.line_total,
            p.name as product_name, pv.sku as variant_sku
     FROM sale_items si
     JOIN product_variants pv ON pv.tenant_id = $2 AND si.variant_id = pv.id
     JOIN products p ON p.tenant_id = $2 AND pv.product_id = p.id
     WHERE si.sale_id = $1 AND si.tenant_id = $2`,
        [saleId, tenantId]
    );

    // Get payments
    const paymentsResult = await query<Payment>(
        `SELECT id, sale_id, method, amount, reference, created_at
     FROM payments
     WHERE tenant_id = $2 AND sale_id = $1`,
        [saleId, tenantId]
    );

    return {
        ...sale,
        subtotal: Number(sale.subtotal),
        discount: Number(sale.discount),
        tax: Number(sale.tax),
        shipping: Number(sale.shipping),
        total: Number(sale.total),
        items: itemsResult.rows.map((item) => ({
            ...item,
            qty: Number(item.qty),
            price: Number(item.price),
            line_total: Number(item.line_total),
        })),
        payments: paymentsResult.rows.map((p) => ({
            ...p,
            amount: Number(p.amount),
        })),
    };
}

/**
 * Get sales with pagination
 */
export async function getSales(options?: {
    page?: number;
    limit?: number;
    status?: string;
    from?: string;
    to?: string;
}, tenantId?: string): Promise<{ data: Sale[]; total: number; page: number; limit: number }> {
    const page = options?.page || 1;
    const limit = Math.min(options?.limit || 20, 100);
    const offset = (page - 1) * limit;
    const scopedTenantId = tenantId || getTenantIdFallback();

    let whereClause = 'WHERE tenant_id = $1';
    const params: unknown[] = [scopedTenantId];
    let paramIndex = 2;

    if (options?.status) {
        whereClause += ` AND status = $${paramIndex}`;
        params.push(options.status);
        paramIndex++;
    }

    if (options?.from) {
        whereClause += ` AND created_at >= $${paramIndex}::date`;
        params.push(options.from);
        paramIndex++;
    }

    if (options?.to) {
        whereClause += ` AND created_at < ($${paramIndex}::date + interval '1 day')`;
        params.push(options.to);
        paramIndex++;
    }

    // Get total count
    const countResult = await query<{ count: string }>(
        `SELECT COUNT(*) as count FROM sales ${whereClause}`,
        params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    // Get sales
    const salesResult = await query<Sale>(
        `SELECT id, tenant_id, branch_id, customer_id, customer_phone,
            subtotal, discount, tax, shipping, total, status, created_at
     FROM sales
     ${whereClause}
     ORDER BY created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
        [...params, limit, offset]
    );

    return {
        data: salesResult.rows.map((sale) => ({
            ...sale,
            subtotal: Number(sale.subtotal),
            discount: Number(sale.discount),
            tax: Number(sale.tax),
            shipping: Number(sale.shipping),
            total: Number(sale.total),
        })),
        total,
        page,
        limit,
    };
}

/**
 * Cancel a sale and restore inventory
 */
export async function cancelSale(saleId: string): Promise<Sale> {
    return cancelSaleForTenant(getTenantIdFallback(), getBranchIdFallback(), saleId);
}

export async function cancelSaleForTenant(tenantId: string, branchId: string, saleId: string): Promise<Sale> {
    return await transaction(async (client) => {
        // Get sale
        const saleResult = await client.query<Sale>(
            `SELECT id, tenant_id, branch_id, status
       FROM sales
       WHERE tenant_id = $1 AND id = $2`,
            [tenantId, saleId]
        );

        if (saleResult.rows.length === 0) {
            throw new NotFoundError('Sale');
        }

        const sale = saleResult.rows[0];

        if (sale.status === 'cancelled') {
            throw new ConflictError('Sale is already cancelled');
        }

        // Get sale items to restore inventory
        const itemsResult = await client.query<{ variant_id: string; qty: number }>(
            `SELECT variant_id, qty FROM sale_items WHERE tenant_id = $2 AND sale_id = $1`,
            [saleId, tenantId]
        );

        // Restore inventory
        const restoreBranchId = sale.branch_id || branchId;
        const qtyByVariantId = new Map<string, number>();
        for (const item of itemsResult.rows) {
            qtyByVariantId.set(item.variant_id, (qtyByVariantId.get(item.variant_id) ?? 0) + Number(item.qty));
        }

        for (const [variantId, qty] of qtyByVariantId.entries()) {
            await client.query(
                `UPDATE inventory
         SET stock = stock + $4, updated_at = NOW()
         WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
                [tenantId, restoreBranchId, variantId, qty]
            );

            await client.query(
                `
                  insert into inventory_movements (tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id)
                  values ($1, $2, $3, 'sale_cancel', $4, 'sale_cancel', $5)
                `,
                [tenantId, restoreBranchId, variantId, qty, saleId]
            );
        }

        // Update sale status
        const updateResult = await client.query<Sale>(
            `UPDATE sales
       SET status = 'cancelled'
       WHERE tenant_id = $2 AND id = $1
       RETURNING id, tenant_id, branch_id, customer_id, customer_phone,
                 subtotal, discount, tax, shipping, total, status, created_at`,
            [saleId, tenantId]
        );

        const updatedSale = updateResult.rows[0];
        return {
            ...updatedSale,
            subtotal: Number(updatedSale.subtotal),
            discount: Number(updatedSale.discount),
            tax: Number(updatedSale.tax),
            shipping: Number(updatedSale.shipping),
            total: Number(updatedSale.total),
        };
    });
}

export const salesService = {
    createSale,
    createSaleForTenant,
    getSaleById,
    getSaleByIdForTenant,
    getSales,
    cancelSale,
    cancelSaleForTenant,
};

export default salesService;

/**
 * Sales Service for WhatsApp Brain
 * Processes sales with inventory updates
 */

import { query } from '../config/database.js';
import { inventoryService } from './inventoryService.js';
import { CreateSaleData, SaleResult, SaleItem } from '../types/index.js';
import pg from 'pg';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';
const BRANCH_ID = process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';

/**
 * Create a sale with transactional inventory update
 */
export async function createSale(data: CreateSaleData): Promise<SaleResult> {
  // Pre-validate stock
  const stockCheck = await inventoryService.checkAvailability(
    data.items.map(item => ({ variantId: item.variant_id, qty: item.qty }))
  );

  if (!stockCheck.available) {
    const details = stockCheck.unavailable
      .map(u => `Producto ${u.variantId}: solicitado ${u.requested}, disponible ${u.available}`)
      .join('; ');
    throw new Error(`Stock insuficiente: ${details}`);
  }

  // Calculate totals
  const subtotal = data.items.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const shipping = data.shipping || 0;
  const total = subtotal + shipping;

  // Get client from pool for transaction
  const { pool } = await import('../config/database.js');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Insert sale
    const saleResult = await client.query<{
      id: string;
      total: string;
      status: string;
      created_at: string;
    }>(
      `INSERT INTO sales (
         tenant_id, branch_id, customer_phone,
         subtotal, discount, tax, shipping, total, status
       )
       VALUES ($1, $2, $3, $4, 0, 0, $5, $6, 'paid')
       RETURNING id, total, status, created_at`,
      [TENANT_ID, BRANCH_ID, data.customer_phone, subtotal, shipping, total]
    );

    const sale = saleResult.rows[0];

    // 2. Insert sale items and update inventory
    const insertedItems: SaleItem[] = [];
    for (const item of data.items) {
      const lineTotal = item.price * item.qty;

      // Insert sale item
      await client.query(
        `INSERT INTO sale_items (sale_id, variant_id, qty, price, line_total)
         VALUES ($1, $2, $3, $4, $5)`,
        [sale.id, item.variant_id, item.qty, item.price, lineTotal]
      );

      // Update inventory
      await client.query(
        `UPDATE inventory
         SET stock = stock - $4, updated_at = NOW()
         WHERE tenant_id = $1 AND branch_id = $2 AND variant_id = $3`,
        [TENANT_ID, BRANCH_ID, item.variant_id, item.qty]
      );

      insertedItems.push(item);
    }

    // 3. Insert payment
    const paymentMethod = data.payments[0]?.method || 'efectivo';
    const paymentAmount = data.payments[0]?.amount || total;

    await client.query(
      `INSERT INTO payments (sale_id, method, amount)
       VALUES ($1, $2, $3)`,
      [sale.id, paymentMethod, paymentAmount]
    );

    await client.query('COMMIT');

    console.log(`[Sales] Sale ${sale.id} created via WhatsApp: $${total.toFixed(2)}`);

    return {
      id: sale.id,
      total: parseFloat(sale.total),
      status: sale.status,
      items: insertedItems,
      created_at: sale.created_at,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[Sales] Transaction failed:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get sale by ID
 */
export async function getSaleById(saleId: string): Promise<SaleResult | null> {
  const result = await query<{
    id: string;
    total: string;
    status: string;
    created_at: string;
  }>(
    `SELECT id, total, status, created_at
     FROM sales
     WHERE tenant_id = $1 AND id = $2`,
    [TENANT_ID, saleId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const sale = result.rows[0];

  // Get items
  const itemsResult = await query<{
    variant_id: string;
    qty: string;
    price: string;
  }>(
    `SELECT variant_id, qty, price
     FROM sale_items
     WHERE sale_id = $1`,
    [saleId]
  );

  return {
    id: sale.id,
    total: parseFloat(sale.total),
    status: sale.status,
    items: itemsResult.rows.map(row => ({
      variant_id: row.variant_id,
      qty: parseFloat(row.qty),
      price: parseFloat(row.price),
    })),
    created_at: sale.created_at,
  };
}

export const salesService = {
  createSale,
  getSaleById,
};

export default salesService;

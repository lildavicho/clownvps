/**
 * Pending Sales Service
 * Creates pending sales via the API so WebSocket + push notifications are emitted centrally.
 */

import axios from 'axios';
import { pool } from '../config/database.js';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';
const BRANCH_ID = process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';

const API_BASE_URL = process.env.CLOWNVPS_API_URL || process.env.API_URL || 'http://localhost:3000';
const API_KEY = process.env.AUTHENTICATION_API_KEY || '';

export interface PendingSaleItem {
  variant_id: string;
  quantity: number;
  name: string;
  price: number;
}

export interface PendingSaleData {
  tenant_id: string;
  branch_id: string;
  items: PendingSaleItem[];
  customer_phone: string;
  customer_name?: string;
  payment_method: 'efectivo' | 'transferencia';
  shipping_address?: string;
  shipping_coords?: { lat: number; lon: number };
  shipping_cost?: number;
  total: number;
  notes?: string;
}

export interface PendingSaleResult {
  sale_id: string;
  order_number: string;
}

function generateOrderNumber(now: number = Date.now()): string {
  return `CLW${String(now).slice(-8)}`;
}

export async function createPendingSale(data: PendingSaleData): Promise<PendingSaleResult> {
  // Preferred: create via API (emits WebSocket + sends push via Firebase Admin)
  try {
    const response = await axios.post<PendingSaleResult>(
      `${API_BASE_URL}/api/pending-sales`,
      data,
      API_KEY ? { headers: { 'x-api-key': API_KEY } } : undefined
    );
    return response.data;
  } catch {
    // Fallback: direct DB insert (no real-time emission if API is down)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const subtotal = data.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const orderNumber = generateOrderNumber();

      const result = await client.query<{ id: string }>(
        `
          INSERT INTO pending_sales (
            tenant_id, branch_id, customer_phone, customer_name,
            items, subtotal, shipping_cost, shipping_address,
            shipping_coords, total, payment_method, status, order_number, notes
          ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9::jsonb, $10, $11, 'pending', $12, $13)
          RETURNING id
        `,
        [
          data.tenant_id || TENANT_ID,
          data.branch_id || BRANCH_ID,
          data.customer_phone,
          data.customer_name ?? null,
          JSON.stringify(data.items),
          subtotal,
          data.shipping_cost ?? 0,
          data.shipping_address ?? null,
          data.shipping_coords ? JSON.stringify(data.shipping_coords) : null,
          data.total,
          data.payment_method,
          orderNumber,
          data.notes ?? null,
        ]
      );

      await client.query('COMMIT');
      return { sale_id: result.rows[0].id, order_number: orderNumber };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export async function getPendingSales(): Promise<
  Array<{
    id: string;
    order_number: string;
    customer_phone: string;
    customer_name: string | null;
    items: PendingSaleItem[];
    subtotal: number;
    shipping_cost: number;
    shipping_address: string | null;
    total: number;
    payment_method: string;
    status: string;
    created_at: string;
  }>
> {
  const result = await pool.query(
    `
      SELECT *
      FROM pending_sales
      WHERE tenant_id = $1 AND status = 'pending'
      ORDER BY created_at DESC
    `,
    [TENANT_ID]
  );

  return result.rows.map((row) => ({
    ...row,
    items: typeof row.items === 'string' ? (JSON.parse(row.items) as PendingSaleItem[]) : (row.items as PendingSaleItem[]),
    subtotal: parseFloat(row.subtotal),
    shipping_cost: parseFloat(row.shipping_cost || '0'),
    total: parseFloat(row.total),
  }));
}

export const pendingSalesService = {
  createPendingSale,
  getPendingSales,
};

export default pendingSalesService;

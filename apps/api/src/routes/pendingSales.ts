/**
 * Pending Sales Routes
 * CRUD operations for pending sales with confirm/cancel workflow
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/database.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { notifyPendingSale, notifySaleCancelled, notifySaleConfirmed } from '../websockets/syncServer.js';
import { notifyNewPendingSaleForTenant } from '../services/notificationService.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';

const router: Router = Router();

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';
const BRANCH_ID = process.env.BRANCH_ID || '00000000-0000-0000-0000-000000000001';
const PENDING_SALES_API_KEY = process.env.PENDING_SALES_API_KEY || process.env.AUTHENTICATION_API_KEY || null;

const createPendingSaleSchema = z.object({
  tenant_id: z.string().optional(),
  branch_id: z.string().optional(),
  items: z
    .array(
      z.object({
        variant_id: z.string().min(1),
        quantity: z.number().positive(),
        name: z.string().min(1),
        price: z.number().nonnegative(),
      })
    )
    .min(1),
  customer_phone: z.string().min(1),
  customer_name: z.string().optional(),
  payment_method: z.enum(['efectivo', 'transferencia']),
  shipping_address: z.string().optional(),
  shipping_coords: z
    .object({
      lat: z.number(),
      lon: z.number(),
    })
    .optional(),
  shipping_cost: z.number().nonnegative().optional(),
  total: z.number().positive(),
  notes: z.string().optional(),
});

const confirmPendingSaleSchema = z.object({
  confirmed_by: z.string().optional(),
  notes: z.string().optional(),
});

const cancelPendingSaleSchema = z.object({
  reason: z.string().optional(),
});

function generateOrderNumber(now: number = Date.now()): string {
  return `CLW${String(now).slice(-8)}`;
}

/**
 * GET /api/pending-sales
 * Query params: status? (default: 'pending'), limit? (default: 50)
 */
router.get(
  '/',
  tenantAuth,
  authorize('view_sales', 'approve_pending_sales'),
  asyncHandler(async (req: Request, res: Response) => {
    const status = typeof req.query.status === 'string' && req.query.status.length > 0 ? req.query.status : 'pending';
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 50;

    const tenantId = req.tenant_id as string;

    const result = await pool.query(
      `
        SELECT *
        FROM pending_sales
        WHERE tenant_id = $1 AND status = $2
        ORDER BY created_at DESC
        LIMIT $3
      `,
      [tenantId, status, limit]
    );

    const sales = result.rows.map((row) => ({
      ...row,
      items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
      shipping_coords: typeof row.shipping_coords === 'string' ? JSON.parse(row.shipping_coords) : row.shipping_coords,
      subtotal: parseFloat(row.subtotal || '0'),
      shipping_cost: parseFloat(row.shipping_cost || '0'),
      total: parseFloat(row.total || '0'),
    }));

    res.json({
      success: true,
      data: sales,
      count: sales.length,
    });
  })
);

/**
 * POST /api/pending-sales
 * Create pending sale (bot creates, admins confirm)
 */
router.post(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    if (PENDING_SALES_API_KEY) {
      const provided = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : null;
      if (provided !== PENDING_SALES_API_KEY) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
    }

    const parsed = createPendingSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: parsed.error.flatten(),
      });
      return;
    }

    const orderNumber = generateOrderNumber();
    const { items, customer_phone, customer_name, payment_method, shipping_address, shipping_coords, shipping_cost, total, notes } =
      parsed.data;

    const tenantId = parsed.data.tenant_id || TENANT_ID;
    const branchId = parsed.data.branch_id || BRANCH_ID;

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shippingCost = shipping_cost ?? 0;

    const insert = await pool.query<{ id: string; created_at: string }>(
      `
        INSERT INTO pending_sales (
          tenant_id, branch_id, customer_phone, customer_name,
          items, subtotal, shipping_cost, shipping_address, shipping_coords,
          total, payment_method, status, order_number, notes
        ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9::jsonb, $10, $11, 'pending', $12, $13)
        RETURNING id, created_at
      `,
      [
        tenantId,
        branchId,
        customer_phone,
        customer_name ?? null,
        JSON.stringify(items),
        subtotal,
        shippingCost,
        shipping_address ?? null,
        shipping_coords ? JSON.stringify(shipping_coords) : null,
        total,
        payment_method,
        orderNumber,
        notes ?? null,
      ]
    );

    const pendingSaleId = insert.rows[0].id;
    const createdAt = insert.rows[0].created_at;

    notifyPendingSale({
      tenant_id: tenantId,
      branch_id: branchId,
      sale_id: pendingSaleId,
      order_number: orderNumber,
      customer_phone,
      customer_name,
      items: items.map((i) => ({ name: i.name, quantity: i.quantity, price: i.price })),
      total,
      payment_method,
      shipping_address,
      created_at: createdAt,
    });

    await notifyNewPendingSaleForTenant(tenantId, {
      sale_id: pendingSaleId,
      order_number: orderNumber,
      customer_phone,
      total,
      items: items.map((i) => ({ name: i.name, quantity: i.quantity })),
    });

    res.status(201).json({
      success: true,
      sale_id: pendingSaleId,
      order_number: orderNumber,
    });
  })
);

/**
 * POST /api/pending-sales/:id/confirm
 * Confirm and process pending sale into real sale
 */
router.post(
  '/:id/confirm',
  tenantAuth,
  authorize('approve_pending_sales'),
  asyncHandler(async (req: Request, res: Response) => {
    const client = await pool.connect();

    try {
      const parsed = confirmPendingSaleSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: parsed.error.flatten(),
        });
        return;
      }

      await client.query('BEGIN');

      const pendingResult = await client.query('SELECT * FROM pending_sales WHERE id = $1 AND tenant_id = $2 FOR UPDATE', [
        req.params.id,
        req.tenant_id,
      ]);

      if (pendingResult.rows.length === 0) {
        res.status(404).json({ success: false, error: 'Pending sale not found' });
        return;
      }

      const pending = pendingResult.rows[0];
      if (pending.status !== 'pending') {
        res.status(400).json({ success: false, error: `Pending sale is not pending (status=${pending.status})` });
        return;
      }

      const items = typeof pending.items === 'string' ? JSON.parse(pending.items) : pending.items;

      for (const item of items) {
        const stockResult = await client.query(
          'SELECT stock FROM inventory WHERE variant_id = $1 AND tenant_id = $2 AND branch_id = $3 FOR UPDATE',
          [item.variant_id, req.tenant_id, pending.branch_id]
        );

        const currentStock = stockResult.rows[0]?.stock || 0;
        if (currentStock < item.quantity) {
          await client.query('ROLLBACK');
          res.status(400).json({
            success: false,
            error: `Stock insuficiente para ${item.name}. Disponible: ${currentStock}, Solicitado: ${item.quantity}`,
          });
          return;
        }
      }

      const saleResult = await client.query<{ id: string }>(
        `
          INSERT INTO sales (
            tenant_id, branch_id, customer_phone,
            subtotal, discount, tax, shipping, total, status
          ) VALUES ($1, $2, $3, $4, 0, 0, $5, $6, 'paid')
          RETURNING id
        `,
        [req.tenant_id, pending.branch_id, pending.customer_phone, parseFloat(pending.subtotal || '0'), parseFloat(pending.shipping_cost || '0'), parseFloat(pending.total || '0')]
      );

      const saleId = saleResult.rows[0].id;

      for (const item of items) {
        const lineTotal = item.price * item.quantity;

        await client.query(
          `
            INSERT INTO sale_items (tenant_id, sale_id, variant_id, qty, price, line_total)
            VALUES ($1, $2, $3, $4, $5, $6)
          `,
          [req.tenant_id, saleId, item.variant_id, item.quantity, item.price, lineTotal]
        );

        await client.query(
          `
            UPDATE inventory
            SET stock = stock - $1, updated_at = NOW()
            WHERE variant_id = $2 AND tenant_id = $3 AND branch_id = $4
          `,
          [item.quantity, item.variant_id, req.tenant_id, pending.branch_id]
        );
      }

      await client.query(
        `
          INSERT INTO payments (tenant_id, sale_id, method, amount)
          VALUES ($1, $2, $3, $4)
        `,
        [req.tenant_id, saleId, pending.payment_method || 'efectivo', parseFloat(pending.total || '0')]
      );

      await client.query(
        `
          UPDATE pending_sales
          SET status = 'confirmed', confirmed_at = NOW(), confirmed_by = $2, notes = COALESCE($3, notes)
          WHERE id = $1
        `,
        [req.params.id, parsed.data.confirmed_by ?? null, parsed.data.notes ?? null]
      );

      await client.query('COMMIT');

      notifySaleConfirmed({
        tenant_id: req.tenant_id,
        branch_id: pending.branch_id,
        pending_sale_id: req.params.id,
        sale_id: saleId,
        order_number: pending.order_number || '',
        confirmed_by: parsed.data.confirmed_by,
      });

      res.json({
        success: true,
        sale_id: saleId,
        message: 'Venta confirmada y procesada correctamente',
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[PendingSales] Error confirming sale:', error);
      throw error;
    } finally {
      client.release();
    }
  })
);

/**
 * POST /api/pending-sales/:id/cancel
 * Cancel a pending sale
 */
router.post(
  '/:id/cancel',
  tenantAuth,
  authorize('cancel_sales'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = cancelPendingSaleSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: parsed.error.flatten(),
      });
      return;
    }

    const result = await pool.query<{ id: string; order_number: string; branch_id: string | null }>(
      `
        UPDATE pending_sales
        SET status = 'cancelled', notes = COALESCE($1, notes)
        WHERE id = $2 AND tenant_id = $3 AND status = 'pending'
        RETURNING id, order_number, branch_id
      `,
      [parsed.data.reason ?? null, req.params.id, req.tenant_id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Pending sale not found' });
      return;
    }

    notifySaleCancelled({
      tenant_id: req.tenant_id,
      branch_id: result.rows[0].branch_id ?? undefined,
      pending_sale_id: req.params.id,
      order_number: result.rows[0].order_number || '',
      reason: parsed.data.reason,
    });

    res.json({
      success: true,
      message: 'Venta pendiente cancelada',
    });
  })
);

export default router;

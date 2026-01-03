/**
 * Inventory Routes (multi-tenant + RBAC)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { notifyInventoryUpdate } from '../websockets/syncServer.js';
import { notifyInventoryLow } from '../services/notificationService.js';
import { logAudit } from '../utils/auditLogger.js';

const router: ExpressRouter = Router();

const listQuerySchema = z.object({
  branch_id: z.string().uuid().optional(),
  variant_id: z.string().uuid().optional(),
  low_stock: z.enum(['true', 'false']).optional(),
});

const updateStockSchema = z.object({
  quantity: z.number().nonnegative(),
  type: z.enum(['add', 'subtract', 'set']),
  reason: z.string().max(255).optional(),
});

type InventoryRow = {
  tenant_id: string;
  branch_id: string;
  variant_id: string;
  stock: string | number;
  updated_at: string;
  product_name: string;
  variant_sku: string | null;
  variant_attributes: unknown;
  price: string | number | null;
};

function toNumber(value: string | number | null): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function getBranchId(req: Request): string {
  const fromReq = req.branch_id;
  if (typeof fromReq === 'string' && fromReq.length > 0) return fromReq;
  const header = req.headers['x-branch-id'];
  if (typeof header === 'string' && header.length > 0) return header;
  const env = process.env.BRANCH_ID;
  if (env && env.length > 0) return env;
  return '00000000-0000-0000-0000-000000000001';
}

// GET /api/inventory
router.get(
  '/',
  tenantAuth,
  authorize('view_inventory'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const branchId = parsed.data.branch_id ?? getBranchId(req);
    const variantId = parsed.data.variant_id ?? null;
    const lowStock = parsed.data.low_stock === 'true';
    const client = req.db!;

    const params: unknown[] = [tenantId, branchId];
    let where = 'where i.tenant_id = $1 and i.branch_id = $2';
    let idx = 3;

    if (variantId) {
      where += ` and i.variant_id = $${idx}`;
      params.push(variantId);
      idx += 1;
    }
    if (lowStock) {
      where += ` and i.stock <= 10 and i.stock > 0`;
    }

    const result = await client.query<InventoryRow>(
      `
        select
          i.tenant_id,
          i.branch_id,
          i.variant_id,
          i.stock,
          i.updated_at,
          p.name as product_name,
          pv.sku as variant_sku,
          pv.attributes as variant_attributes,
          pv.price
        from public.inventory i
        join public.product_variants pv
          on pv.tenant_id = i.tenant_id and pv.id = i.variant_id
        join public.products p
          on p.tenant_id = i.tenant_id and p.id = pv.product_id
        ${where}
          and pv.active = true
          and p.active = true
        order by p.name asc, pv.sku asc
      `,
      params
    );

    const data = result.rows.map((row) => ({
      tenant_id: row.tenant_id,
      branch_id: row.branch_id,
      variant_id: row.variant_id,
      stock: toNumber(row.stock),
      updated_at: row.updated_at,
      product_name: row.product_name,
      variant_sku: row.variant_sku,
      variant_attributes: row.variant_attributes,
      price: row.price === null ? null : toNumber(row.price),
    }));

    res.json({ success: true, data, count: data.length });
  })
);

// GET /api/inventory/low-stock
router.get(
  '/low-stock',
  tenantAuth,
  authorize('view_inventory'),
  asyncHandler(async (req: Request, res: Response) => {
    const thresholdRaw = typeof req.query.threshold === 'string' ? Number(req.query.threshold) : 10;
    const threshold = Number.isFinite(thresholdRaw) ? Math.max(1, Math.min(1000, thresholdRaw)) : 10;

    const tenantId = req.tenant_id as string;
    const branchId = getBranchId(req);
    const client = req.db!;

    const result = await client.query<InventoryRow>(
      `
        select
          i.tenant_id,
          i.branch_id,
          i.variant_id,
          i.stock,
          i.updated_at,
          p.name as product_name,
          pv.sku as variant_sku,
          pv.attributes as variant_attributes,
          pv.price
        from public.inventory i
        join public.product_variants pv
          on pv.tenant_id = i.tenant_id and pv.id = i.variant_id
        join public.products p
          on p.tenant_id = i.tenant_id and p.id = pv.product_id
        where i.tenant_id = $1
          and i.branch_id = $2
          and i.stock < $3
          and pv.active = true
          and p.active = true
        order by i.stock asc
      `,
      [tenantId, branchId, threshold]
    );

    const data = result.rows.map((row) => ({
      tenant_id: row.tenant_id,
      branch_id: row.branch_id,
      variant_id: row.variant_id,
      stock: toNumber(row.stock),
      updated_at: row.updated_at,
      product_name: row.product_name,
      variant_sku: row.variant_sku,
      variant_attributes: row.variant_attributes,
      price: row.price === null ? null : toNumber(row.price),
    }));

    res.json({ success: true, data, count: data.length });
  })
);

// PUT /api/inventory/:variantId
router.put(
  '/:variantId',
  tenantAuth,
  authorize('adjust_inventory'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateStockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const branchId = getBranchId(req);
    const variantId = req.params.variantId;
    const { quantity, type, reason } = parsed.data;

    const client = req.db!;

    await client.query('begin');
    try {
      const stockRow = await client.query<{ stock: string | number }>(
        `
          select stock
          from public.inventory
          where tenant_id = $1 and branch_id = $2 and variant_id = $3
          for update
        `,
        [tenantId, branchId, variantId]
      );

      const currentStock = stockRow.rows.length > 0 ? toNumber(stockRow.rows[0].stock) : 0;
      let newStock = currentStock;

      if (type === 'set') {
        newStock = quantity;
      } else if (type === 'add') {
        newStock = currentStock + quantity;
      } else {
        // subtract
        if (quantity > currentStock) {
          res.status(400).json({ success: false, error: `Stock insuficiente. Disponible: ${currentStock}` });
          await client.query('rollback');
          return;
        }
        newStock = currentStock - quantity;
      }

      await client.query(
        `
          insert into public.inventory (tenant_id, branch_id, variant_id, stock, updated_at)
          values ($1, $2, $3, $4, now())
          on conflict (tenant_id, branch_id, variant_id)
          do update set stock = $4, updated_at = now()
        `,
        [tenantId, branchId, variantId, newStock]
      );

      const delta = newStock - currentStock;
      let movementType: string | null = null;
      let movementQty = 0;

      if (type === 'add') {
        movementType = 'add';
        movementQty = quantity;
      } else if (type === 'subtract') {
        movementType = 'subtract';
        movementQty = quantity;
      } else if (delta > 0) {
        movementType = 'set_add';
        movementQty = delta;
      } else if (delta < 0) {
        movementType = 'set_subtract';
        movementQty = Math.abs(delta);
      }

      if (movementType && movementQty > 0) {
        await client.query(
          `
            insert into public.inventory_movements (tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id)
            values ($1, $2, $3, $4, $5, $6, $7)
          `,
          [tenantId, branchId, variantId, movementType, movementQty, reason?.trim() || 'manual', null]
        );
      }

      const product = await client.query<{ product_name: string }>(
        `
          select p.name as product_name
          from public.product_variants pv
          join public.products p on p.tenant_id = pv.tenant_id and p.id = pv.product_id
          where pv.tenant_id = $1 and pv.id = $2
          limit 1
        `,
        [tenantId, variantId]
      );
      const productName = product.rows[0]?.product_name ?? 'Producto';

      await client.query('commit');

      notifyInventoryUpdate({
        tenant_id: tenantId,
        branch_id: branchId,
        variant_id: variantId,
        product_name: productName,
        old_stock: currentStock,
        new_stock: newStock,
      });

      if (newStock < 10) {
        await notifyInventoryLow(variantId, productName, newStock);
      }

      await logAudit({
        client: req.db!,
        tenant_id: tenantId,
        user_id: req.user_id ?? null,
        action: 'UPDATE',
        entity: 'inventory',
        entity_id: variantId,
        old_values: { stock: currentStock },
        new_values: { stock: newStock, type, quantity, reason: reason ?? null },
        ip_address: req.ip,
        user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
      });

      res.json({
        success: true,
        data: {
          tenant_id: tenantId,
          branch_id: branchId,
          variant_id: variantId,
          stock: newStock,
        },
      });
    } catch (error: unknown) {
      await client.query('rollback');
      throw error;
    }
  })
);

export default router;

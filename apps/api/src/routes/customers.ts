/**
 * Customers Routes (multi-tenant)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';
import { logAudit } from '../utils/auditLogger.js';

const router: ExpressRouter = Router();

const listQuerySchema = z.object({
  search: z.string().min(1).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).optional(),
});

const createCustomerSchema = z.object({
  name: z.string().min(1).max(255),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().max(500).optional(),
});

const updateCustomerSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().max(500).optional(),
});

type CustomerRow = {
  id: string;
  tenant_id: string;
  name: string;
  phone: string | null;
  address_jsonb: unknown;
};

function normalizeAddress(address: unknown): Record<string, unknown> {
  if (address && typeof address === 'object') return address as Record<string, unknown>;
  return {};
}

function readStringField(obj: Record<string, unknown>, key: string): string | null {
  const v = obj[key];
  return typeof v === 'string' ? v : null;
}

// GET /api/customers
router.get(
  '/',
  tenantAuth,
  authorize('view_customers'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const limit = Math.max(1, Math.min(200, parsed.data.limit ?? 50));
    const offset = Math.max(0, parsed.data.offset ?? 0);
    const search = parsed.data.search?.trim();

    const client = req.db!;

    const params: unknown[] = [tenantId];
    let where = 'where tenant_id = $1';
    if (search) {
      params.push(`%${search}%`);
      where += ` and (name ilike $2 or phone ilike $2 or address_jsonb->>'email' ilike $2)`;
    }

    params.push(limit, offset);
    const limitParam = params.length - 1;
    const offsetParam = params.length;

    const result = await client.query<CustomerRow>(
      `
        select id, tenant_id, name, phone, address_jsonb
        from public.customers
        ${where}
        order by name asc
        limit $${limitParam} offset $${offsetParam}
      `,
      params
    );

    const customers = result.rows.map((row) => {
      const address = normalizeAddress(row.address_jsonb);
      return {
        id: row.id,
        tenant_id: row.tenant_id,
        name: row.name,
        phone: row.phone,
        email: readStringField(address, 'email'),
        address: readStringField(address, 'address'),
      };
    });

    res.json({ success: true, data: customers, count: customers.length });
  })
);

// POST /api/customers
router.post(
  '/',
  tenantAuth,
  authorize('create_customers'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = createCustomerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const client = req.db!;

    const addressJson: Record<string, unknown> = {};
    if (parsed.data.email) addressJson.email = parsed.data.email;
    if (parsed.data.address) addressJson.address = parsed.data.address;

    const insert = await client.query<CustomerRow>(
      `
        insert into public.customers (tenant_id, name, phone, address_jsonb)
        values ($1, $2, $3, $4::jsonb)
        returning id, tenant_id, name, phone, address_jsonb
      `,
      [tenantId, parsed.data.name, parsed.data.phone ?? null, JSON.stringify(addressJson)]
    );

    const created = insert.rows[0];

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'CREATE',
      entity: 'customer',
      entity_id: created.id,
      new_values: {
        name: created.name,
        phone: created.phone,
        address: created.address_jsonb,
      },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.status(201).json({
      success: true,
      data: {
        id: created.id,
        tenant_id: created.tenant_id,
        name: created.name,
        phone: created.phone,
        email: parsed.data.email ?? null,
        address: parsed.data.address ?? null,
      },
    });
  })
);

// PUT /api/customers/:id
router.put(
  '/:id',
  tenantAuth,
  authorize('edit_customers'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateCustomerSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const customerId = req.params.id;
    const client = req.db!;

    const existing = await client.query<CustomerRow>(
      'select id, tenant_id, name, phone, address_jsonb from public.customers where tenant_id = $1 and id = $2 limit 1',
      [tenantId, customerId]
    );
    if (existing.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Customer not found' });
      return;
    }

    const oldRow = existing.rows[0];
    const oldAddress = normalizeAddress(oldRow.address_jsonb);

    const patch: Record<string, unknown> = {};
    if (parsed.data.email !== undefined) patch.email = parsed.data.email;
    if (parsed.data.address !== undefined) patch.address = parsed.data.address;

    const update = await client.query<CustomerRow>(
      `
        update public.customers
        set
          name = coalesce($3, name),
          phone = coalesce($4, phone),
          address_jsonb = address_jsonb || $5::jsonb
        where tenant_id = $1 and id = $2
        returning id, tenant_id, name, phone, address_jsonb
      `,
      [tenantId, customerId, parsed.data.name ?? null, parsed.data.phone ?? null, JSON.stringify(patch)]
    );

    const updated = update.rows[0];
    const updatedAddress = normalizeAddress(updated.address_jsonb);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'UPDATE',
      entity: 'customer',
      entity_id: updated.id,
      old_values: { name: oldRow.name, phone: oldRow.phone, address: oldAddress },
      new_values: { name: updated.name, phone: updated.phone, address: updatedAddress },
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        tenant_id: updated.tenant_id,
        name: updated.name,
        phone: updated.phone,
        email: readStringField(updatedAddress, 'email'),
        address: readStringField(updatedAddress, 'address'),
      },
    });
  })
);

// DELETE /api/customers/:id
router.delete(
  '/:id',
  tenantAuth,
  authorize('delete_customers'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const customerId = req.params.id;
    const client = req.db!;

    const existing = await client.query<CustomerRow>(
      'select id, tenant_id, name, phone, address_jsonb from public.customers where tenant_id = $1 and id = $2 limit 1',
      [tenantId, customerId]
    );
    if (existing.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Customer not found' });
      return;
    }

    await client.query('delete from public.customers where tenant_id = $1 and id = $2', [tenantId, customerId]);

    await logAudit({
      client: req.db!,
      tenant_id: tenantId,
      user_id: req.user_id ?? null,
      action: 'DELETE',
      entity: 'customer',
      entity_id: customerId,
      old_values: existing.rows[0],
      ip_address: req.ip,
      user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    });

    res.json({ success: true });
  })
);

export default router;

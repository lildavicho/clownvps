/**
 * Categories Routes (multi-tenant)
 */

import { Router, type Request, type Response, type Router as ExpressRouter } from 'express';
import { z } from 'zod';

import { asyncHandler } from '../middleware/errorHandler.js';
import { tenantAuth } from '../middleware/tenantAuth.js';
import { authorize } from '../middleware/authorize.js';

const router: ExpressRouter = Router();

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  color_index: z.number().int().min(0).max(50).optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  color_index: z.number().int().min(0).max(50).optional(),
});

type CategoryRow = {
  id: string;
  tenant_id: string;
  name: string;
  description: string | null;
  color_index: number;
  created_at: string;
  updated_at: string;
  product_count: string | number;
};

function toNumber(value: string | number | null): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

// GET /api/categories
router.get(
  '/',
  tenantAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const client = req.db!;

    const result = await client.query<CategoryRow>(
      `
        select
          c.id,
          c.tenant_id,
          c.name,
          c.description,
          c.color_index,
          c.created_at,
          c.updated_at,
          coalesce(count(p.id), 0) as product_count
        from public.categories c
        left join public.products p
          on p.tenant_id = c.tenant_id
          and p.category_id = c.id
          and p.active = true
        where c.tenant_id = $1
        group by c.id, c.tenant_id, c.name, c.description, c.color_index, c.created_at, c.updated_at
        order by c.created_at desc
      `,
      [tenantId]
    );

    const data = result.rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenant_id,
      name: row.name,
      description: row.description,
      color_index: row.color_index,
      created_at: row.created_at,
      updated_at: row.updated_at,
      product_count: toNumber(row.product_count),
    }));

    res.json({ success: true, data, count: data.length });
  })
);

// POST /api/categories
router.post(
  '/',
  tenantAuth,
  authorize('create_products'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const client = req.db!;

    try {
      const result = await client.query<CategoryRow>(
        `
          insert into public.categories (tenant_id, name, description, color_index)
          values ($1, $2, $3, $4)
          returning id, tenant_id, name, description, color_index, created_at, updated_at, 0::int as product_count
        `,
        [tenantId, parsed.data.name, parsed.data.description ?? null, parsed.data.color_index ?? 0]
      );

      const row = result.rows[0]!;
      res.status(201).json({
        success: true,
        data: {
          id: row.id,
          tenant_id: row.tenant_id,
          name: row.name,
          description: row.description,
          color_index: row.color_index,
          created_at: row.created_at,
          updated_at: row.updated_at,
          product_count: 0,
        },
      });
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error) {
        const code = (error as { code?: unknown }).code;
        if (code === '23505') {
          res.status(409).json({ success: false, error: 'Category already exists' });
          return;
        }
      }
      throw error;
    }
  })
);

// PUT /api/categories/:id
router.put(
  '/:id',
  tenantAuth,
  authorize('create_products'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const tenantId = req.tenant_id as string;
    const id = req.params.id;
    const client = req.db!;

    const name = parsed.data.name ?? null;
    const description = parsed.data.description ?? null;
    const colorIndex = typeof parsed.data.color_index === 'number' ? parsed.data.color_index : null;

    try {
      const result = await client.query<CategoryRow>(
        `
          update public.categories
          set
            name = coalesce($3, name),
            description = coalesce($4, description),
            color_index = coalesce($5, color_index),
            updated_at = now()
          where tenant_id = $1 and id = $2
          returning id, tenant_id, name, description, color_index, created_at, updated_at, 0::int as product_count
        `,
        [tenantId, id, name, description, colorIndex]
      );

      if (result.rows.length === 0) {
        res.status(404).json({ success: false, error: 'Category not found' });
        return;
      }

      const row = result.rows[0]!;
      res.json({
        success: true,
        data: {
          id: row.id,
          tenant_id: row.tenant_id,
          name: row.name,
          description: row.description,
          color_index: row.color_index,
          created_at: row.created_at,
          updated_at: row.updated_at,
          product_count: 0,
        },
      });
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error) {
        const code = (error as { code?: unknown }).code;
        if (code === '23505') {
          res.status(409).json({ success: false, error: 'Category already exists' });
          return;
        }
      }
      throw error;
    }
  })
);

// DELETE /api/categories/:id
router.delete(
  '/:id',
  tenantAuth,
  authorize('create_products'),
  asyncHandler(async (req: Request, res: Response) => {
    const tenantId = req.tenant_id as string;
    const id = req.params.id;
    const client = req.db!;

    const result = await client.query<{ id: string }>(
      `
        delete from public.categories
        where tenant_id = $1 and id = $2
        returning id
      `,
      [tenantId, id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: 'Category not found' });
      return;
    }

    res.json({ success: true });
  })
);

export default router;

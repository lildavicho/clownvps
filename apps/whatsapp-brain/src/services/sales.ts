import { z } from "zod";
import { pool } from "../db.js";
import { config } from "../config.js";

export type SaleItem = {
  variant_id: string;
  qty: number;
};

export type SaleData = {
  items: SaleItem[];
  customer_phone: string;
  payment_method: "Efectivo" | "Transferencia";
  shipping_coords: { lat: number; lon: number };
};

export type SaleResult = {
  sale_id: string;
  total: number;
  status: "success";
};

const round2 = (value: number) => Math.round(value * 100) / 100;

const toNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new Error("Invalid numeric value from DB");
};

const saleSchema = z.object({
  items: z
    .array(
      z.object({
        variant_id: z.string().min(1),
        qty: z.number().int().positive(),
      })
    )
    .min(1),
  customer_phone: z.string().min(6),
  payment_method: z.enum(["Efectivo", "Transferencia"]),
  shipping_coords: z.object({ lat: z.number().finite(), lon: z.number().finite() }),
});

export const createSale = async (data: SaleData): Promise<SaleResult> => {
  const branchId = config.defaultBranchId;
  if (!branchId) {
    throw new Error("DEFAULT_BRANCH_ID is required to create a sale");
  }

  const parsed = saleSchema.parse(data);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const branchRow = await client.query<{ tenant_id: string }>(
      `SELECT tenant_id::text AS tenant_id FROM branches WHERE id::text = $1::text LIMIT 1`,
      [branchId]
    );
    const tenantId = branchRow.rows[0]?.tenant_id;
    if (!tenantId) {
      throw new Error("DEFAULT_BRANCH_ID inválido (no existe en branches)");
    }

    const customerPhone = parsed.customer_phone.replace(/[^\d]/g, "");
    if (!customerPhone) throw new Error("customer_phone inválido");

    const customerExisting = await client.query<{ id: string }>(
      `SELECT id::text AS id FROM customers WHERE tenant_id::text = $1::text AND phone = $2 LIMIT 1`,
      [tenantId, customerPhone]
    );

    let customerId = customerExisting.rows[0]?.id ?? null;
    if (!customerId) {
      const inserted = await client.query<{ id: string }>(
        `
        INSERT INTO customers (tenant_id, name, phone)
        VALUES ($1::uuid, $2, $3)
        RETURNING id::text AS id
        `,
        [tenantId, `Cliente WhatsApp ${customerPhone}`, customerPhone]
      );
      customerId = inserted.rows[0]?.id ?? null;
    }

    if (!customerId) throw new Error("No se pudo crear/leer customer");

    const items = parsed.items.map((i) => ({ variant_id: i.variant_id, qty: Math.trunc(i.qty) }));

    const pricedItems: Array<{ variant_id: string; qty: number; unit_price: number; line_total: number }> = [];

    for (const item of items) {
      const variantRow = await client.query<{ price: string | number }>(
        `SELECT price FROM product_variants WHERE tenant_id::text = $1::text AND id::text = $2::text LIMIT 1`,
        [tenantId, item.variant_id]
      );
      const priceRaw = variantRow.rows[0]?.price;
      if (priceRaw === undefined) throw new Error(`Producto no encontrado: ${item.variant_id}`);
      const unit_price = toNumber(priceRaw);

      const invRow = await client.query<{ quantity: string | number }>(
        `
        SELECT quantity
        FROM inventory
        WHERE tenant_id::text = $1::text
          AND branch_id::text = $2::text
          AND product_variant_id::text = $3::text
        FOR UPDATE
        `,
        [tenantId, branchId, item.variant_id]
      );
      const qtyAvailable = toNumber(invRow.rows[0]?.quantity ?? 0);
      if (qtyAvailable < item.qty) {
        throw new Error(`Stock insuficiente para ${item.variant_id}`);
      }

      const line_total = round2(unit_price * item.qty);
      pricedItems.push({ variant_id: item.variant_id, qty: item.qty, unit_price, line_total });
    }

    const total = round2(pricedItems.reduce((sum, item) => sum + item.line_total, 0));

    const saleInsert = await client.query<{ id: string }>(
      `
      INSERT INTO sales (
        tenant_id,
        branch_id,
        customer_id,
        status,
        total_amount,
        tax_amount,
        discount_amount,
        paid_amount
      )
      VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 0, 0, $5)
      RETURNING id::text AS id
      `,
      [tenantId, branchId, customerId, "paid", total]
    );

    const sale_id = saleInsert.rows[0]?.id;
    if (!sale_id) throw new Error("No se pudo crear sale");

    for (const item of pricedItems) {
      await client.query(
        `
        INSERT INTO sale_items (
          tenant_id,
          sale_id,
          product_variant_id,
          quantity,
          unit_price,
          discount_amount,
          total_amount
        )
        VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 0, $6)
        `,
        [tenantId, sale_id, item.variant_id, item.qty, item.unit_price, item.line_total]
      );

      const updated = await client.query(
        `
        UPDATE inventory
        SET quantity = quantity - $4
        WHERE tenant_id::text = $1::text
          AND branch_id::text = $2::text
          AND product_variant_id::text = $3::text
          AND quantity >= $4
        `,
        [tenantId, branchId, item.variant_id, item.qty]
      );
      if (updated.rowCount !== 1) {
        throw new Error(`No se pudo actualizar inventory para ${item.variant_id}`);
      }
    }

    const reference = `coords:${round2(parsed.shipping_coords.lat)},${round2(parsed.shipping_coords.lon)}`;
    await client.query(
      `
      INSERT INTO payments (tenant_id, sale_id, method, amount, status, reference)
      VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
      `,
      [tenantId, sale_id, parsed.payment_method, total, "captured", reference]
    );

    await client.query("COMMIT");

    return { sale_id, total, status: "success" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};


import { getDb } from "@/db/db";

const nowIso = () => new Date().toISOString();
const createId = () => crypto.randomUUID();

export type ProductInput = {
  id?: string;
  tenantId?: string;
  name: string;
  description?: string | null;
  active?: boolean;
};

export type VariantInput = {
  id?: string;
  tenantId?: string;
  productId: string;
  sku?: string | null;
  attributes?: Record<string, unknown>;
  price: number;
  cost?: number;
  active?: boolean;
};

export type BarcodeInput = {
  id?: string;
  tenantId?: string;
  variantId: string;
  code: string;
  active?: boolean;
};

export const productsRepo = {
  upsertProduct: async (input: ProductInput) => {
    const db = await getDb();
    const id = input.id ?? createId();
    db.run(
      `insert into products (id, tenant_id, name, description, active, created_at)
       values (?, ?, ?, ?, ?, ?)
       on conflict(id) do update set
         name = excluded.name,
         description = excluded.description,
         active = excluded.active`,
      [
        id,
        input.tenantId ?? null,
        input.name,
        input.description ?? null,
        input.active === false ? 0 : 1,
        nowIso(),
      ]
    );
    return id;
  },

  upsertVariant: async (input: VariantInput) => {
    const db = await getDb();
    const id = input.id ?? createId();
    db.run(
      `insert into product_variants (id, tenant_id, product_id, sku, attributes_json, price, cost, active, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict(id) do update set
         sku = excluded.sku,
         attributes_json = excluded.attributes_json,
         price = excluded.price,
         cost = excluded.cost,
         active = excluded.active`,
      [
        id,
        input.tenantId ?? null,
        input.productId,
        input.sku ?? null,
        JSON.stringify(input.attributes ?? {}),
        input.price,
        input.cost ?? 0,
        input.active === false ? 0 : 1,
        nowIso(),
      ]
    );
    return id;
  },

  upsertBarcode: async (input: BarcodeInput) => {
    const db = await getDb();
    const id = input.id ?? createId();
    db.run(
      `insert into barcodes (id, tenant_id, variant_id, code, active)
       values (?, ?, ?, ?, ?)
       on conflict(id) do update set
         code = excluded.code,
         active = excluded.active`,
      [id, input.tenantId ?? null, input.variantId, input.code, input.active === false ? 0 : 1]
    );
    return id;
  },

  listProducts: async (tenantId?: string) => {
    const db = await getDb();
    const rows = tenantId
      ? db.all("select * from products where tenant_id = ? order by created_at desc", [tenantId])
      : db.all("select * from products order by created_at desc");
    return rows;
  },
};

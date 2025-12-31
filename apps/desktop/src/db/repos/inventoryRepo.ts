import { getDb } from "@/db/db";

const nowIso = () => new Date().toISOString();
const createId = () => crypto.randomUUID();

export const inventoryRepo = {
  setStock: async (params: {
    tenantId?: string;
    branchId: string;
    variantId: string;
    stock: number;
  }) => {
    const db = await getDb();
    const id = createId();
    db.run(
      `insert into inventory (id, tenant_id, branch_id, variant_id, stock, updated_at)
       values (?, ?, ?, ?, ?, ?)
       on conflict(tenant_id, branch_id, variant_id) do update set
         stock = excluded.stock,
         updated_at = excluded.updated_at`,
      [id, params.tenantId ?? null, params.branchId, params.variantId, params.stock, nowIso()]
    );
  },

  recordMovement: async (params: {
    tenantId?: string;
    branchId: string;
    variantId: string;
    type: string;
    qty: number;
    refType?: string | null;
    refId?: string | null;
  }) => {
    const db = await getDb();
    const id = createId();
    db.run(
      `insert into inventory_movements
        (id, tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.tenantId ?? null,
        params.branchId,
        params.variantId,
        params.type,
        params.qty,
        params.refType ?? null,
        params.refId ?? null,
        nowIso(),
      ]
    );
    return id;
  },
};

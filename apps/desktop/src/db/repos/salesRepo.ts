import { getDb } from "@/db/db";

const nowIso = () => new Date().toISOString();
const createId = () => crypto.randomUUID();

export type SaleItemInput = {
  id?: string;
  variantId: string;
  qty: number;
  price: number;
  lineTotal: number;
};

export type PaymentInput = {
  id?: string;
  method: string;
  amount: number;
  reference?: string | null;
};

export const salesRepo = {
  createSale: async (params: {
    tenantId?: string;
    branchId: string;
    customerId?: string | null;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    status: string;
    items: SaleItemInput[];
    payments: PaymentInput[];
  }) => {
    const db = await getDb();
    const saleId = createId();
    const createdAt = nowIso();
    const outboxId = createId();
    const normalizedItems = params.items.map((item) => ({
      id: item.id ?? createId(),
      variantId: item.variantId,
      qty: item.qty,
      price: item.price,
      lineTotal: item.lineTotal ?? item.qty * item.price,
    }));
    const normalizedPayments = params.payments.map((payment) => ({
      id: payment.id ?? createId(),
      method: payment.method,
      amount: payment.amount,
      reference: payment.reference ?? null,
    }));
    const movementItems = normalizedItems.map((item) => ({
      id: createId(),
      branchId: params.branchId,
      variantId: item.variantId,
      qty: -Math.abs(item.qty),
      refType: "sale",
      refId: saleId,
    }));

    db.transaction(() => {
      db.run(
        `insert into sales
          (id, tenant_id, branch_id, customer_id, subtotal, discount, tax, total, status, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          saleId,
          params.tenantId ?? null,
          params.branchId,
          params.customerId ?? null,
          params.subtotal,
          params.discount,
          params.tax,
          params.total,
          params.status,
          createdAt,
        ]
      );

      normalizedItems.forEach((item, index) => {
        db.run(
          `insert into sale_items
            (id, tenant_id, sale_id, variant_id, qty, price, line_total)
           values (?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            params.tenantId ?? null,
            saleId,
            item.variantId,
            item.qty,
            item.price,
            item.lineTotal,
          ]
        );

        const movementId = movementItems[index]?.id ?? createId();
        db.run(
          `insert into inventory_movements
            (id, tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id, created_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            movementId,
            params.tenantId ?? null,
            params.branchId,
            item.variantId,
            "sale",
            -Math.abs(item.qty),
            "sale",
            saleId,
            createdAt,
          ]
        );

        db.run(
          `insert into inventory (id, tenant_id, branch_id, variant_id, stock, updated_at)
           values (?, ?, ?, ?, max(?, 0), ?)
           on conflict(tenant_id, branch_id, variant_id) do update set
             stock = max(inventory.stock + excluded.stock, 0),
             updated_at = excluded.updated_at`,
          [
            createId(),
            params.tenantId ?? null,
            params.branchId,
            item.variantId,
            -Math.abs(item.qty),
            createdAt,
          ]
        );
      });

      normalizedPayments.forEach((payment) => {
        db.run(
          `insert into payments
            (id, tenant_id, sale_id, method, amount, reference, created_at)
           values (?, ?, ?, ?, ?, ?, ?)`,
          [
            payment.id,
            params.tenantId ?? null,
            saleId,
            payment.method,
            payment.amount,
            payment.reference,
            createdAt,
          ]
        );
      });

      const payload = {
        sale: {
          id: saleId,
          branch_id: params.branchId,
          customer_id: params.customerId ?? null,
          subtotal: params.subtotal,
          discount: params.discount,
          tax: params.tax,
          total: params.total,
          status: params.status,
          created_at: createdAt,
        },
        items: normalizedItems.map((item) => ({
          id: item.id,
          variant_id: item.variantId,
          qty: item.qty,
          price: item.price,
          line_total: item.lineTotal,
        })),
        payments: normalizedPayments.map((payment) => ({
          id: payment.id,
          method: payment.method,
          amount: payment.amount,
          reference: payment.reference,
          created_at: createdAt,
        })),
        movements: movementItems.map((movement) => ({
          id: movement.id,
          branch_id: movement.branchId,
          variant_id: movement.variantId,
          type: "sale",
          qty: movement.qty,
          ref_type: movement.refType,
          ref_id: movement.refId,
          created_at: createdAt,
        })),
      };

      db.run(
        `insert into outbox (id, type, payload_json, created_at, retries)
         values (?, ?, ?, ?, 0)`,
        [outboxId, "sale_created", JSON.stringify(payload), createdAt]
      );
    });

    await db.saveNow();
    return saleId;
  },
};

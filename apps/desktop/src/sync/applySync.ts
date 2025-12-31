import { getDb } from "@/db";
import type { SyncPullResponse } from "./types";

const nowIso = () => new Date().toISOString();

export const applySyncData = async (data: SyncPullResponse["data"]) => {
  const db = await getDb();
  const hasInventorySnapshot = data.inventory.length > 0;
  db.transaction(() => {
    data.sales.forEach((sale) => {
      db.run(
        `insert into sales
          (id, tenant_id, branch_id, customer_id, subtotal, discount, tax, total, status, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict(id) do update set
           subtotal = excluded.subtotal,
           discount = excluded.discount,
           tax = excluded.tax,
           total = excluded.total,
           status = excluded.status`,
        [
          sale.id as string,
          sale.tenant_id as string,
          sale.branch_id as string,
          (sale.customer_id as string | null) ?? null,
          Number(sale.subtotal ?? 0),
          Number(sale.discount ?? 0),
          Number(sale.tax ?? 0),
          Number(sale.total ?? 0),
          (sale.status as string) ?? "paid",
          (sale.created_at as string) ?? nowIso(),
        ]
      );
    });

    data.sale_items.forEach((item) => {
      db.run(
        `insert into sale_items
          (id, tenant_id, sale_id, variant_id, qty, price, line_total)
         values (?, ?, ?, ?, ?, ?, ?)
         on conflict(id) do update set
           qty = excluded.qty,
           price = excluded.price,
           line_total = excluded.line_total`,
        [
          item.id as string,
          item.tenant_id as string,
          item.sale_id as string,
          item.variant_id as string,
          Number(item.qty ?? 0),
          Number(item.price ?? 0),
          Number(item.line_total ?? 0),
        ]
      );
    });

    data.payments.forEach((payment) => {
      db.run(
        `insert into payments
          (id, tenant_id, sale_id, method, amount, reference, created_at)
         values (?, ?, ?, ?, ?, ?, ?)
         on conflict(id) do update set
           method = excluded.method,
           amount = excluded.amount,
           reference = excluded.reference`,
        [
          payment.id as string,
          payment.tenant_id as string,
          payment.sale_id as string,
          payment.method as string,
          Number(payment.amount ?? 0),
          (payment.reference as string | null) ?? null,
          (payment.created_at as string) ?? nowIso(),
        ]
      );
    });

    data.inventory_movements.forEach((movement) => {
      db.run(
        `insert into inventory_movements
          (id, tenant_id, branch_id, variant_id, type, qty, ref_type, ref_id, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict(id) do nothing`,
        [
          movement.id as string,
          movement.tenant_id as string,
          movement.branch_id as string,
          movement.variant_id as string,
          movement.type as string,
          Number(movement.qty ?? 0),
          (movement.ref_type as string | null) ?? null,
          (movement.ref_id as string | null) ?? null,
          (movement.created_at as string) ?? nowIso(),
        ]
      );

      const changeRow = db.get("select changes() as changes");
      const inserted = Number(changeRow?.changes ?? 0) > 0;
      if (!hasInventorySnapshot && inserted) {
        db.run(
          `insert into inventory
            (id, tenant_id, branch_id, variant_id, stock, updated_at)
           values (?, ?, ?, ?, max(?, 0), ?)
           on conflict(tenant_id, branch_id, variant_id) do update set
             stock = max(inventory.stock + excluded.stock, 0),
             updated_at = excluded.updated_at`,
          [
            crypto.randomUUID(),
            movement.tenant_id as string,
            movement.branch_id as string,
            movement.variant_id as string,
            Number(movement.qty ?? 0),
            nowIso(),
          ]
        );
      }
    });

    data.inventory.forEach((row) => {
      db.run(
        `insert into inventory
          (id, tenant_id, branch_id, variant_id, stock, updated_at)
         values (?, ?, ?, ?, max(?, 0), ?)
         on conflict(tenant_id, branch_id, variant_id) do update set
           stock = max(excluded.stock, 0),
           updated_at = excluded.updated_at`,
        [
          crypto.randomUUID(),
          row.tenant_id as string,
          row.branch_id as string,
          row.variant_id as string,
          Number(row.stock ?? 0),
          (row.updated_at as string) ?? nowIso(),
        ]
      );
    });
  });

  await db.saveNow();
};

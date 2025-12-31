import { z } from "zod";
import { query } from "../db.js";
import { config } from "../config.js";

export type ProductSearchResult = {
  id: string;
  name: string;
  brand: string | null;
  flavor: string | null;
  price: number;
  stock: number;
};

const toNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new Error("Invalid numeric value from DB");
};

const querySchema = z.string().min(1);

export const searchProducts = async (queryText: string): Promise<ProductSearchResult[]> => {
  const branchId = config.defaultBranchId;
  if (!branchId) {
    throw new Error("DEFAULT_BRANCH_ID is required to search inventory");
  }

  const parsedQuery = querySchema.safeParse(queryText.trim());
  if (!parsedQuery.success) return [];

  const pattern = `%${parsedQuery.data}%`;

  const rows = await query<{
    id: string;
    name: string;
    brand: string | null;
    flavor: string | null;
    price: string | number;
    stock: string | number;
  }>(
    `
    SELECT
      pv.id::text AS id,
      p.name AS name,
      NULLIF(pv.attributes->>'brand', '') AS brand,
      NULLIF(pv.attributes->>'flavor', '') AS flavor,
      pv.price AS price,
      i.quantity AS stock
    FROM inventory i
    INNER JOIN product_variants pv ON pv.id = i.product_variant_id
    INNER JOIN products p ON p.id = pv.product_id
    WHERE i.branch_id::text = $2::text
      AND i.quantity > 0
      AND p.status = 'active'
      AND pv.active = TRUE
      AND (
        p.name ILIKE $1
        OR COALESCE(pv.attributes->>'flavor', '') ILIKE $1
        OR COALESCE(pv.attributes->>'brand', '') ILIKE $1
      )
    ORDER BY i.quantity DESC, p.name ASC
    LIMIT 5
    `,
    [pattern, branchId]
  );

  return rows.rows.map((row) => ({
    id: row.id,
    name: row.name,
    brand: row.brand,
    flavor: row.flavor,
    price: toNumber(row.price),
    stock: toNumber(row.stock),
  }));
};


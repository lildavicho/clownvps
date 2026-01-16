/**
 * Local Offline-First DB
 *
 * Electron renderer-safe implementation backed by SQL.js (SQLite in WASM),
 * persisted to disk via Electron IPC (see `apps/desktop/src/db/db.ts`).
 */

import type { Database as SqlJsDatabase } from "sql.js";

import { getDb } from "@/db";
import type { Category as ApiCategory, Customer as ApiCustomer, Product as ApiProduct } from "@/lib/api";

export type Database = SqlJsDatabase;

export type SyncOperation = {
  id: string;
  operation: string;
  endpoint: string;
  method: string;
  payload: string;
  created_at: number;
  synced: boolean;
  sync_attempts: number;
  priority: number;
  last_error?: string;
};

export type SyncOperationInput = Omit<SyncOperation, "id" | "created_at" | "synced" | "sync_attempts" | "last_error"> & {
  priority?: number;
};

export type InventoryItem = {
  variant_id: string;
  stock: number;
};

export type Product = ApiProduct;
export type Category = ApiCategory;
export type Customer = ApiCustomer;

export type PendingSyncSale = {
  id: string;
  data: string;
  created_at: number;
  synced: boolean;
  sync_attempts: number;
  last_error?: string;
  priority: number;
};

type DbHandle = Awaited<ReturnType<typeof getDb>>;

let handle: DbHandle | null = null;
let initInFlight: Promise<void> | null = null;
let activeTenantId: string | null = null;

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toString(value: unknown): string | null {
  if (typeof value === "string") return value;
  return null;
}

function asRow(obj: unknown): Record<string, unknown> | null {
  if (!obj || typeof obj !== "object") return null;
  return obj as Record<string, unknown>;
}

function ensureReady(): DbHandle {
  if (!handle) {
    throw new Error("Local DB not initialized yet. Call initLocalDB() first.");
  }
  return handle;
}

function ensureTables(h: DbHandle): void {
  h.run(
    `
      create table if not exists products_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );
    `
  );

  h.run(
    `
      create table if not exists categories_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );
    `
  );

  h.run(
    `
      create table if not exists customers_cache (
        id text primary key,
        data text not null,
        last_synced integer not null
      );
    `
  );

  h.run(
    `
      create table if not exists inventory_cache (
        variant_id text primary key,
        stock real not null,
        last_synced integer not null
      );
    `
  );

  h.run(
    `
      create table if not exists sales_pending_sync (
        id text primary key,
        data text not null,
        created_at integer not null,
        synced integer not null default 0,
        sync_attempts integer not null default 0,
        last_error text,
        priority integer not null default 1
      );
    `
  );

  h.run(
    `
      create table if not exists sync_queue (
        id text primary key,
        operation text not null,
        endpoint text not null,
        method text not null,
        payload text not null,
        created_at integer not null,
        synced integer not null default 0,
        sync_attempts integer not null default 0,
        priority integer not null default 1,
        last_error text
      );
    `
  );

  h.run(
    `
      create table if not exists sync_metadata (
        key text primary key,
        value text not null,
        updated_at integer not null
      );
    `
  );

  h.run(`create index if not exists idx_sales_pending_sync_unsynced on sales_pending_sync(synced, priority, created_at);`);
  h.run(`create index if not exists idx_sync_queue_unsynced on sync_queue(synced, priority, created_at);`);
}

export function initLocalDB(tenantId: string): void {
  const nextTenantId = tenantId.trim();
  if (handle && activeTenantId === nextTenantId) return;
  if (initInFlight) return;

  initInFlight = (async () => {
    activeTenantId = nextTenantId;

    await window.electronAPI?.setTenantId?.(nextTenantId).catch(() => null);

    const h = await getDb();
    handle = h;
    ensureTables(h);
  })().finally(() => {
    initInFlight = null;
  });
}

export function getDB(): Database {
  return ensureReady().db;
}

// =============================================================================
// PRODUCTS CACHE
// =============================================================================

export function updateProductsCache(products: Product[]): void {
  const h = ensureReady();
  const now = Date.now();

  h.transaction(() => {
    h.run("delete from products_cache;");
    for (const product of products) {
      h.run("insert into products_cache (id, data, last_synced) values (?, ?, ?);", [
        product.id,
        JSON.stringify(product),
        now,
      ]);
    }
  });

  h.run(
    "insert into sync_metadata (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value=excluded.value, updated_at=excluded.updated_at;",
    ["products_last_sync", String(now), now]
  );
}

export function getProductsCache(): Product[] {
  const h = ensureReady();
  const rows = h.all("select data from products_cache order by last_synced desc;");
  const products: Product[] = [];

  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    const data = row ? toString(row.data) : null;
    if (!data) continue;
    try {
      products.push(JSON.parse(data) as Product);
    } catch {
      // ignore bad rows
    }
  }

  return products;
}

// =============================================================================
// CATEGORIES CACHE
// =============================================================================

export function updateCategoriesCache(categories: Category[]): void {
  const h = ensureReady();
  const now = Date.now();

  h.transaction(() => {
    h.run("delete from categories_cache;");
    for (const category of categories) {
      h.run("insert into categories_cache (id, data, last_synced) values (?, ?, ?);", [
        category.id,
        JSON.stringify(category),
        now,
      ]);
    }
  });

  h.run(
    "insert into sync_metadata (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value=excluded.value, updated_at=excluded.updated_at;",
    ["categories_last_sync", String(now), now]
  );
}

export function getCategoriesCache(): Category[] {
  const h = ensureReady();
  const rows = h.all("select data from categories_cache order by last_synced desc;");
  const categories: Category[] = [];

  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    const data = row ? toString(row.data) : null;
    if (!data) continue;
    try {
      categories.push(JSON.parse(data) as Category);
    } catch {
      // ignore bad rows
    }
  }

  return categories;
}

// =============================================================================
// CUSTOMERS CACHE
// =============================================================================

export function updateCustomersCache(customers: Customer[]): void {
  const h = ensureReady();
  const now = Date.now();

  h.transaction(() => {
    h.run("delete from customers_cache;");
    for (const customer of customers) {
      h.run("insert into customers_cache (id, data, last_synced) values (?, ?, ?);", [
        customer.id,
        JSON.stringify(customer),
        now,
      ]);
    }
  });

  h.run(
    "insert into sync_metadata (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value=excluded.value, updated_at=excluded.updated_at;",
    ["customers_last_sync", String(now), now]
  );
}

export function getCustomersCache(): Customer[] {
  const h = ensureReady();
  const rows = h.all("select data from customers_cache order by last_synced desc;");
  const customers: Customer[] = [];

  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    const data = row ? toString(row.data) : null;
    if (!data) continue;
    try {
      customers.push(JSON.parse(data) as Customer);
    } catch {
      // ignore bad rows
    }
  }

  return customers;
}

// =============================================================================
// INVENTORY CACHE
// =============================================================================

export function updateInventoryCache(items: InventoryItem[]): void {
  const h = ensureReady();
  const now = Date.now();

  h.transaction(() => {
    h.run("delete from inventory_cache;");
    for (const item of items) {
      h.run("insert into inventory_cache (variant_id, stock, last_synced) values (?, ?, ?);", [
        item.variant_id,
        item.stock,
        now,
      ]);
    }
  });

  h.run(
    "insert into sync_metadata (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value=excluded.value, updated_at=excluded.updated_at;",
    ["inventory_last_sync", String(now), now]
  );
}

export function getInventoryCache(): InventoryItem[] {
  const h = ensureReady();
  const rows = h.all("select variant_id, stock from inventory_cache;");
  const items: InventoryItem[] = [];

  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    if (!row) continue;
    const variantId = toString(row.variant_id);
    const stock = toNumber(row.stock);
    if (!variantId || stock === null) continue;
    items.push({ variant_id: variantId, stock });
  }

  return items;
}

// =============================================================================
// OFFLINE SALES
// =============================================================================

export function saveSaleOffline(saleData: unknown): string {
  const h = ensureReady();
  const id = generateId();
  const createdAt = Date.now();

  h.run(
    `
      insert into sales_pending_sync (id, data, created_at, synced, sync_attempts, last_error, priority)
      values (?, ?, ?, 0, 0, null, 1);
    `,
    [id, JSON.stringify(saleData), createdAt]
  );

  return id;
}

export function getUnsyncedSales(limit: number = 50): PendingSyncSale[] {
  const h = ensureReady();
  const rows = h.all(
    `
      select id, data, created_at, synced, sync_attempts, last_error, priority
      from sales_pending_sync
      where synced = 0 and sync_attempts < 5
      order by priority asc, created_at asc
      limit ?;
    `,
    [limit]
  );

  const sales: PendingSyncSale[] = [];
  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    if (!row) continue;
    const id = toString(row.id);
    const data = toString(row.data);
    const created_at = toNumber(row.created_at);
    const syncedNum = toNumber(row.synced);
    const sync_attempts = toNumber(row.sync_attempts);
    const priority = toNumber(row.priority);
    const last_error = toString(row.last_error);

    if (!id || !data || created_at === null || syncedNum === null || sync_attempts === null || priority === null) continue;

    sales.push({
      id,
      data,
      created_at,
      synced: syncedNum === 1,
      sync_attempts,
      priority,
      ...(last_error ? { last_error } : {}),
    });
  }
  return sales;
}

export function getPendingSalesCount(): number {
  const h = ensureReady();
  const rowUnknown = h.get("select count(*) as count from sales_pending_sync where synced = 0 and sync_attempts < 5;");
  const row = asRow(rowUnknown);
  const count = row ? toNumber(row.count) : null;
  return count === null ? 0 : Math.max(0, Math.trunc(count));
}

export function markSaleAsSynced(id: string): void {
  const h = ensureReady();
  h.run("update sales_pending_sync set synced = 1 where id = ?;", [id]);
}

export function incrementSaleSyncAttempts(id: string, error: string): void {
  const h = ensureReady();
  h.run(
    "update sales_pending_sync set sync_attempts = sync_attempts + 1, last_error = ? where id = ?;",
    [error, id]
  );
}

// =============================================================================
// SYNC QUEUE (Generic operations)
// =============================================================================

export function addToSyncQueue(operation: SyncOperationInput): void {
  const h = ensureReady();
  const id = generateId();
  const createdAt = Date.now();
  const priority = typeof operation.priority === "number" && Number.isFinite(operation.priority) ? operation.priority : 1;

  h.run(
    `
      insert into sync_queue (id, operation, endpoint, method, payload, created_at, synced, sync_attempts, priority, last_error)
      values (?, ?, ?, ?, ?, ?, 0, 0, ?, null);
    `,
    [id, operation.operation, operation.endpoint, operation.method, operation.payload, createdAt, priority]
  );
}

export function getSyncQueue(limit: number = 10): SyncOperation[] {
  const h = ensureReady();
  const rows = h.all(
    `
      select id, operation, endpoint, method, payload, created_at, synced, sync_attempts, priority, last_error
      from sync_queue
      where synced = 0 and sync_attempts < 5
      order by priority asc, created_at asc
      limit ?;
    `,
    [limit]
  );

  const ops: SyncOperation[] = [];
  for (const rowUnknown of rows) {
    const row = asRow(rowUnknown);
    if (!row) continue;

    const id = toString(row.id);
    const operation = toString(row.operation);
    const endpoint = toString(row.endpoint);
    const method = toString(row.method);
    const payload = toString(row.payload);
    const created_at = toNumber(row.created_at);
    const syncedNum = toNumber(row.synced);
    const sync_attempts = toNumber(row.sync_attempts);
    const priority = toNumber(row.priority);
    const last_error = toString(row.last_error);

    if (!id || !operation || !endpoint || !method || !payload) continue;
    if (created_at === null || syncedNum === null || sync_attempts === null || priority === null) continue;

    ops.push({
      id,
      operation,
      endpoint,
      method,
      payload,
      created_at,
      synced: syncedNum === 1,
      sync_attempts,
      priority,
      ...(last_error ? { last_error } : {}),
    });
  }

  return ops;
}

export function getPendingOperationsCount(): number {
  const h = ensureReady();
  const rowUnknown = h.get("select count(*) as count from sync_queue where synced = 0 and sync_attempts < 5;");
  const row = asRow(rowUnknown);
  const count = row ? toNumber(row.count) : null;
  return count === null ? 0 : Math.max(0, Math.trunc(count));
}

export function markAsSynced(id: string): void {
  const h = ensureReady();
  h.run("update sync_queue set synced = 1 where id = ?;", [id]);
}

export function incrementSyncAttempts(id: string, error: string): void {
  const h = ensureReady();
  h.run("update sync_queue set sync_attempts = sync_attempts + 1, last_error = ? where id = ?;", [error, id]);
}

// =============================================================================
// METADATA
// =============================================================================

export function getLastSyncTime(): number | null {
  const h = ensureReady();
  const rowUnknown = h.get("select value from sync_metadata where key = ? limit 1;", ["last_full_sync"]);
  const row = asRow(rowUnknown);
  if (!row) return null;
  const raw = toString(row.value);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

export function setLastSyncTime(timestamp: number): void {
  const h = ensureReady();
  const now = Date.now();
  h.run(
    "insert into sync_metadata (key, value, updated_at) values (?, ?, ?) on conflict(key) do update set value=excluded.value, updated_at=excluded.updated_at;",
    ["last_full_sync", String(timestamp), now]
  );
}

// =============================================================================
// MAINTENANCE
// =============================================================================

export function clearAllCache(): void {
  const h = ensureReady();
  h.transaction(() => {
    h.run("delete from products_cache;");
    h.run("delete from categories_cache;");
    h.run("delete from customers_cache;");
    h.run("delete from inventory_cache;");
    h.run("delete from sales_pending_sync;");
    h.run("delete from sync_queue;");
    h.run("delete from sync_metadata;");
  });
}

export const localDB = {
  initLocalDB,
  getDB,
  saveSaleOffline,
  addToSyncQueue,
  getSyncQueue,
  getPendingOperationsCount,
  markAsSynced,
  incrementSyncAttempts,
  updateInventoryCache,
  getInventoryCache,
  updateProductsCache,
  getProductsCache,
  updateCategoriesCache,
  getCategoriesCache,
  updateCustomersCache,
  getCustomersCache,
  getUnsyncedSales,
  getPendingSalesCount,
  markSaleAsSynced,
  incrementSaleSyncAttempts,
  clearAllCache,
  getLastSyncTime,
  setLastSyncTime,
};

export default localDB;

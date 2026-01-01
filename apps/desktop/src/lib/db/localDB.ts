/**
 * Local persistence for Offline-First (renderer-safe).
 *
 * This implementation uses `localStorage` so it works reliably in the renderer process.
 * The interface is intentionally shaped like a local DB module so it can be swapped to a
 * real embedded SQLite implementation later without rewriting the sync engine.
 */

import type { Product as ApiProduct } from '../api';

// Storage key prefix
let STORAGE_PREFIX = 'clownvps_default_';

export type Database = {
  engine: 'localStorage';
};

const DB_INSTANCE: Database = { engine: 'localStorage' };

export function getDB(): Database {
  return DB_INSTANCE;
}

export interface SyncOperation {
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
  last_attempt_at?: number;
}

export interface InventoryItem {
  variant_id: string;
  stock: number;
}

export type Product = ApiProduct;

type CachedProduct = {
  id: string;
  data: string;
  last_synced: number;
};

type CachedInventory = {
  variant_id: string;
  stock: number;
  last_synced: number;
};

export interface PendingSyncSale {
  id: string;
  data: string;
  created_at: number;
  synced: boolean;
  sync_attempts: number;
  last_error?: string;
  priority: number;
  last_attempt_at?: number;
}

export function initLocalDB(tenantId?: string): void {
  if (tenantId && tenantId.length > 0) {
    STORAGE_PREFIX = `clownvps_${tenantId}_`;
  }

  if (!localStorage.getItem(`${STORAGE_PREFIX}products_cache`)) {
    localStorage.setItem(`${STORAGE_PREFIX}products_cache`, JSON.stringify([]));
  }
  if (!localStorage.getItem(`${STORAGE_PREFIX}inventory_cache`)) {
    localStorage.setItem(`${STORAGE_PREFIX}inventory_cache`, JSON.stringify([]));
  }
  if (!localStorage.getItem(`${STORAGE_PREFIX}sales_pending_sync`)) {
    localStorage.setItem(`${STORAGE_PREFIX}sales_pending_sync`, JSON.stringify([]));
  }
  if (!localStorage.getItem(`${STORAGE_PREFIX}sync_queue`)) {
    localStorage.setItem(`${STORAGE_PREFIX}sync_queue`, JSON.stringify([]));
  }
  if (!localStorage.getItem(`${STORAGE_PREFIX}sync_metadata`)) {
    localStorage.setItem(`${STORAGE_PREFIX}sync_metadata`, JSON.stringify({}));
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

// =============================================================================
// PRODUCTS CACHE
// =============================================================================

export function updateProductsCache(products: Product[]): void {
  const now = Date.now();
  const cache: CachedProduct[] = products.map((product) => ({
    id: product.id,
    data: JSON.stringify(product),
    last_synced: now,
  }));

  localStorage.setItem(`${STORAGE_PREFIX}products_cache`, JSON.stringify(cache));
  localStorage.setItem(
    `${STORAGE_PREFIX}sync_metadata`,
    JSON.stringify({
      ...getSyncMetadata(),
      products_last_sync: now,
    })
  );
}

export function getProductsCache(): Product[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}products_cache`);
    if (!raw) return [];
    const cache: CachedProduct[] = JSON.parse(raw) as CachedProduct[];
    return cache.map((item) => JSON.parse(item.data) as Product);
  } catch {
    return [];
  }
}

// =============================================================================
// INVENTORY CACHE
// =============================================================================

export function updateInventoryCache(inventory: InventoryItem[]): void {
  const now = Date.now();
  const cache: CachedInventory[] = inventory.map((item) => ({
    variant_id: item.variant_id,
    stock: item.stock,
    last_synced: now,
  }));

  localStorage.setItem(`${STORAGE_PREFIX}inventory_cache`, JSON.stringify(cache));
  localStorage.setItem(
    `${STORAGE_PREFIX}sync_metadata`,
    JSON.stringify({
      ...getSyncMetadata(),
      inventory_last_sync: now,
    })
  );
}

export function getInventoryCache(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}inventory_cache`);
    if (!raw) return [];
    const cache: CachedInventory[] = JSON.parse(raw) as CachedInventory[];
    return cache.map((item) => ({
      variant_id: item.variant_id,
      stock: item.stock,
    }));
  } catch {
    return [];
  }
}

// =============================================================================
// OFFLINE SALES
// =============================================================================

export function saveSaleOffline(saleData: unknown): string {
  const id = generateId();
  const pending: PendingSyncSale = {
    id,
    data: JSON.stringify(saleData),
    created_at: Date.now(),
    synced: false,
    sync_attempts: 0,
    priority: 1,
  };

  const existing = getPendingSales();
  existing.push(pending);
  localStorage.setItem(`${STORAGE_PREFIX}sales_pending_sync`, JSON.stringify(existing));
  return id;
}

export function getPendingSales(): PendingSyncSale[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}sales_pending_sync`);
    if (!raw) return [];
    return JSON.parse(raw) as PendingSyncSale[];
  } catch {
    return [];
  }
}

export function getUnsyncedSales(): PendingSyncSale[] {
  return getPendingSales().filter((sale) => !sale.synced && sale.sync_attempts < 5);
}

export function markSaleAsSynced(id: string): void {
  const sales = getPendingSales();
  const index = sales.findIndex((s) => s.id === id);

  if (index >= 0) {
    const sale = sales[index];
    if (!sale) return;
    sale.synced = true;
    localStorage.setItem(`${STORAGE_PREFIX}sales_pending_sync`, JSON.stringify(sales));
  }
}

export function incrementSaleSyncAttempts(id: string, error: string): void {
  const sales = getPendingSales();
  const index = sales.findIndex((s) => s.id === id);

  if (index >= 0) {
    const sale = sales[index];
    if (!sale) return;
    sale.sync_attempts += 1;
    sale.last_error = error;
    sale.last_attempt_at = Date.now();
    localStorage.setItem(`${STORAGE_PREFIX}sales_pending_sync`, JSON.stringify(sales));
  }
}

// =============================================================================
// SYNC QUEUE (Generic operations)
// =============================================================================

export function addToSyncQueue(operation: Omit<SyncOperation, 'id' | 'created_at' | 'synced' | 'sync_attempts'>): void {
  const item: SyncOperation = {
    id: generateId(),
    ...operation,
    created_at: Date.now(),
    synced: false,
    sync_attempts: 0,
  };

  const queue = getSyncQueue();
  queue.push(item);
  localStorage.setItem(`${STORAGE_PREFIX}sync_queue`, JSON.stringify(queue));
}

export function getSyncQueue(): SyncOperation[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}sync_queue`);
    if (!raw) return [];
    return JSON.parse(raw) as SyncOperation[];
  } catch {
    return [];
  }
}

export function getUnsyncedOperations(): SyncOperation[] {
  return getSyncQueue()
    .filter((op) => !op.synced && op.sync_attempts < 5)
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.created_at - b.created_at;
    });
}

export function markAsSynced(id: string): void {
  const queue = getSyncQueue();
  const index = queue.findIndex((op) => op.id === id);

  if (index >= 0) {
    const op = queue[index];
    if (!op) return;
    op.synced = true;
    localStorage.setItem(`${STORAGE_PREFIX}sync_queue`, JSON.stringify(queue));
  }
}

export function incrementSyncAttempts(id: string, error: string): void {
  const queue = getSyncQueue();
  const index = queue.findIndex((op) => op.id === id);

  if (index >= 0) {
    const op = queue[index];
    if (!op) return;
    op.sync_attempts += 1;
    op.last_error = error;
    op.last_attempt_at = Date.now();
    localStorage.setItem(`${STORAGE_PREFIX}sync_queue`, JSON.stringify(queue));
  }
}

// =============================================================================
// SYNC METADATA
// =============================================================================

export function getSyncMetadata(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}sync_metadata`);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function updateSyncMetadata(key: string, value: unknown): void {
  const metadata = getSyncMetadata();
  metadata[key] = value;
  localStorage.setItem(`${STORAGE_PREFIX}sync_metadata`, JSON.stringify(metadata));
}

export function getLastSyncTime(): number | null {
  const metadata = getSyncMetadata();
  return typeof metadata.last_full_sync === 'number' ? metadata.last_full_sync : null;
}

export function setLastSyncTime(timestamp: number): void {
  updateSyncMetadata('last_full_sync', timestamp);
}

// =============================================================================
// STATS
// =============================================================================

export function getPendingSyncCount(): number {
  return getUnsyncedSales().length + getUnsyncedOperations().length;
}

export function clearAllData(): void {
  localStorage.removeItem(`${STORAGE_PREFIX}products_cache`);
  localStorage.removeItem(`${STORAGE_PREFIX}inventory_cache`);
  localStorage.removeItem(`${STORAGE_PREFIX}sales_pending_sync`);
  localStorage.removeItem(`${STORAGE_PREFIX}sync_queue`);
  localStorage.removeItem(`${STORAGE_PREFIX}sync_metadata`);
}

export function clearCache(): void {
  clearAllData();
}

export const localDB = {
  initLocalDB,
  getDB,
  saveSaleOffline,
  addToSyncQueue,
  getSyncQueue,
  markAsSynced,
  updateInventoryCache,
  getInventoryCache,
  updateProductsCache,
  getProductsCache,
  getUnsyncedSales,
  markSaleAsSynced,
  incrementSaleSyncAttempts,
  getUnsyncedOperations,
  incrementSyncAttempts,
  getPendingSyncCount,
  getLastSyncTime,
  setLastSyncTime,
  getSyncMetadata,
  updateSyncMetadata,
  clearAllData,
  clearCache,
};

export default localDB;

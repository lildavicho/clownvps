/**
 * Sync Engine for Offline-First
 * Auto-syncs pending operations when online
 */

import { api } from '../api';
import {
  initLocalDB,
  getUnsyncedSales,
  markSaleAsSynced,
  incrementSaleSyncAttempts,
  getUnsyncedOperations,
  markAsSynced,
  incrementSyncAttempts,
  updateProductsCache,
  updateInventoryCache,
  setLastSyncTime,
  getLastSyncTime,
  type PendingSyncSale,
  type SyncOperation,
} from '../db/localDB';

const SYNC_INTERVAL_MS = 30000; // 30 seconds
const MAX_RETRY_ATTEMPTS = 5;

let syncIntervalId: ReturnType<typeof setInterval> | null = null;
let isSyncing = false;
let isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

export interface SyncResult {
  success: boolean;
  synced: number;
  failed: number;
  errors: Array<{ id: string; error: string }>;
  timestamp: number;
}

export interface SyncStatus {
  isOnline: boolean;
  lastSync: number | null;
  pendingSales: number;
  pendingOperations: number;
  isSyncing: boolean;
}

function backoffMs(attempts: number): number {
  const exp = Math.min(attempts, 5);
  return Math.min(30000, 1000 * 2 ** exp);
}

function canAttempt(item: { sync_attempts: number; last_attempt_at?: number }): boolean {
  if (item.sync_attempts >= MAX_RETRY_ATTEMPTS) return false;
  if (!item.last_attempt_at) return true;
  return Date.now() - item.last_attempt_at >= backoffMs(item.sync_attempts);
}

function setupOnlineListeners(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('online', () => {
    isOnline = true;
    void forceSyncNow();
  });

  window.addEventListener('offline', () => {
    isOnline = false;
  });
}

export async function syncPendingSales(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!isOnline) return result;

  const pendingSales: PendingSyncSale[] = getUnsyncedSales().filter(canAttempt);

  for (const sale of pendingSales) {
    try {
      const saleData = JSON.parse(sale.data) as unknown;
      await api.sales.create(saleData);
      markSaleAsSynced(sale.id);
      result.synced += 1;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      incrementSaleSyncAttempts(sale.id, message);
      result.failed += 1;
      result.errors.push({ id: sale.id, error: message });
    }
  }

  result.success = result.failed === 0;
  return result;
}

export async function syncInventoryCache(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!isOnline) return result;

  try {
    const response = await api.inventory.getAll();
    const items = (response.data ?? []).map((item) => ({
      variant_id: item.variant_id,
      stock: item.stock,
    }));
    updateInventoryCache(items);
    result.synced = items.length;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: 'inventory', error: message });
  }

  return result;
}

export async function syncProductsCache(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!isOnline) return result;

  try {
    const response = await api.products.getAll();
    const products = response.data ?? [];
    updateProductsCache(products);
    result.synced = products.length;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: 'products', error: message });
  }

  return result;
}

async function syncQueueOperations(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!isOnline) return result;

  const operations: SyncOperation[] = getUnsyncedOperations().filter(canAttempt);

  for (const op of operations) {
    try {
      const payload = JSON.parse(op.payload) as unknown;
      const response = await fetch(op.endpoint, {
        method: op.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status}${text ? `: ${text}` : ''}`);
      }

      markAsSynced(op.id);
      result.synced += 1;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      incrementSyncAttempts(op.id, message);
      result.failed += 1;
      result.errors.push({ id: op.id, error: message });
    }
  }

  result.success = result.failed === 0;
  return result;
}

export async function forceSyncNow(): Promise<SyncResult> {
  if (isSyncing) {
    return {
      success: false,
      synced: 0,
      failed: 0,
      errors: [{ id: 'sync', error: 'Already syncing' }],
      timestamp: Date.now(),
    };
  }

  if (!isOnline) {
    return {
      success: false,
      synced: 0,
      failed: 0,
      errors: [{ id: 'sync', error: 'Offline' }],
      timestamp: Date.now(),
    };
  }

  isSyncing = true;

  const combined: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  try {
    const salesResult = await syncPendingSales();
    combined.synced += salesResult.synced;
    combined.failed += salesResult.failed;
    combined.errors.push(...salesResult.errors);

    const queueResult = await syncQueueOperations();
    combined.synced += queueResult.synced;
    combined.failed += queueResult.failed;
    combined.errors.push(...queueResult.errors);

    const productsResult = await syncProductsCache();
    combined.synced += productsResult.synced;
    combined.failed += productsResult.failed;
    combined.errors.push(...productsResult.errors);

    const inventoryResult = await syncInventoryCache();
    combined.synced += inventoryResult.synced;
    combined.failed += inventoryResult.failed;
    combined.errors.push(...inventoryResult.errors);

    combined.success = combined.failed === 0;
    if (combined.success) {
      setLastSyncTime(Date.now());
    }
  } finally {
    isSyncing = false;
  }

  return combined;
}

export function startAutoSync(tenantId: string): void {
  initLocalDB(tenantId);
  setupOnlineListeners();

  if (syncIntervalId) {
    clearInterval(syncIntervalId);
  }

  syncIntervalId = setInterval(() => {
    if (isOnline && !isSyncing) {
      void forceSyncNow();
    }
  }, SYNC_INTERVAL_MS);

  // Initial sync (best effort)
  setTimeout(() => {
    if (isOnline) {
      void forceSyncNow();
    }
  }, 1000);
}

export function stopAutoSync(): void {
  if (syncIntervalId) {
    clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
}

export function getSyncStatus(): SyncStatus {
  const pendingSales = getUnsyncedSales().length;
  const pendingOperations = getUnsyncedOperations().length;

  return {
    isOnline,
    lastSync: getLastSyncTime(),
    pendingSales,
    pendingOperations,
    isSyncing,
  };
}

export const syncEngine = {
  startAutoSync,
  stopAutoSync,
  syncPendingSales,
  syncInventoryCache,
  syncProductsCache,
  forceSyncNow,
  getSyncStatus,
};

export default syncEngine;

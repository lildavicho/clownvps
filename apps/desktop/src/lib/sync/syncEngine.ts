/**
 * Offline-First Sync Engine
 *
 * - Detects online/offline (navigator.onLine + /health ping)
 * - Auto-syncs every 30s when online
 * - Retries failed operations with backoff (max 5 attempts)
 * - Prioritizes: sales (1), inventory (2), products (3)
 */

import { ApiRequestError, api } from "@/lib/api";
import { getSessionContext } from "@/sync/session";
import { resolveLastWriteWins } from "@/lib/sync/conflictResolver";
import {
  getLastSyncTime,
  getPendingOperationsCount,
  getPendingSalesCount,
  getSyncQueue,
  getUnsyncedSales,
  getCategoriesCache,
  incrementSaleSyncAttempts,
  incrementSyncAttempts,
  initLocalDB,
  markAsSynced,
  markSaleAsSynced,
  setLastSyncTime,
  updateCategoriesCache,
  updateCustomersCache,
  updateInventoryCache,
  updateProductsCache,
  type PendingSyncSale,
  type SyncOperation,
  type Category,
} from "@/lib/db/localDB";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const SYNC_INTERVAL_MS = 30_000;
const MAX_RETRY_ATTEMPTS = 5;
const BATCH_LIMIT = 10;

let syncIntervalId: ReturnType<typeof setInterval> | null = null;
let retryTimerId: ReturnType<typeof setTimeout> | null = null;
let onlineListenersInstalled = false;

let isSyncing = false;
let onlineState = typeof navigator !== "undefined" ? navigator.onLine : true;

const nextAttemptAtById: Map<string, number> = new Map();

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

function backoffMs(attempts: number): number | null {
  switch (attempts) {
    case 0:
      return 0;
    case 1:
      return 5_000;
    case 2:
      return 15_000;
    case 3:
      return 30_000;
    case 4:
      return 60_000;
    default:
      return null;
  }
}

function canAttempt(id: string, attempts: number): boolean {
  if (attempts >= MAX_RETRY_ATTEMPTS) return false;
  const nextAt = nextAttemptAtById.get(id);
  if (typeof nextAt !== "number") return true;
  return Date.now() >= nextAt;
}

function scheduleRetry(id: string, nextAttempts: number): void {
  const delay = backoffMs(nextAttempts);
  if (delay === null) return;
  nextAttemptAtById.set(id, Date.now() + delay);
  scheduleWakeup();
}

function clearRetry(id: string): void {
  nextAttemptAtById.delete(id);
}

function scheduleWakeup(): void {
  if (retryTimerId) {
    clearTimeout(retryTimerId);
    retryTimerId = null;
  }
  if (!onlineState) return;

  const now = Date.now();
  let nextAt: number | null = null;

  for (const ts of nextAttemptAtById.values()) {
    if (ts <= now) {
      nextAt = now;
      break;
    }
    if (nextAt === null || ts < nextAt) nextAt = ts;
  }

  if (nextAt === null) return;

  retryTimerId = setTimeout(() => {
    retryTimerId = null;
    void forceSyncNow();
  }, Math.max(0, nextAt - now));
}

async function refreshOnlineState(): Promise<boolean> {
  const ok = await isOnline();
  onlineState = ok;
  return ok;
}

function setupOnlineListeners(): void {
  if (onlineListenersInstalled) return;
  onlineListenersInstalled = true;

  window.addEventListener("online", () => {
    onlineState = true;
    void forceSyncNow();
  });

  window.addEventListener("offline", () => {
    onlineState = false;
  });
}

export async function isOnline(): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  try {
    await api.health.check();
    return true;
  } catch {
    return false;
  }
}

export async function syncPendingSales(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!(await refreshOnlineState())) return result;

  let pending: PendingSyncSale[] = [];
  try {
    pending = getUnsyncedSales(BATCH_LIMIT).filter((s) => canAttempt(s.id, s.sync_attempts));
  } catch {
    return {
      success: false,
      synced: 0,
      failed: 1,
      errors: [{ id: "localdb", error: "Local DB no esta listo" }],
      timestamp: Date.now(),
    };
  }

  for (const sale of pending) {
    try {
      const payload = JSON.parse(sale.data) as unknown;
      await api.sales.create(payload);
      markSaleAsSynced(sale.id);
      clearRetry(sale.id);
      result.synced += 1;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      incrementSaleSyncAttempts(sale.id, message);
      scheduleRetry(sale.id, sale.sync_attempts + 1);
      result.failed += 1;
      result.errors.push({ id: sale.id, error: message });
    }
  }

  result.success = result.failed === 0;
  scheduleWakeup();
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

  if (!(await refreshOnlineState())) return result;

  const session = getSessionContext();
  let ops: SyncOperation[] = [];
  try {
    ops = getSyncQueue(BATCH_LIMIT).filter((op) => canAttempt(op.id, op.sync_attempts));
  } catch {
    return {
      success: false,
      synced: 0,
      failed: 1,
      errors: [{ id: "localdb", error: "Local DB no esta listo" }],
      timestamp: Date.now(),
    };
  }

  for (const op of ops) {
    try {
      const payload = JSON.parse(op.payload) as unknown;
      const endpoint = op.endpoint.startsWith("http")
        ? op.endpoint
        : `${API_BASE_URL}${op.endpoint.startsWith("/") ? op.endpoint : `/${op.endpoint}`}`;

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session.token) headers["Authorization"] = `Bearer ${session.token}`;
      if (session.branchId) headers["x-branch-id"] = session.branchId;

      const method = op.method.toUpperCase();
      const res = await fetch(endpoint, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? undefined : JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}${text ? `: ${text}` : ""}`);
      }

      markAsSynced(op.id);
      clearRetry(op.id);
      result.synced += 1;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      incrementSyncAttempts(op.id, message);
      scheduleRetry(op.id, op.sync_attempts + 1);
      result.failed += 1;
      result.errors.push({ id: op.id, error: message });
    }
  }

  result.success = result.failed === 0;
  scheduleWakeup();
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

  if (!(await refreshOnlineState())) return result;

  try {
    const response = await api.inventory.getAll();
    const items = (response.data ?? []).map((item) => ({
      variant_id: item.variant_id,
      stock: item.stock,
    }));
    try {
      updateInventoryCache(items);
    } catch {
      throw new Error("Local DB no esta listo");
    }
    result.synced = items.length;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: "inventory", error: message });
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

  if (!(await refreshOnlineState())) return result;

  try {
    const response = await api.products.getAll();
    const products = response.data ?? [];
    try {
      updateProductsCache(products);
    } catch {
      throw new Error("Local DB no esta listo");
    }
    result.synced = products.length;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: "products", error: message });
  }

  return result;
}

export async function syncCategoriesCache(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!(await refreshOnlineState())) return result;

  try {
    const response = await api.categories.list();
    const categories = response.data ?? [];
    const resolver = resolveLastWriteWins();

    let localCategories: Category[] = [];
    try {
      localCategories = getCategoriesCache();
    } catch {
      localCategories = [];
    }

    const localById = new Map<string, Category>(localCategories.map((c) => [c.id, c]));
    const resolved: Category[] = categories.map((remote) => {
      const local = localById.get(remote.id);
      if (!local) return remote;
      return resolver.resolve(local, remote) as Category;
    });

    for (const local of localCategories) {
      if (!categories.some((remote) => remote.id === local.id)) {
        resolved.push(local);
      }
    }
    try {
      updateCategoriesCache(resolved);
    } catch {
      throw new Error("Local DB no esta listo");
    }
    result.synced = resolved.length;
  } catch (error: unknown) {
    if (error instanceof ApiRequestError && error.status === 403) {
      return result;
    }
    const message = error instanceof Error ? error.message : "Error desconocido";
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: "categories", error: message });
  }

  return result;
}

export async function syncCustomersCache(): Promise<SyncResult> {
  const result: SyncResult = {
    success: true,
    synced: 0,
    failed: 0,
    errors: [],
    timestamp: Date.now(),
  };

  if (!(await refreshOnlineState())) return result;

  try {
    const response = await api.customers.list({ limit: 200, offset: 0 });
    const customers = response.data ?? [];
    try {
      updateCustomersCache(customers);
    } catch {
      throw new Error("Local DB no esta listo");
    }
    result.synced = customers.length;
  } catch (error: unknown) {
    if (error instanceof ApiRequestError && error.status === 403) {
      return result;
    }
    const message = error instanceof Error ? error.message : "Error desconocido";
    result.success = false;
    result.failed = 1;
    result.errors.push({ id: "customers", error: message });
  }

  return result;
}

export async function forceSyncNow(): Promise<SyncResult> {
  if (isSyncing) {
    return {
      success: false,
      synced: 0,
      failed: 0,
      errors: [{ id: "sync", error: "Ya hay una sincronizacion en curso" }],
      timestamp: Date.now(),
    };
  }

  if (!(await refreshOnlineState())) {
    return {
      success: false,
      synced: 0,
      failed: 0,
      errors: [{ id: "sync", error: "Sin conexion" }],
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
    // Priority: sales (1)
    const salesResult = await syncPendingSales();
    combined.synced += salesResult.synced;
    combined.failed += salesResult.failed;
    combined.errors.push(...salesResult.errors);

    // Generic queue (priority-driven per item)
    const queueResult = await syncQueueOperations();
    combined.synced += queueResult.synced;
    combined.failed += queueResult.failed;
    combined.errors.push(...queueResult.errors);

    // Priority: inventory (2)
    const inventoryResult = await syncInventoryCache();
    combined.synced += inventoryResult.synced;
    combined.failed += inventoryResult.failed;
    combined.errors.push(...inventoryResult.errors);

    // Priority: products (3)
    const productsResult = await syncProductsCache();
    combined.synced += productsResult.synced;
    combined.failed += productsResult.failed;
    combined.errors.push(...productsResult.errors);

    // Low priority caches
    const categoriesResult = await syncCategoriesCache();
    combined.synced += categoriesResult.synced;
    combined.failed += categoriesResult.failed;
    combined.errors.push(...categoriesResult.errors);

    const customersResult = await syncCustomersCache();
    combined.synced += customersResult.synced;
    combined.failed += customersResult.failed;
    combined.errors.push(...customersResult.errors);

    combined.success = combined.failed === 0;
    if (combined.success) {
      setLastSyncTime(Date.now());
    }
  } finally {
    isSyncing = false;
    scheduleWakeup();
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
    if (!isSyncing) {
      void forceSyncNow();
    }
  }, SYNC_INTERVAL_MS);

  setTimeout(() => {
    void forceSyncNow();
  }, 1_000);
}

export function stopAutoSync(): void {
  if (syncIntervalId) {
    clearInterval(syncIntervalId);
    syncIntervalId = null;
  }
  if (retryTimerId) {
    clearTimeout(retryTimerId);
    retryTimerId = null;
  }
}

export function getSyncStatus(): SyncStatus {
  let pendingSales = 0;
  let pendingOperations = 0;
  let lastSync: number | null = null;

  try {
    pendingSales = getPendingSalesCount();
    pendingOperations = getPendingOperationsCount();
    lastSync = getLastSyncTime();
  } catch {
    pendingSales = 0;
    pendingOperations = 0;
    lastSync = null;
  }

  return {
    isOnline: onlineState,
    lastSync,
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
  syncCategoriesCache,
  syncCustomersCache,
  forceSyncNow,
  getSyncStatus,
  isOnline,
};

export default syncEngine;

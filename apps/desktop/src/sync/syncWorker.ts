import { getDb, outboxRepo } from "@/db";
import { apiFetch } from "./api";
import { applySyncData } from "./applySync";
import { createWsClient } from "./wsClient";
import { getSessionContext } from "./session";
import type { SyncPullResponse } from "./types";

const SYNC_INTERVAL_MS = 15000;

const nowIso = () => new Date().toISOString();

const getMetaValue = async (key: string) => {
  const db = await getDb();
  const row = db.get("select value from local_meta where key = ?", [key]);
  return (row?.value as string | undefined) ?? null;
};

const setMetaValue = async (key: string, value: string) => {
  const db = await getDb();
  db.run(
    `insert into local_meta (key, value, updated_at)
     values (?, ?, ?)
     on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, nowIso()]
  );
};

const pushOutbox = async () => {
  const pending = await outboxRepo.listPending(50);
  if (pending.length === 0) return;

  const events = pending.map((row) => ({
    id: row.id as string,
    type: row.type as string,
    payload: JSON.parse((row.payload_json as string) ?? "{}"),
  }));

  const response = await apiFetch<{ ok: boolean; applied: string[]; skipped: string[]; failed: { id: string }[] }>(
    "/sync/push",
    {
      method: "POST",
      body: JSON.stringify({ events }),
    }
  );

  const processedIds = new Set([...(response.applied ?? []), ...(response.skipped ?? [])]);
  for (const id of processedIds) {
    await outboxRepo.markSent(id);
  }

  const failedIds = new Set(response.failed?.map((f) => f.id) ?? []);
  for (const row of pending) {
    if (!processedIds.has(row.id as string) && failedIds.has(row.id as string)) {
      await outboxRepo.incrementRetries(row.id as string);
    }
  }
};

const pullChanges = async (sinceOverride?: number | null) => {
  const since = typeof sinceOverride === "number" ? String(sinceOverride) : await getMetaValue("last_event_id");
  const query = since ? `?since=${encodeURIComponent(since)}` : "";
  const response = await apiFetch<SyncPullResponse>(`/sync/pull${query}`);
  if (!response.ok) return;

  await applySyncData(response.data);

  if (response.last_event_id !== null) {
    await setMetaValue("last_event_id", String(response.last_event_id));
  }
  await setMetaValue("last_pull_at", nowIso());
};

export const startSyncWorker = () => {
  let stopped = false;
  let syncing = false;
  let pendingSince: number | null = null;

  const runSync = async (force = false) => {
    if (stopped || syncing) return;
    if (!navigator.onLine && !force) return;

    const session = getSessionContext();
    if (!session.token || !session.tenantId) return;

    syncing = true;
    try {
      await pushOutbox();
      await pullChanges(pendingSince);
      pendingSince = null;
    } catch (error) {
      console.error("Sync failed:", error);
    } finally {
      syncing = false;
    }
  };

  const wsClient = createWsClient({
    onEvent: () => {
      pendingSince = null;
      void runSync(true);
    },
  });

  const interval = window.setInterval(() => {
    void runSync();
  }, SYNC_INTERVAL_MS);

  const handleOnline = () => {
    void runSync(true);
  };

  window.addEventListener("online", handleOnline);

  wsClient.start();
  void runSync(true);

  return () => {
    stopped = true;
    window.removeEventListener("online", handleOnline);
    window.clearInterval(interval);
    wsClient.stop();
  };
};

import { getDb } from "@/db/db";

const nowIso = () => new Date().toISOString();
const createId = () => crypto.randomUUID();

export const outboxRepo = {
  enqueue: async (type: string, payload: Record<string, unknown>) => {
    const db = await getDb();
    const id = createId();
    db.run(
      `insert into outbox (id, type, payload_json, created_at, retries)
       values (?, ?, ?, ?, 0)`,
      [id, type, JSON.stringify(payload), nowIso()]
    );
    await db.saveNow();
    return id;
  },

  listPending: async (limit = 50) => {
    const db = await getDb();
    return db.all(
      `select * from outbox where sent_at is null order by created_at asc limit ?`,
      [limit]
    );
  },

  markSent: async (id: string) => {
    const db = await getDb();
    db.run("update outbox set sent_at = ? where id = ?", [nowIso(), id]);
    await db.saveNow();
  },

  incrementRetries: async (id: string) => {
    const db = await getDb();
    db.run("update outbox set retries = retries + 1 where id = ?", [id]);
    await db.saveNow();
  },
};

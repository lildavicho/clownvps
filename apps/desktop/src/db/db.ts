import initSqlJs, { Database } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { migrations } from "./migrations";

type Row = Record<string, unknown>;

type DbHandle = {
  db: Database;
  run: (sql: string, params?: Array<string | number | null>) => void;
  get: (sql: string, params?: Array<string | number | null>) => Row | undefined;
  all: (sql: string, params?: Array<string | number | null>) => Row[];
  transaction: <T>(fn: () => T) => T;
  saveNow: () => Promise<void>;
  getDbPath: () => Promise<string | null>;
};

let dbPromise: Promise<DbHandle> | null = null;

const ensureSchemaVersion = (db: Database) => {
  db.exec("create table if not exists schema_version (version integer not null);");
  const stmt = db.prepare("select version from schema_version limit 1;");
  const hasRow = stmt.step();
  stmt.free();
  if (!hasRow) {
    db.run("insert into schema_version (version) values (0);");
  }
};

const getSchemaVersion = (db: Database) => {
  const stmt = db.prepare("select version from schema_version limit 1;");
  const version = stmt.step() ? (stmt.getAsObject().version as number) : 0;
  stmt.free();
  return Number(version) || 0;
};

const setSchemaVersion = (db: Database, version: number) => {
  db.run("update schema_version set version = ?;", [version]);
};

const applyMigrations = (db: Database) => {
  ensureSchemaVersion(db);
  let current = getSchemaVersion(db);
  let migrated = false;
  migrations
    .slice()
    .sort((a, b) => a.version - b.version)
    .forEach((migration) => {
      if (migration.version > current) {
        db.exec(migration.sql);
        setSchemaVersion(db, migration.version);
        current = migration.version;
        migrated = true;
      }
    });
  return migrated;
};

const getSqlJs = async () => {
  return initSqlJs({
    locateFile: () => wasmUrl,
  });
};

const openDb = async (): Promise<DbHandle> => {
  const SQL = await getSqlJs();
  const bytes = await window.electronAPI?.loadDbBytes?.();
  const db = bytes && bytes.length > 0 ? new SQL.Database(bytes) : new SQL.Database();

  let saveTimer: number | null = null;
  let dirty = false;
  let saving: Promise<void> | null = null;
  let pendingSave = false;
  let transactionDepth = 0;
  let transactionDirty = false;

  const scheduleSave = () => {
    dirty = true;
    if (transactionDepth > 0) {
      transactionDirty = true;
      return;
    }
    if (saveTimer) {
      window.clearTimeout(saveTimer);
    }
    saveTimer = window.setTimeout(() => {
      void saveNow();
    }, 750);
  };

  const saveNow = async (): Promise<void> => {
    if (!dirty) {
      return saving ?? Promise.resolve();
    }
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (saving) {
      pendingSave = true;
      return saving;
    }
    dirty = false;
    const bytesToSave = db.export();
    saving = Promise.resolve(window.electronAPI?.saveDbBytes?.(bytesToSave)).then(() => {
      saving = null;
      if (pendingSave) {
        pendingSave = false;
        return saveNow();
      }
    });
    return saving;
  };

  const run = (sql: string, params: Array<string | number | null> = []) => {
    db.run(sql, params);
    scheduleSave();
  };

  const get = (sql: string, params: Array<string | number | null> = []) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const row = stmt.step() ? (stmt.getAsObject() as Row) : undefined;
    stmt.free();
    return row;
  };

  const all = (sql: string, params: Array<string | number | null> = []) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows: Row[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as Row);
    }
    stmt.free();
    return rows;
  };

  const transaction = <T,>(fn: () => T) => {
    const savepoint = `sp_${transactionDepth + 1}`;
    if (transactionDepth === 0) {
      db.run("begin;");
    } else {
      db.run(`savepoint ${savepoint};`);
    }
    transactionDepth += 1;
    try {
      const result = fn();
      transactionDepth -= 1;
      if (transactionDepth === 0) {
        db.run("commit;");
        if (transactionDirty) {
          transactionDirty = false;
          scheduleSave();
        }
      } else {
        db.run(`release savepoint ${savepoint};`);
      }
      return result;
    } catch (error) {
      transactionDepth -= 1;
      if (transactionDepth === 0) {
        db.run("rollback;");
      } else {
        db.run(`rollback to savepoint ${savepoint};`);
        db.run(`release savepoint ${savepoint};`);
      }
      transactionDirty = false;
      throw error;
    }
  };

  const migrated = applyMigrations(db);
  if (migrated) {
    scheduleSave();
  }

  window.addEventListener("beforeunload", () => {
    void saveNow();
  });

  return {
    db,
    run,
    get,
    all,
    transaction,
    saveNow,
    getDbPath: () => window.electronAPI?.getDbPath?.() ?? Promise.resolve(null),
  };
};

export const getDb = async () => {
  if (!dbPromise) {
    dbPromise = openDb();
  }
  return dbPromise;
};

export const resetDb = async (): Promise<void> => {
  if (!dbPromise) return;
  try {
    const handle = await dbPromise;
    await handle.saveNow().catch(() => null);
    handle.db.close();
  } catch {
    // ignore
  } finally {
    dbPromise = null;
  }
};

import { config } from "dotenv";
import { promises as fs } from "fs";
import path from "path";
import { Client } from "pg";

// Load root env first (if present), then fall back to app envs used in dev.
config({ path: path.join(process.cwd(), ".env") });
config({ path: path.join(process.cwd(), "apps", "api", ".env") });

type Migration = {
  fileName: string;
  fullPath: string;
};

const MIGRATIONS_DIR = path.join(process.cwd(), "db", "migrations");

const getDatabaseUrl = (): string => {
  const isDev =
    process.argv.includes("--dev") ||
    process.env.DB_ENV === "development" ||
    process.env.NODE_ENV === "development";

  const prodCandidates = [
    "NEON_DATABASE_URL",
    "DATABASE_URL",
    "POSTGRES_URL",
  ];

  const devCandidates = [
    "NEON_DATABASE_URL_DEV",
    "DATABASE_URL_DEV",
    ...prodCandidates,
  ];

  const candidates = isDev ? devCandidates : prodCandidates;

  for (const key of candidates) {
    const value = process.env[key];
    if (value) {
      console.log(`Using database URL from ${key}`);
      return value;
    }
  }

  const tried = candidates.join(", ");
  throw new Error(
    `Missing database URL. Tried: ${tried}.\n\n` +
    `Fix: Create a .env file in the project root with one of these variables:\n` +
    `  NEON_DATABASE_URL=postgresql://user:pass@host/db?sslmode=require\n\n` +
    `Current NODE_ENV: ${process.env.NODE_ENV || "(not set)"}`
  );
};

const loadMigrations = async (): Promise<Migration[]> => {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => ({
      fileName: entry.name,
      fullPath: path.join(MIGRATIONS_DIR, entry.name),
    }))
    .sort((a, b) => a.fileName.localeCompare(b.fileName));
};

const ensureSchemaMigrations = async (client: Client) => {
  await client.query(`
    create table if not exists public.schema_migrations (
      file_name text primary key,
      applied_at timestamptz not null default now()
    );
  `);
};

const getAppliedMigrations = async (client: Client): Promise<Set<string>> => {
  const result = await client.query<{ file_name: string }>(
    "select file_name from public.schema_migrations order by file_name;"
  );
  return new Set(result.rows.map((row) => row.file_name));
};

const printStatus = (all: Migration[], applied: Set<string>) => {
  const appliedList = all.filter((migration) => applied.has(migration.fileName));
  const pendingList = all.filter((migration) => !applied.has(migration.fileName));

  console.log("Applied migrations:");
  if (appliedList.length === 0) {
    console.log("- none");
  } else {
    appliedList.forEach((migration) => console.log(`- ${migration.fileName}`));
  }

  console.log("Pending migrations:");
  if (pendingList.length === 0) {
    console.log("- none");
  } else {
    pendingList.forEach((migration) => console.log(`- ${migration.fileName}`));
  }
};

const runMigrations = async () => {
  const client = new Client({ connectionString: getDatabaseUrl() });
  await client.connect();

  try {
    await ensureSchemaMigrations(client);
    const migrations = await loadMigrations();
    const applied = await getAppliedMigrations(client);
    const pending = migrations.filter((migration) => !applied.has(migration.fileName));

    if (pending.length === 0) {
      console.log("No pending migrations.");
      return;
    }

    for (const migration of pending) {
      const sql = await fs.readFile(migration.fullPath, "utf8");
      console.log(`Applying ${migration.fileName}...`);

      try {
        await client.query("begin");
        await client.query(sql);
        await client.query("insert into public.schema_migrations (file_name) values ($1)", [
          migration.fileName,
        ]);
        await client.query("commit");
        console.log(`Applied ${migration.fileName}`);
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
};

const main = async () => {
  const command = process.argv[2];
  if (command === "status") {
    const client = new Client({ connectionString: getDatabaseUrl() });
    await client.connect();
    try {
      await ensureSchemaMigrations(client);
      const migrations = await loadMigrations();
      const applied = await getAppliedMigrations(client);
      printStatus(migrations, applied);
    } finally {
      await client.end();
    }
    return;
  }

  await runMigrations();
};

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});

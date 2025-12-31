import { config } from "dotenv";
import { Client } from "pg";

config();

type TableRow = { table_name: string };
type MigrationRow = { file_name: string; applied_at: Date };
type CountRow = { count: string };

const main = async () => {
    const client = new Client({ connectionString: process.env.NEON_DATABASE_URL });

    console.log("Conectando a Neon PostgreSQL...\n");
    await client.connect();

    const tables = await client.query<TableRow>(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name
  `);

    console.log("=== TABLAS EN LA BASE DE DATOS ===");
    tables.rows.forEach((r) => console.log(`  - ${r.table_name}`));

    const migs = await client.query<MigrationRow>(
        "SELECT * FROM schema_migrations ORDER BY file_name"
    );

    console.log("\n=== MIGRACIONES APLICADAS ===");
    migs.rows.forEach((r) => console.log(`  - ${r.file_name}`));

    console.log("\n=== CONTEO DE REGISTROS ===");
    for (const row of tables.rows) {
        if (row.table_name !== "schema_migrations") {
            try {
                const count = await client.query<CountRow>(
                    `SELECT COUNT(*) FROM "${row.table_name}"`
                );
                console.log(`  - ${row.table_name}: ${count.rows[0].count} registros`);
            } catch {
                console.log(`  - ${row.table_name}: (error al contar)`);
            }
        }
    }

    await client.end();
    console.log("\n✅ Conexión y verificación exitosa!");
};

main().catch((e: Error) => {
    console.error("❌ Error:", e.message);
    process.exit(1);
});

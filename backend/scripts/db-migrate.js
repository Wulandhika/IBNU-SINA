const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const pool = require("../config/database");

const protectedDatabases = new Set(["simutu", "simutu_test", "simutu_restore_check"]);
const migrationDir = path.join(__dirname, "..", "migrations");
const migrations = Array.from({ length: 10 }, (_, index) => {
    const version = String(index + 1).padStart(3, "0");
    const files = fs.readdirSync(migrationDir).filter((name) => name.startsWith(version + "_") && name.endsWith(".sql") && !name.endsWith(".down.sql"));
    if (files.length !== 1) throw new Error(`Migration ${version} harus memiliki tepat satu file up`);
    const filename = files[0];
    const sql = fs.readFileSync(path.join(migrationDir, filename), "utf8").replace(/^\uFEFF/, "");
    return { version, filename, sql, checksum: crypto.createHash("sha256").update(sql).digest("hex") };
});

async function main() {
    if (process.env.NODE_ENV === "production") throw new Error("Runner ini hanya untuk bootstrap database lokal non-production");
    if (!process.env.DB_NAME || protectedDatabases.has(process.env.DB_NAME.toLowerCase())) {
        throw new Error("Target database kosong/lokal tidak valid atau termasuk database yang dilindungi");
    }
    if (!["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST || "localhost")) {
        throw new Error("Runner bootstrap hanya menerima PostgreSQL lokal");
    }

    const client = await pool.connect();
    try {
        const target = await client.query("SELECT current_database() AS db,current_setting('is_superuser') AS privileged");
        if (target.rows[0].db !== process.env.DB_NAME || target.rows[0].privileged !== "off") {
            throw new Error("Koneksi migration harus menggunakan database lokal dan role non-superuser");
        }
        const baseline = await client.query(`SELECT
            to_regclass('public.schema_migrations') IS NOT NULL AS ledger,
            to_regclass('public.users') IS NOT NULL AS users,
            to_regclass('public.periods') IS NOT NULL AS periods,
            to_regclass('public.document_imports') IS NOT NULL AS document_imports,
            EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='token_version') AS migrated_001`);
        const state = baseline.rows[0];
        if (!state.ledger || !state.users || !state.periods) throw new Error("Schema baseline 000 tidak lengkap");

        await client.query("SELECT pg_advisory_lock(721902)");
        const applied = new Map((await client.query("SELECT version,filename,checksum FROM public.schema_migrations ORDER BY version")).rows.map((row) => [row.version, row]));
        const appliedVersions = [...applied.keys()].sort();
        if (appliedVersions.some((version, index) => version !== migrations[index]?.version)) {
            throw new Error("Ledger migration tidak berurutan; perlu pemeriksaan manual");
        }
        if (appliedVersions.length === migrations.length) {
            if (!state.document_imports || !state.migrated_001) throw new Error("Ledger tidak sesuai dengan struktur database");
            console.log(`Schema ${target.rows[0].db} sudah memakai migration 001–010; tidak ada perubahan`);
            return;
        }
        if (appliedVersions.length === 0 && (state.document_imports || state.migrated_001)) {
            throw new Error("Schema bukan baseline 000 yang bersih; migration dihentikan");
        }
        for (const item of migrations) {
            const previous = applied.get(item.version);
            if (previous) {
                if (previous.filename !== item.filename || previous.checksum.trim() !== item.checksum) {
                    throw new Error(`Checksum migration ${item.version} berbeda; perlu pemeriksaan manual`);
                }
                continue;
            }
            if ([...applied.keys()].some((version) => Number(version) > Number(item.version))) {
                throw new Error(`Urutan migration tidak konsisten pada ${item.version}`);
            }
            await client.query(item.sql);
            await client.query("BEGIN");
            try {
                await client.query("INSERT INTO public.schema_migrations(version,filename,checksum) VALUES($1,$2,$3)", [item.version, item.filename, item.checksum]);
                await client.query("COMMIT");
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            }
            applied.set(item.version, { filename: item.filename, checksum: item.checksum });
            console.log(`OK migration ${item.version}`);
        }
        const tableCount = await client.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
        await client.query("INSERT INTO public.roles(role_name) SELECT unnest($1::varchar[]) ON CONFLICT(role_name) DO NOTHING", [["super_admin", "rektor", "kepala_lpmi", "auditor", "dekan", "kaprodi", "kepala_unit"]]);
        console.log(`Migration selesai pada ${target.rows[0].db}; tabel=${tableCount.rows[0].count}; migration=${applied.size}`);
    } finally {
        try { await client.query("SELECT pg_advisory_unlock(721902)"); } catch {}
        client.release();
        await pool.end();
    }
}

main().catch((error) => {
    console.error("Migration dihentikan:", error.message);
    process.exitCode = 1;
});

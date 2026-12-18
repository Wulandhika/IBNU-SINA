const fs = require("node:fs");
const path = require("node:path");
const { pool, guard, run } = require("./qa");

run(async () => {
    const backup = process.env.SIMUTU_QA_BACKUP_PATH;
    if (!backup || !fs.existsSync(backup) || !path.resolve(backup).toLowerCase().startsWith("d:\\backup simutu\\")) throw new Error("Backup QA belum tersedia");
    if (process.env.SIMUTU_QA_BACKUP_VERIFIED !== "simutu_test") throw new Error("Verifikasi pg_restore --list harus lulus sebelum migration");
    await guard(pool);
    const tables = ["document_imports", "document_import_rows", "document_import_row_units", "document_import_events"];
    const beforeTables = await pool.query("SELECT name,to_regclass('public.'||name) IS NOT NULL AS present FROM unnest($1::text[]) AS name", [tables]);
    if (beforeTables.rows.some((row) => row.present)) throw new Error("Migration 010 sepertinya sudah diterapkan");
    const prior = await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    const countsBefore = new Map();
    for (const { tablename } of prior.rows) {
        const count = await pool.query(`SELECT count(*)::text AS n FROM public.${'"' + tablename.replaceAll('"', '""') + '"'}`);
        countsBefore.set(tablename, count.rows[0].n);
    }
    const client = await pool.connect();
    try {
        await guard(client);
        const sql = fs.readFileSync(path.join(__dirname, "..", "migrations", "010_document_imports.sql"), "utf8");
        await client.query(sql);
    } finally { client.release(); }
    await guard(pool);
    const expected = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name=ANY($1::text[]) ORDER BY table_name", [tables]);
    if (expected.rows.length !== tables.length) throw new Error("Tidak semua tabel migration terbuat");
    const changed = [];
    for (const [name, priorCount] of countsBefore) {
        const current = await pool.query(`SELECT count(*)::text AS n FROM public.${'"' + name.replaceAll('"', '""') + '"'}`);
        if (current.rows[0].n !== priorCount) changed.push(name);
    }
    if (changed.length) throw new Error("Jumlah baris tabel lama berubah: " + changed.join(","));
    const fk = await pool.query("SELECT count(*)::int AS n FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid WHERE r.relname=ANY($1::text[]) AND c.contype='f'", [tables]);
    if (fk.rows[0].n < 8) throw new Error("Relasi migration tidak lengkap");
    console.log(JSON.stringify({ database: "simutu_test", migration: "010_document_imports", new_tables: tables, old_table_rows_unchanged: true, archive_verified: true }));
});

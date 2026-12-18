const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const config = JSON.parse(fs.readFileSync(process.env.SIMUTU_QA_FILE, "utf8"));
const { pool, guard, run } = require("./qa");

run(async () => {
    const destination = process.env.SIMUTU_QA_BACKUP_PATH;
    if (!destination || path.extname(destination) !== ".backup" || !path.resolve(destination).toLowerCase().startsWith("d:\\backup simutu\\")) {
        throw new Error("Lokasi backup QA tidak diizinkan");
    }
    if (fs.existsSync(destination)) throw new Error("File backup sudah ada; pilih nama baru");
    await guard(pool);
    const state = await pool.query("SELECT current_database() AS database,current_setting('is_superuser') AS privileged");
    if (state.rows[0].database !== "simutu_test" || state.rows[0].privileged !== "off") throw new Error("Target backup bukan database QA non-superuser");
    const base = "C:\\Program Files\\PostgreSQL\\17\\bin";
    const dump = spawnSync(path.join(base, "pg_dump.exe"), ["-Fc", "--no-owner", "--no-acl", "-h", config.host, "-p", String(config.port), "-U", config.user, "-d", "simutu_test", "-f", destination], {
        env: { ...process.env, PGPASSWORD: config.password }, encoding: "utf8", timeout: 120000, windowsHide: true
    });
    if (dump.error || dump.status !== 0) throw new Error("pg_dump gagal: " + String(dump.stderr || dump.error?.message || "unknown").slice(0, 500));
    const stat = fs.statSync(destination);
    if (!stat.size) throw new Error("File backup kosong");
    console.log(JSON.stringify({ backup: destination, database: "simutu_test", bytes: stat.size, next_step: "Verifikasi arsip dengan pg_restore --list sebelum migration" }));
});

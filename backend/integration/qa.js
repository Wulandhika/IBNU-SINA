const fs = require("node:fs");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const config = JSON.parse(fs.readFileSync(process.env.SIMUTU_QA_FILE, "utf8"));
assert.equal(config.database, "simutu_test");
assert.match(config.user, /^simutu_qa_[a-f0-9]+$/);
assert.ok(["localhost", "127.0.0.1", "::1"].includes(config.host));
assert.ok(config.password && config.secret);
Object.assign(process.env, {
    DB_NAME: config.database,
    DB_USER: config.user,
    DB_HOST: config.host,
    DB_PASSWORD: config.password,
    DB_PORT: String(config.port),
    JWT_SECRET: config.secret,
    NODE_ENV: "test",
    PORT: "5001"
});
const pool = require("../config/database");
async function guard(db) {
    const result = await db.query(
        "SELECT current_database() db,current_user AS actor,current_setting('is_superuser') AS privileged"
    );
    const row = result.rows[0];
    assert.ok(row.db === "simutu_test" && row.actor === config.user && row.privileged === "off");
}
async function migrate(file, expectFailure = false) {
    assert.match(file, /^\d{3}_[a-z_]+(\.down)?$/);
    const sql = fs.readFileSync("migrations/" + file + ".sql", "utf8").replace(/^\uFEFF/, "");
    const db = await pool.connect();
    try {
        await guard(db);
        await db.query(sql);
        assert.ok(!expectFailure);
        console.log("OK", file);
    } catch (error) {
        await db.query("ROLLBACK");
        if (!expectFailure || error.code !== "P0001") throw error;
        console.log("Rollback diblokir sesuai harapan", file);
    } finally {
        db.release();
    }
}
async function write(sql, params) {
    const db = await pool.connect();
    try {
        await guard(db);
        return await db.query(sql, params);
    } finally {
        db.release();
    }
}
async function run(task) {
    try {
        await guard(pool);
        await task();
    } catch (e) {
        console.error(
            e.code || e.name,
            e.routine || "",
            e.constraint || "",
            e.position || "",
            e.stack
                ?.split("\n")
                .filter((l) => l.includes(" at "))
                .slice(0, 4)
                .join("\n")
        );
        process.exitCode = 1;
    } finally {
        require("./routeCoverage").report();
        await pool.end();
    }
}
module.exports = { pool, guard, write, migrate, run, assert, crypto };

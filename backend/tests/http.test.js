const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const crypto = require("node:crypto");
const bcrypt = require("bcrypt");
const pool = require("../config/database");
const { audit } = require("../services/accountChanges");

test("Audit hanya menyimpan atribut akun yang diizinkan", async () => {
    const db = {
        async query(sql, values) {
            assert.match(sql, /INSERT INTO activity_logs/);
            for (const row of values.slice(3))
                assert.deepEqual(Object.keys(row).sort(), [
                    "email",
                    "full_name",
                    "id",
                    "is_active",
                    "program_id",
                    "roles",
                    "unit_id"
                ]);
        }
    };
    const dummy = { id: "2", password_hash: true, token: true, password: true };
    await audit(db, { id: "1" }, "2", "reset", dummy, dummy);
});

test("HTTP dengan PostgreSQL tiruan", async (t) => {
    process.env.JWT_SECRET = crypto.randomBytes(64).toString("hex");
    const app = express();
    app.use(express.json());
    app.use("/api/auth", require("../routes/authRoutes"));
    app.use("/api", require("../routes/userRoutes"));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await require("node:events").once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/api";
    const password = crypto.randomBytes(24).toString("hex");
    const email = "dummy@example.invalid";
    const hash = await bcrypt.hash(password, 4);
    let version = -1;
    let role = "super_admin";
    let commits = 0;
    let logs = 0;
    const user = { id: "1", email, is_active: true };
    t.mock.method(pool, "query", async (sql, args) => {
        if (sql.includes("password_hash"))
            return { rows: [{ ...user, roles: [role], password_hash: hash, token_version: version }] };
        if (sql.includes("SELECT r.role_name")) return { rows: [{ role_name: role }] };
        if (sql.includes("WHERE id = $1"))
            return { rows: args[1] === version ? [{ ...user, roles: [role] }] : [] };
        if (sql.includes("count(*)")) return { rows: [{ total: "1" }] };
        if (sql.includes("LIMIT $2")) return { rows: [user] };
        throw Error("Query tidak terduga");
    });
    t.mock.method(pool, "connect", async () => ({
        async query(sql) {
            if (sql === "COMMIT") commits++;
            if (sql.includes("INSERT INTO activity_logs")) logs++;
            return { rowCount: 1, rows: [{ id: "2", roles: ["auditor"] }] };
        },
        release() {}
    }));
    let auth;
    async function request(path, status, method = "GET", body) {
        const headers = { "Content-Type": "application/json" };
        if (auth) headers.Authorization = "Bearer " + auth;
        const res = await fetch(url + path, { method, headers, body: JSON.stringify(body) });
        assert.equal(res.status, status, path);
        const json = await res.json();
        assert.ok(!JSON.stringify(json).includes("password_hash"));
        return json.data;
    }
    await request("/users", 401);
    auth = (await request("/auth/login", 200, "POST", { email, password })).token;
    await request("/auth/me", 200);
    await request("/users?limit=0", 400);
    await request("/users?search=dummy", 200);
    await request("/users/2/status", 503, "PATCH", { is_active: false });
    version = 0;
    await request("/auth/me", 401);
    auth = (await request("/auth/login", 200, "POST", { email, password })).token;
    role = "auditor";
    await request("/users/2/status", 403, "PATCH", { is_active: false });
    role = "super_admin";
    await request("/users/2/status", 400, "PATCH", { is_active: "true" });
    await request("/users/2/status", 200, "PATCH", { is_active: false });
    await request("/users/2", 200, "PUT", {
        full_name: "Simulasi",
        email,
        role: "auditor",
        unit_id: null,
        program_id: null
    });
    await request("/users/2/reset-password", 200, "PATCH", { password });
    assert.equal(commits, 3);
    assert.equal(logs, 3);
});

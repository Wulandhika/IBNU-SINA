const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const express = require("express");
const pool = require("../config/database");
const { assign } = require("../services/programUnitService");

function mockPool(t) {
    const state = {
        ready: true,
        role: "super_admin",
        faculty: "3",
        unit: null,
        logs: 0,
        writes: 0,
        calls: []
    };
    async function query(sql, args) {
        state.calls.push(sql.trim().split(/\s+/)[0]);
        const one = (row) => ({ rowCount: 1, rows: [row] });
        if (sql.includes("pg_constraint")) return one({ ready: state.ready });
        if (sql.includes("token_version")) return one({ id: "1", is_active: true, roles: [state.role] });
        if (sql.includes("SELECT r.role_name")) return one({ role_name: state.role });
        if (sql.includes("FROM public.study_programs"))
            return one({ program_id: "2", faculty_id: "3", unit_id: state.unit });
        if (sql.includes("FROM public.organizational_units"))
            return args[0] === "99" ? { rowCount: 0, rows: [] } : one({ faculty_id: state.faculty });
        if (sql.includes("UPDATE public.study_programs")) {
            if (state.duplicate) throw Object.assign(Error(), { constraint: "programs_unit_key" });
            state.writes++;
            return one({ program_id: "2", faculty_id: "3", unit_id: args[1] });
        }
        if (sql.includes("INSERT INTO activity_logs")) {
            if (state.failAudit) throw Error("audit");
            assert.equal(args[2].unit_id, null);
            assert.equal(args[3].unit_id, "4");
            state.logs++;
        }
        return { rows: [] };
    }
    t.mock.method(pool, "query", query);
    t.mock.method(pool, "connect", async () => ({
        query,
        release() {
            state.calls.push("release");
        }
    }));
    return state;
}

test("Pemetaan menolak kolom tambahan, ID salah dan fakultas berbeda", async (t) => {
    const state = mockPool(t);
    const actor = { id: "1", version: 0 };
    for (const body of [{ unit_id: 0 }, { unit_id: 4, faculty_id: 3 }, null])
        await assert.rejects(assign("2", body, actor), { status: 400 });
    assert.equal(state.calls.length, 0);
    state.faculty = "5";
    await assert.rejects(assign("2", { unit_id: "4" }, actor), { status: 409 });
    await assert.rejects(assign("2", { unit_id: "99" }, actor), { status: 404 });
    assert.equal(state.writes, 0);
});

test("Konflik unit dan kegagalan audit membatalkan transaksi", async (t) => {
    const state = mockPool(t);
    const run = () => assign("2", { unit_id: 4 }, { id: "1", version: 0 });
    state.duplicate = true;
    await assert.rejects(run(), { status: 409 });
    state.duplicate = false;
    state.failAudit = true;
    await assert.rejects(run(), /audit/);
    assert.equal(state.calls.filter((s) => s === "ROLLBACK").length, 2);
    assert.ok(!state.calls.includes("COMMIT"));
    assert.equal(state.calls.at(-1), "release");
});

test("HTTP pemetaan khusus admin, cek migrasi dan cegah penimpaan", async (t) => {
    const state = mockPool(t);
    const old = process.env.JWT_SECRET;
    process.env.JWT_SECRET = crypto.randomBytes(64).toString("hex");
    t.after(() => {
        if (old === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = old;
    });
    const app = express();
    app.use(express.json());
    app.use("/api", require("../routes/organizationRoutes"));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await require("node:events").once(server, "listening");
    const headers = { "Content-Type": "application/json" };
    async function check(status, unit) {
        const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/study-programs/2/unit", {
            headers,
            method: unit ? "PUT" : "GET",
            body: unit ? JSON.stringify({ unit_id: unit }) : undefined
        });
        assert.equal(res.status, status);
        return (await res.json()).data;
    }
    await check(401);
    headers.Authorization =
        "Bearer " + jwt.sign({ sub: "1", ver: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
    state.role = "auditor";
    await check(403);
    await check(403, "4");
    state.role = "super_admin";
    state.ready = false;
    await check(503);
    await check(503, "4");
    assert.equal(state.writes, 0);
    state.ready = true;
    assert.equal((await check(200)).unit_id, null);
    assert.equal((await check(200, "4")).unit_id, "4");
    state.unit = "4";
    await check(200, "4");
    await check(409, "5");
    assert.equal(state.writes, 1);
    assert.equal(state.logs, 1);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const express = require("express");
const pool = require("../config/database");
const { resources, parseBody, save } = require("../services/organizationService");

const unit = { unit_code: "SIM-U", unit_name: "Unit Simulasi", unit_type: "simulasi" };
const faculty = { faculty_code: "SIM-F", faculty_name: "Fakultas Simulasi" };
const program = { program_code: "SIM-P", program_name: "Prodi Simulasi", faculty_id: "1" };

test("Validasi master organisasi dan kolom tak diizinkan", () => {
    assert.deepEqual(parseBody(resources.units, unit), ["SIM-U", "Unit Simulasi", "simulasi", null, null]);
    assert.throws(() => parseBody(resources.faculties, { ...faculty, id: 2 }));
    assert.throws(() => parseBody(resources.units, { ...unit, unit_name: " " }));
    assert.throws(() => parseBody(resources["study-programs"], { ...program, faculty_id: null }));
    assert.throws(() => parseBody(resources.units, { ...unit, parent_id: "-1" }));
});

function mockDatabase(t) {
    const state = { statements: [], cycle: false, failAudit: false, code: null };
    const query = async (sql, args) => {
        state.statements.push(sql);
        if (sql.includes("WITH RECURSIVE"))
            return { rows: [{ total: "1", cycle: state.cycle, rooted: true }] };
        if (sql.includes("INSERT INTO activity_logs") && state.failAudit) throw Error("audit");
        if (sql.includes("RETURNING") && state.code) throw Object.assign(Error(), { code: state.code });
        if (sql.includes("SELECT r.role_name")) return { rows: [{ role_name: state.role }] };
        if (sql.includes("token_version") && !sql.includes("FOR UPDATE"))
            return { rows: [{ id: "1", is_active: true, roles: [state.role] }] };
        if (sql.includes("WHERE id=$1") && args[0] === "999") return { rows: [] };
        return { rowCount: 1, rows: [{ id: "1", matched_count: "1" }] };
    };
    t.mock.method(pool, "query", query);
    t.mock.method(pool, "connect", async () => ({
        query,
        release() {
            state.statements.push("release");
        }
    }));
    return state;
}

test("Siklus hierarki membatalkan transaksi sebelum UPDATE", async (t) => {
    const state = mockDatabase(t);
    state.cycle = true;
    await assert.rejects(save(resources.units, { id: "1", version: 0 }, { ...unit, parent_id: "2" }, "1"), {
        status: 409
    });
    assert.deepEqual(state.statements.slice(-2), ["ROLLBACK", "release"]);
    assert.ok(!state.statements.some((sql) => sql.startsWith("UPDATE")));
});

test("Gagal mencatat audit membatalkan perubahan", async (t) => {
    const state = mockDatabase(t);
    state.failAudit = true;
    await assert.rejects(save(resources.faculties, { id: "1", version: 0 }, faculty), /audit/);
    assert.deepEqual(state.statements.slice(-2), ["ROLLBACK", "release"]);
    assert.ok(!state.statements.includes("COMMIT"));
});

test("HTTP 12 endpoint master dengan database tiruan", async (t) => {
    const state = mockDatabase(t);
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = crypto.randomBytes(64).toString("hex");
    t.after(() => {
        if (original === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = original;
    });
    const app = express();
    app.use(express.json());
    app.use("/api", require("../routes/organizationRoutes"));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await require("node:events").once(server, "listening");
    const headers = { "Content-Type": "application/json" };
    async function check(method, path, status, body) {
        const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
            method,
            headers,
            body: JSON.stringify(body)
        });
        assert.equal(response.status, status, method + " " + path);
        assert.equal((await response.json()).success, status < 300);
    }
    await check("GET", "units", 401);
    headers.Authorization =
        "Bearer " + jwt.sign({ sub: "1", ver: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
    for (const [path, body] of Object.entries({
        faculties: faculty,
        "study-programs": program,
        units: unit
    })) {
        state.role = "auditor";
        await check("POST", path, 403, body);
        await check("GET", path, 403);
        state.role = "super_admin";
        await check("GET", path + "?search=sim&limit=10", 200);
        await check("GET", path + "/1", 200);
        await check("GET", path + "/999", 404);
        await check("POST", path, 201, body);
        await check("PUT", path + "/1", 200, body);
    }
    assert.equal(state.statements.filter((s) => s === "COMMIT").length, 6);
    await check("GET", "units?limit=101", 400);
    await check("GET", "study-programs?faculty_id=0", 400);
    await check("POST", "units", 400, { ...unit, role: "auditor" });
    state.code = "23505";
    await check("POST", "faculties", 409, faculty);
    state.code = "23503";
    await check("POST", "study-programs", 400, program);
});

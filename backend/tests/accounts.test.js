const test = require("node:test");
const assert = require("node:assert/strict");
const { validId, validate, change } = require("../services/accountChanges");
const pool = require("../config/database");
const jwt = require("jsonwebtoken");
const { authenticate } = require("../middleware/authMiddleware");
const crypto = require("node:crypto");

test("ID BIGINT positif", () => {
    assert.ok(validId("9223372036854775807"));
    for (const id of [0, -1, "01", "9223372036854775808", {}, Number.MAX_VALUE]) assert.ok(!validId(id));
});
test("Validasi perubahan akun", () => {
    validate("status", { is_active: false });
    assert.throws(() => validate("status", { is_active: "false" }));
    assert.throws(() => validate("status", { is_active: true, role: "auditor" }));
    assert.throws(() => validate("reset", { password: " ".repeat(12) }));
    assert.throws(() => validate("reset", { password: "x".repeat(73) }));
});
test("Admin terakhir dilindungi dengan rollback", async (t) => {
    const calls = [];
    t.mock.method(pool, "connect", async () => ({
        async query(sql) {
            calls.push(sql);
            return { rows: [{ id: "1", roles: ["super_admin"] }], rowCount: sql.includes("LIMIT 1") ? 0 : 1 };
        },
        release() {
            calls.push("release");
        }
    }));
    await assert.rejects(change({ id: "1", version: 0 }, "1", "status", { is_active: false }), {
        status: 409
    });
    assert.deepEqual(calls.slice(-2), ["ROLLBACK", "release"]);
    assert.ok(!calls.includes("COMMIT"));
});
test("Sesi lama tetap ditolak setelah aktivasi ulang", async (t) => {
    process.env.JWT_SECRET = crypto.randomBytes(64).toString("hex");
    t.mock.method(pool, "query", async (sql, params) => {
        assert.ok(sql.includes("token_version") && sql.includes("= $2"));
        return { rows: params[1] === 2 ? [{ id: "1", is_active: true }] : [] };
    });
    const token = jwt.sign({ sub: "1", ver: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const res = {
        status(code) {
            this.code = code;
            return this;
        },
        json() {}
    };
    await authenticate({ headers: { authorization: "Bearer " + token } }, res, () => assert.fail());
    assert.equal(res.code, 401);
});

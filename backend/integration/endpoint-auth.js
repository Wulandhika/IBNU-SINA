const { pool, guard, run, assert } = require("./qa");
const coverage = require("./routeCoverage");
const fixtures = require("../tests/fixtures/documentFixtures");
const app = require("../server");

const publicRead = (method, path) => method === "GET" && (path === "/" || path === "/health" || path.startsWith("/public/"));

run(async () => {
    await guard(pool);
    const tables = (await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map((row) => row.tablename);
    const before = new Map();
    for (const table of tables) {
        const result = await pool.query(`SELECT count(*)::text AS n FROM public."${table.replaceAll('"', '""')}"`);
        before.set(table, result.rows[0].n);
    }

    const server = app.listen(0, "127.0.0.1");
    await require("node:events").once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    let failed = 0;
    try {
        for (const entry of coverage.entries) {
            const pathname = entry.path.replace(/:([^/]+)/g, "1");
            const url = origin + (pathname === "/" ? "/" : "/api" + pathname);
            const headers = {};
            let body;
            if (entry.method === "POST" || entry.method === "PUT" || entry.method === "PATCH") {
                if (entry.path === "/document-imports" && entry.method === "POST") {
                    const form = new FormData();
                    const file = fixtures.makeDocx([], { standard_code: "AUTH-SIM", standard_name: "SIMULASI", standard_statement: "SIMULASI", indicator_name: "SIMULASI", target_value: "1", unit_names: "SIMULASI" });
                    form.set("period_id", "1");
                    form.set("document_title", "SIMULASI auth check");
                    form.set("document_category", "simulasi");
                    form.set("file", new Blob([file], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), "auth-check.docx");
                    body = form;
                } else {
                    headers["Content-Type"] = "application/json";
                    body = JSON.stringify(entry.path === "/auth/login" ? { email: "no-account@example.invalid", password: "invalid-password" } : {});
                }
            }
            const response = await fetch(url, { method: entry.method, headers, body });
            coverage.record(entry.method, url, response.status);
            const expected = publicRead(entry.method, entry.path) ? 200 : 401;
            if (response.status !== expected) {
                failed++;
                console.error("AUTH CHECK", entry.method, entry.path, response.status, "expected", expected);
            }
        }
        const after = new Map();
        for (const table of tables) {
            const result = await pool.query(`SELECT count(*)::text AS n FROM public."${table.replaceAll('"', '""')}"`);
            after.set(table, result.rows[0].n);
        }
        assert.deepEqual(after, before, "Endpoint auth sweep tidak boleh mengubah baris database");
        assert.equal(failed, 0, `${failed} dari ${coverage.entries.length} route gagal pada auth sweep`);
        console.log(`OK unauthenticated HTTP sweep ${coverage.entries.length}/${coverage.entries.length}; row count seluruh tabel tetap`);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

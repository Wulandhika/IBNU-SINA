const { pool, guard, write, run, assert, crypto } = require("./qa");
const app = require("../server");
const bcrypt = require("bcrypt");
const fixtures = require("../tests/fixtures/documentFixtures");

const tag = crypto.randomBytes(6).toString("hex");
const secret = () => crypto.randomBytes(24).toString("hex");
let server;
let root;
let base;

async function request(path, { method = "GET", body, token = root, status = 200 } = {}) {
    const headers = {};
    let payload = body;
    if (token) headers.Authorization = "Bearer " + token;
    if (body && !(body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(body);
    }
    const response = await fetch(base + path, { method, headers, body: payload });
    require("./routeCoverage").record(method, base + path, response.status);
    const data = await response.json();
    if (response.status !== status) console.error("HTTP check", method, path, "expected", status, "received", response.status, "message", data.message);
    assert.equal(response.status, status, method + " " + path + " expected " + status + " got " + response.status);
    return data.data;
}

async function uploadDocx(code, unitNames, indicatorCode = "DPI" + tag.toUpperCase(), token = root) {
    const buffer = fixtures.makeDocx([], {
        standard_code: code,
        standard_name: "Standar Simulasi " + tag,
        standard_statement: "Pernyataan simulasi untuk uji document processing",
        indicator_code: indicatorCode,
        indicator_name: "Indikator simulasi " + tag,
        target_value: "100%",
        unit_names: unitNames
    });
    const form = new FormData();
    form.set("period_id", periodId);
    form.set("document_title", "Dokumen Simulasi " + tag);
    form.set("document_category", "standar mutu");
    form.set("file", new Blob([buffer], { type: fixtures.file("x.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer).mimetype }), code + ".docx");
    return { buffer, preview: await request("/document-imports", { method: "POST", body: form, status: 201 }) };
}

let periodId;

async function main() {
    await guard(pool);
    server = app.listen(0, "127.0.0.1");
    await require("node:events").once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port + "/api";

    const email = "doc-import-" + tag + "@example.invalid";
    const password = secret();
    await write("INSERT INTO roles(role_name) VALUES('super_admin') ON CONFLICT DO NOTHING");
    const user = await write(`WITH added AS (INSERT INTO users(full_name,email,password_hash) VALUES($1,$2,$3) RETURNING id)
        INSERT INTO user_roles(user_id,role_id) SELECT added.id,r.id FROM added JOIN roles r ON r.role_name='super_admin' RETURNING user_id`,
    ["QA Document Import " + tag, email, await bcrypt.hash(password, 10)]);
    const login = await request("/auth/login", { method: "POST", token: null, body: { email, password } });
    root = login.token;
    periodId = String((await request("/periods/active")).id);

    const pdf = fixtures.makePdf([["PDF-SIM-" + tag, "SIMULASI Standar PDF", "SIMULASI Indikator PDF", "75%", "SIMULASI Unit PDF"]]);
    const pdfForm = new FormData();
    pdfForm.set("period_id", periodId);
    pdfForm.set("document_title", "Fixture PDF SIMULASI " + tag);
    pdfForm.set("document_category", "simulasi");
    pdfForm.set("file", new Blob([pdf], { type: "application/pdf" }), "fixture-simulasi-" + tag + ".pdf");
    const pdfPreview = await request("/document-imports", { method: "POST", body: pdfForm, status: 201 });
    assert.equal(pdfPreview.file_format, "pdf");
    assert.ok(pdfPreview.raw_text.includes("Penetapan Simulasi"));
    assert.equal(pdfPreview.can_confirm, false);
    assert.ok((await request("/document-imports?period_id=" + periodId)).some((item) => String(item.id) === String(pdfPreview.id)));
    await request("/document-imports/" + pdfPreview.id + "/cancel", { method: "POST" });

    const unitA = await request("/units", { method: "POST", body: { unit_code: "DPA" + tag, unit_name: "QA Document Unit A " + tag, unit_type: "simulasi" }, status: 201 });
    const unitB = await request("/units", { method: "POST", body: { unit_code: "DPB" + tag, unit_name: "QA Document Unit B " + tag, unit_type: "simulasi" }, status: 201 });
    const code = "DPS" + tag.toUpperCase();
    const { buffer, preview } = await uploadDocx(code, "Unit yang belum dipetakan A; Unit yang belum dipetakan B");
    assert.equal(preview.file_format, "docx");
    assert.equal(preview.rows.length, 1);
    assert.equal(preview.rows[0].units[0].status, "unmatched");
    assert.equal(preview.rows[0].target_value, "100%");
    assert.equal(preview.rows[0].indicator_code, "DPI" + tag.toUpperCase());
    assert.equal(preview.can_confirm, false);

    const corrected = await request("/document-imports/" + preview.id + "/rows", { method: "PATCH", body: { rows: [{ id: preview.rows[0].id, unit_ids: [String(unitA.id), String(unitB.id)] }] } });
    assert.equal(corrected.rows[0].status, "ready");
    assert.equal(corrected.rows[0].units.length, 2);
    assert.equal(corrected.can_confirm, true);
    const confirmations = await Promise.all([
        request("/document-imports/" + preview.id + "/confirm", { method: "POST" }),
        request("/document-imports/" + preview.id + "/confirm", { method: "POST" })
    ]);
    assert.ok(confirmations.every((result) => result.status === "confirmed"));
    assert.equal(confirmations.filter((result) => result.already_confirmed === false).length, 1);
    assert.equal(confirmations.filter((result) => result.already_confirmed === true).length, 1);
    assert.ok(confirmations.every((result) => result.result.length === 2));
    const matrixA = await request("/standard-assignments?period_id=" + periodId + "&unit_id=" + unitA.id);
    const matrixB = await request("/standard-assignments?period_id=" + periodId + "&unit_id=" + unitB.id);
    assert.ok(matrixA.some((row) => row.standard_code === code));
    assert.ok(matrixB.some((row) => row.standard_code === code));
    assert.ok(matrixA.some((row) => row.standard_code === code && Number(row.target_value) === 100 && row.measurement_unit === "%"));
    const idsA = matrixA.filter((row) => row.standard_code === code).map((row) => row.indicator_id);
    const idsB = matrixB.filter((row) => row.standard_code === code).map((row) => row.indicator_id);
    assert.deepEqual(idsA, idsB);
    const persistedImport = await request("/document-imports/" + preview.id);
    assert.ok(persistedImport.events.some((event) => event.action === "confirmed"));

    const unitPassword = secret();
    const unitUser = await request("/users", { method: "POST", body: { full_name: "QA Kepala Unit " + tag, email: "unit-" + tag + "@example.invalid", password: unitPassword, role: "kepala_unit", unit_id: String(unitA.id), program_id: null }, status: 201 });
    const position = await request("/positions", { method: "POST", body: { title: "Kepala Unit QA " + tag, role: "kepala_unit", unit_id: String(unitA.id) }, status: 201 });
    await request("/positions/" + position.id + "/terms", { method: "POST", body: { user_id: String(unitUser.id), ends_on: null, previous_term_id: null }, status: 201 });
    const unitToken = (await request("/auth/login", { method: "POST", token: null, body: { email: "unit-" + tag + "@example.invalid", password: unitPassword } })).token;
    const unitTargets = await request("/targets?period_id=" + periodId, { token: unitToken });
    assert.ok(unitTargets.some((row) => row.standard_code === code && String(row.unit_id) === String(unitA.id)));
    assert.ok(!unitTargets.some((row) => row.standard_code === code && String(row.unit_id) === String(unitB.id)));

    const noToken = await request("/document-imports", { method: "GET", token: null, status: 401 });
    assert.equal(noToken, undefined);
    const duplicateForm = new FormData();
    duplicateForm.set("period_id", periodId);
    duplicateForm.set("document_title", "Duplikasi");
    duplicateForm.set("document_category", "standar mutu");
    duplicateForm.set("file", new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), code + ".docx");
    await request("/document-imports", { method: "POST", body: duplicateForm, status: 409 });

    const xlsxCode = "DPX" + tag.toUpperCase();
    const xlsxIndicatorCode = "DPIX" + tag.toUpperCase();
    const xlsx = await fixtures.makeXlsx({ standard_code: xlsxCode, standard_name: "SIMULASI Standar Excel " + tag, indicator_name: "SIMULASI Indikator Excel " + tag, unit_names: "Belum dipetakan" });
    const xlsxForm = new FormData();
    xlsxForm.set("period_id", periodId);
    xlsxForm.set("document_title", "Fixture Excel SIMULASI " + tag);
    xlsxForm.set("document_category", "standar mutu");
    xlsxForm.set("file", new Blob([xlsx], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "fixture-simulasi-" + tag + ".xlsx");
    const textPreview = await request("/document-imports", { method: "POST", body: xlsxForm, status: 201 });
    assert.equal(textPreview.file_format, "xlsx");
    assert.ok(textPreview.confirmation_issues.some((issue) => issue.code === "target_requires_numeric_review"));
    assert.equal(textPreview.can_confirm, false);
    const formulaRow = textPreview.rows.find((row) => row.indicator_name.includes("Formula ignored"));
    assert.ok(formulaRow);
    const afterRemoval = await request("/document-imports/" + textPreview.id + "/rows/" + formulaRow.id, { method: "DELETE" });
    assert.equal(afterRemoval.rows.length, 2);
    assert.ok(afterRemoval.events.some((event) => event.details.removed_row_id === formulaRow.id));
    const textRow = afterRemoval.rows.find((row) => row.target_value_text === "minimal 80%");
    assert.ok(textRow);
    const numericRow = afterRemoval.rows.find((row) => row.target_value_text === "100");
    assert.ok(numericRow);
    const textRemoved = await request("/document-imports/" + textPreview.id + "/rows/" + textRow.id, { method: "DELETE" });
    assert.equal(textRemoved.rows.length, 1);
    assert.ok(textRemoved.events.some((event) => event.details.removed_row_id === textRow.id));
    const xlsxCorrection = await request("/document-imports/" + textPreview.id + "/rows", { method: "PATCH", body: { rows: [{ id: numericRow.id, standard_statement: "SIMULASI koreksi manual fixture; bukan isi dokumen resmi", indicator_code: xlsxIndicatorCode, unit_ids: [String(unitA.id)] }] } });
    assert.equal(xlsxCorrection.rows[0].status, "ready");
    assert.equal(xlsxCorrection.can_confirm, true);
    const xlsxConfirmed = await request("/document-imports/" + textPreview.id + "/confirm", { method: "POST" });
    assert.equal(xlsxConfirmed.status, "confirmed");
    assert.equal(xlsxConfirmed.result.length, 1);
    const xlsxMatrix = await request("/standard-assignments?period_id=" + periodId + "&unit_id=" + unitA.id);
    const xlsxAssignment = xlsxMatrix.find((row) => row.standard_code === xlsxCode);
    assert.ok(xlsxAssignment);
    assert.equal(Number(xlsxAssignment.target_value), 100);
    const pelaksanaanTargets = await request("/targets?period_id=" + periodId, { token: unitToken });
    const xlsxTarget = pelaksanaanTargets.find((row) => row.standard_code === xlsxCode && String(row.unit_id) === String(unitA.id));
    assert.ok(xlsxTarget);
    const implementation = await request("/implementations", { method: "POST", token: unitToken, status: 201, body: {
        assignment_id: String(xlsxAssignment.id),
        description: "SIMULASI laporan Pelaksanaan dari fixture Excel",
        realizations: [{ indicator_id: String(xlsxTarget.indicator_id), realization_value: 75 }]
    } });
    assert.ok(implementation.id);
    const implementationList = await request("/implementations?period_id=" + periodId, { token: unitToken });
    assert.ok(implementationList.some((row) => String(row.id) === String(implementation.id)));

    const atomicCode = "DPT" + tag.toUpperCase();
    const atomic = await uploadDocx(atomicCode, "Belum dipetakan", "DPI" + tag.toUpperCase());
    const atomicRow = atomic.preview.rows[0];
    const atomicCorrection = await request("/document-imports/" + atomic.preview.id + "/rows", { method: "PATCH", body: { rows: [{ id: atomicRow.id, unit_ids: [String(unitA.id)] }] } });
    assert.equal(atomicCorrection.can_confirm, true);
    await request("/document-imports/" + atomic.preview.id + "/confirm", { method: "POST", status: 409 });
    const persistedAfterRollback = await pool.query("SELECT EXISTS(SELECT FROM quality_standards WHERE standard_code=$1) AS exists", [atomicCode]);
    assert.equal(persistedAfterRollback.rows[0].exists, false);
    await request("/document-imports/" + atomic.preview.id + "/cancel", { method: "POST" });

    const otherUser = await request("/users", { method: "POST", body: { full_name: "QA Auditor " + tag, email: "aud-" + tag + "@example.invalid", password: secret(), role: "auditor", unit_id: null, program_id: null }, status: 201 });
    const auditPassword = secret();
    await write("UPDATE users SET password_hash=$2 WHERE id=$1", [otherUser.id, await bcrypt.hash(auditPassword, 10)]);
    const auditorToken = (await request("/auth/login", { method: "POST", token: null, body: { email: "aud-" + tag + "@example.invalid", password: auditPassword } })).token;
    await request("/document-imports", { method: "GET", token: auditorToken, status: 403 });

    await require("./qa").migrate("010_document_imports.down", true);

    console.log("OK synthetic DOCX/PDF/XLSX upload and preview, correction/removal, multi-unit, percent mapping, concurrent idempotent confirmation, Pelaksanaan visibility, unit scope, audit, text-target guard, duplicate hash, rollback atomicity, history protection and role authorization");
}

run(async () => {
    try { await main(); }
    finally { if (server) await new Promise((resolve) => server.close(resolve)); }
});

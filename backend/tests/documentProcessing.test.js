const test = require("node:test");
const assert = require("node:assert/strict");
const { detectDocument } = require("../services/documentProcessing/validate");
const { extract } = require("../services/documentProcessing/extract");
const { mapRows, matchUnits } = require("../services/documentProcessing/mapping");
const { parseTarget } = require("../services/documentImports");
const fixtures = require("./fixtures/documentFixtures");

const MIME = {
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pdf: "application/pdf"
};

test("DOCX: membaca tabel, heading/paragraf, dan asal baris tanpa menggabungkan kolom", async () => {
    const buffer = fixtures.makeDocx([
        "Kode: SIM-STD-P",
        "Standar: Standar Penelitian",
        "Pernyataan Standar: Penelitian dilaksanakan sesuai mutu",
        "Indikator: Penelitian ditinjau",
        "Target: 2",
        "Unit Penanggung Jawab: LPMI"
    ]);
    const detected = detectDocument(fixtures.file("simulasi.docx", MIME.docx, buffer));
    const extracted = await extract(buffer, detected);
    const mapped = mapRows(extracted);
    assert.equal(extracted.tables.length, 1);
    assert.ok(extracted.rawText.includes("Standar Penelitian"));
    assert.equal(mapped.rows.length, 2);
    assert.equal(mapped.rows[0].standard_code, "SIM-STD-01");
    assert.equal(mapped.rows[0].indicator_code, "SIM-IND-01");
    assert.equal(mapped.rows[0].target_value, "100");
    assert.equal(mapped.rows[1].standard_code, "SIM-STD-P");
    assert.equal(mapped.rows[1].standard_statement, "Penelitian dilaksanakan sesuai mutu");
    assert.equal(mapped.rows[1].indicator_name, "Penelitian ditinjau");
    assert.equal(mapped.rows[1].source.type, "paragraph");
});

test("PDF: ekstraksi teks dan nomor halaman; scan tanpa text layer meminta OCR", async () => {
    const buffer = fixtures.makePdf();
    const extracted = await extract(buffer, detectDocument(fixtures.file("simulasi.pdf", MIME.pdf, buffer)));
    const mapped = mapRows(extracted);
    assert.ok(extracted.rawText.includes("SIM-STD-01"));
    assert.equal(mapped.rows.length, 1);
    assert.equal(mapped.rows[0].target_value, "100");
    assert.equal(mapped.rows[0].source.page, 1);

    const scan = fixtures.makePdf([], true);
    const scanned = await extract(scan, detectDocument(fixtures.file("scan.pdf", MIME.pdf, scan)));
    assert.equal(scanned.rawText, "");
    assert.equal(scanned.warnings[0].code, "ocr_required");
});

test("XLSX: header bervariasi, baris kosong, target tekstual dan formula tidak dieksekusi", async () => {
    const buffer = await fixtures.makeXlsx();
    const extracted = await extract(buffer, detectDocument(fixtures.file("simulasi.xlsx", MIME.xlsx, buffer)));
    const mapped = mapRows(extracted);
    assert.equal(mapped.rows.length, 3);
    assert.equal(mapped.rows[0].standard_code, "SIM-STD-01");
    assert.equal(mapped.rows[0].target_value, "100");
    assert.equal(mapped.rows[1].target_value, "minimal 80%");
    assert.equal(mapped.rows[2].target_value, "");
    assert.ok(extracted.warnings.some((warning) => warning.code === "formula_ignored"));
});

test("unit cocok hanya pada nama exact; nama tidak dikenal dan ambigu tidak ditebak", () => {
    const result = matchUnits(["Fakultas Teknik", "Unit A", "Unit B"], [
        { id: "1", unit_name: "Fakultas Teknik" },
        { id: "2", unit_name: "Unit A" },
        { id: "3", unit_name: "Unit A" }
    ]);
    assert.equal(result[0].status, "matched");
    assert.equal(result[1].status, "ambiguous");
    assert.equal(result[2].status, "unmatched");
});

test("baris indikator dan unit duplikat ditandai untuk dikoreksi", () => {
    const headers = ["Kode Standar", "Nama Standar", "Pernyataan Standar", "Indikator", "Target", "Unit Penanggung Jawab"];
    const record = ["SIM-01", "Standar Simulasi", "Pernyataan", "Indikator A", "100", "Unit A"];
    const mapped = mapRows({ tables: [{ source: "worksheet", name: "Penetapan", rows: [
        { row: 1, values: headers }, { row: 2, values: record }, { row: 3, values: record }
    ] }], warnings: [] });
    assert.equal(mapped.rows.length, 2);
    assert.equal(mapped.rows[1].status, "needs_review");
    assert.ok(mapped.rows[1].issues.some((issue) => issue.code === "duplicate_row"));
});

test("validasi menolak file kosong, format lama, ekstensi palsu, ZIP rusak, dan file terlampau besar", () => {
    assert.throws(() => detectDocument(fixtures.file("empty.pdf", MIME.pdf, Buffer.alloc(0))), /kosong/);
    assert.throws(() => detectDocument(fixtures.file("legacy.doc", "application/msword", Buffer.from("word"))), /[Kk]onversi/);
    assert.throws(() => detectDocument(fixtures.file("fake.pdf", MIME.pdf, Buffer.from("not pdf"))), /bukan PDF/);
    assert.throws(() => detectDocument(fixtures.file("bad.docx", MIME.docx, Buffer.from("broken zip"))), /rusak/);
    assert.throws(() => detectDocument({ ...fixtures.file("large.pdf", MIME.pdf, Buffer.from("%PDF-")), size: 11 * 1024 * 1024 }), /maksimum 10 MB/);
    assert.throws(() => detectDocument(fixtures.file("script.exe", "application/octet-stream", Buffer.from("MZ"))), /tidak didukung/);
});

test("target campuran dan dokumen pendukung tidak menghasilkan data standar palsu", () => {
    const mapped = mapRows({ tables: [{ source: "worksheet", name: "Kebijakan", rows: [{ row: 1, values: ["Pendahuluan", "isi kebijakan"] }] }], warnings: [] });
    assert.equal(mapped.rows.length, 0);
    assert.equal(mapped.status, "needs_review");
    assert.ok(mapped.warnings.some((warning) => warning.code === "no_structured_rows"));
    assert.deepEqual(parseTarget("100%"), { value: "100", measurement_unit: "%", display: "100%" });
    assert.deepEqual(parseTarget("30 hari"), { value: "30", measurement_unit: "hari", display: "30 hari" });
    assert.equal(parseTarget("minimal 80%"), null);
    assert.equal(parseTarget("80-100%"), null);
});

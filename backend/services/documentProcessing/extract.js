const ExcelJS = require("exceljs");
const mammoth = require("mammoth");
const { LIMITS, fail } = require("./validate");

function decodeHtml(value) {
    return value
        .replace(/<br\s*\/?\s*>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/[\t\r\n ]+/g, " ").trim();
}

function parseDocxHtml(html) {
    const tables = [];
    for (const match of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
        const rows = [];
        for (const row of match[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const cells = [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => decodeHtml(cell[1]));
            if (cells.some(Boolean)) rows.push(cells);
        }
        if (rows.length) tables.push({ source: "table", rows: rows.map((values, index) => ({ row: index + 1, values })) });
    }
    const paragraphs = [...html.matchAll(/<(?:h[1-6]|p)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|p)>/gi)]
        .map((match) => decodeHtml(match[1])).filter(Boolean);
    const rawText = paragraphs.join("\n").slice(0, LIMITS.textChars);
    if (!rawText.trim()) fail("Teks DOCX tidak dapat dibaca");
    return { rawText, tables, paragraphs, pages: [], metadata: { title: paragraphs[0] || null }, warnings: [] };
}

function excelCellText(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "object") {
        if (Array.isArray(value.richText)) return value.richText.map((part) => part.text || "").join("").trim();
        if (value.formula || value.sharedFormula) return "";
        if (value.text !== undefined) return String(value.text).trim();
        if (value.result !== undefined && value.result !== null) return String(value.result).trim();
    }
    return String(value).trim();
}

async function parseXlsx(buffer) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer, { ignoreNodes: ["dataValidations", "conditionalFormatting", "extLst"] });
    const tables = [];
    const warnings = [];
    let totalCells = 0;
    for (const sheet of workbook.worksheets) {
        if (sheet.rowCount > LIMITS.rowsPerSheet || sheet.columnCount > 200) fail("Worksheet melebihi batas baris atau kolom");
        totalCells += sheet.rowCount * sheet.columnCount;
        if (totalCells > LIMITS.cellsPerSheet) fail("Jumlah cell spreadsheet melebihi batas");
        const rows = [];
        for (let r = 1; r <= sheet.rowCount; r++) {
            const row = sheet.getRow(r);
            const values = [];
            for (let c = 1; c <= sheet.columnCount; c++) {
                const cell = row.getCell(c);
                if (cell.type === ExcelJS.ValueType.Formula || cell.type === ExcelJS.ValueType.SharedFormula) {
                    values.push("");
                    if (!warnings.some((warning) => warning.code === "formula_ignored")) warnings.push({ code: "formula_ignored", message: "Cell formula tidak dijalankan; periksa nilai secara manual", source: sheet.name + "!" + cell.address });
                } else values.push(excelCellText(cell.value));
            }
            if (values.some(Boolean)) rows.push({ row: r, values });
        }
        if (rows.length) tables.push({ source: "worksheet", name: sheet.name, rows });
    }
    const rawText = tables.flatMap((table) => table.rows.map((row) => row.values.join(" | "))).join("\n").slice(0, LIMITS.textChars);
    if (!rawText.trim()) fail("Tidak ada isi yang dapat dibaca pada workbook");
    return { rawText, tables, pages: [], metadata: { title: null }, warnings };
}

async function parseDocx(buffer) {
    const result = await mammoth.convertToHtml({ buffer }, {
        includeEmbeddedStyleMap: false,
        externalFileAccess: false,
        convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" }))
    });
    const parsed = parseDocxHtml(result.value);
    if (result.messages.length) parsed.warnings.push(...result.messages.slice(0, 20).map((item) => ({ code: "docx_parser", message: String(item.message).slice(0, 300) })));
    return parsed;
}

async function parsePdf(buffer) {
    const { Worker } = require("node:worker_threads");
    const path = require("node:path");
    const worker = new Worker(path.join(__dirname, "pdfWorker.js"), {
        workerData: Uint8Array.from(buffer),
        resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 }
    });
    const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            worker.terminate();
            const error = new Error("Ekstraksi PDF melewati batas waktu 15 detik");
            error.status = 422;
            reject(error);
        }, 15000);
        timer.unref();
        worker.once("message", (message) => {
            clearTimeout(timer);
            if (message.error) {
                const error = new Error(message.error);
                error.status = message.status;
                reject(error);
            } else resolve(message.pages);
        });
        worker.once("error", (error) => { clearTimeout(timer); reject(Object.assign(new Error("PDF tidak dapat dibaca"), { status: 422, cause: error })); });
        worker.once("exit", (code) => {
            clearTimeout(timer);
            if (code !== 0) reject(Object.assign(new Error("Proses PDF berhenti sebelum selesai"), { status: 422 }));
        });
    });
    const pages = result || [];
    const rawText = pages.map((page) => page.text).join("\n\n").slice(0, LIMITS.textChars);
    const warnings = [];
    if (!rawText.trim()) return { rawText: "", tables: [], pages, metadata: {}, warnings: [{ code: "ocr_required", message: "PDF tidak memiliki text layer yang dapat dibaca; OCR belum tersedia", status: "needs_ocr" }] };
    if (pages.some((page) => page.rows.some((row) => row.values.length > 1))) warnings.push({ code: "pdf_table_heuristic", message: "Kolom PDF direkonstruksi berdasarkan jarak posisi; periksa tabel pada pratinjau" });
    return { rawText, tables: pages.map((page) => ({ source: "page", name: "Halaman " + page.page, rows: page.rows.map((row) => ({ row: row.y, values: row.values })) })), pages, metadata: {}, warnings };
}

async function parseIsolated(buffer, detected) {
    const { Worker } = require("node:worker_threads");
    const path = require("node:path");
    const worker = new Worker(path.join(__dirname, "parserWorker.js"), {
        workerData: { buffer: Uint8Array.from(buffer), detected: { kind: detected.kind } },
        resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 }
    });
    return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (fn, value) => { if (!settled) { settled = true; clearTimeout(timer); fn(value); } };
        const timer = setTimeout(() => {
            worker.terminate();
            finish(reject, Object.assign(new Error("Ekstraksi dokumen melewati batas waktu 15 detik"), { status: 422 }));
        }, 15000);
        timer.unref();
        worker.once("message", (message) => {
            if (message.error) finish(reject, Object.assign(new Error(message.error), { status: message.status }));
            else finish(resolve, message.result);
        });
        worker.once("error", (error) => finish(reject, Object.assign(new Error("Dokumen tidak dapat dibaca"), { status: 422, cause: error })));
        worker.once("exit", (code) => { if (code !== 0) finish(reject, Object.assign(new Error("Parser berhenti sebelum selesai"), { status: 422 })); });
    });
}

async function extract(buffer, detected) {
    if (detected.kind === "docx" || detected.kind === "xlsx") return parseIsolated(buffer, detected);
    if (detected.kind === "pdf") return parsePdf(buffer);
    fail("Format tidak didukung");
}

module.exports = { extract, parseDocx, parseDocxHtml, parseXlsx, parsePdf, excelCellText };

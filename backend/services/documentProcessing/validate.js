const LIMITS = Object.freeze({
    uploadBytes: 10 * 1024 * 1024,
    expandedBytes: 50 * 1024 * 1024,
    archiveEntries: 4000,
    rowsPerSheet: 5000,
    cellsPerSheet: 100000,
    pages: 100,
    textChars: 2 * 1024 * 1024
});

const TYPES = Object.freeze({
    ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "docx" },
    ".pdf": { mime: "application/pdf", kind: "pdf" },
    ".xlsx": { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "xlsx" }
});

function fail(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

function inspectZip(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 22) fail("File dokumen rusak");
    const start = Math.max(0, buffer.length - 65557);
    let eocd = -1;
    for (let i = buffer.length - 22; i >= start; i--) {
        if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) fail("Struktur ZIP dokumen tidak valid");
    const entries = buffer.readUInt16LE(eocd + 10);
    const directoryBytes = buffer.readUInt32LE(eocd + 12);
    const directoryStart = buffer.readUInt32LE(eocd + 16);
    if (entries > LIMITS.archiveEntries || directoryStart + directoryBytes > eocd) fail("Arsip dokumen melebihi batas");
    const files = [];
    let cursor = directoryStart;
    let expanded = 0;
    for (let i = 0; i < entries; i++) {
        if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) fail("Struktur ZIP dokumen tidak valid");
        const flags = buffer.readUInt16LE(cursor + 8);
        const compressed = buffer.readUInt32LE(cursor + 20);
        const size = buffer.readUInt32LE(cursor + 24);
        const nameLength = buffer.readUInt16LE(cursor + 28);
        const extraLength = buffer.readUInt16LE(cursor + 30);
        const commentLength = buffer.readUInt16LE(cursor + 32);
        if (flags & 1 || compressed === 0xffffffff || size === 0xffffffff) fail("Arsip terenkripsi atau ZIP64 tidak didukung");
        const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
        if (name.includes("\\") || name.split("/").includes("..") || name.startsWith("/")) fail("Path arsip tidak valid");
        expanded += size;
        if (size > 0 && (compressed === 0 || size / compressed > 100)) fail("Rasio kompresi dokumen terlalu tinggi");
        files.push(name);
        cursor += 46 + nameLength + extraLength + commentLength;
    }
    if (expanded > LIMITS.expandedBytes || cursor > directoryStart + directoryBytes) fail("Ukuran hasil ekstraksi arsip melebihi batas");
    return files;
}

function detectDocument(file) {
    if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) fail("File kosong atau tidak tersedia");
    if (file.buffer.length > LIMITS.uploadBytes || file.size !== file.buffer.length) fail("Ukuran file maksimum 10 MB atau metadata file tidak cocok", file.buffer.length > LIMITS.uploadBytes ? 413 : 400);
    const filename = String(file.originalname || "");
    const extension = filename.toLowerCase().match(/\.[^.]+$/)?.[0];
    if ([".doc", ".xls"].includes(extension)) fail("Format lama tidak didukung. Konversi atau simpan ulang sebagai .docx atau .xlsx");
    const spec = TYPES[extension];
    if (!spec) fail("Format tidak didukung. Gunakan .docx, .pdf, atau .xlsx");
    const mime = String(file.mimetype || "").toLowerCase();
    const allowedMime = mime === spec.mime || mime === "application/octet-stream" || (spec.kind !== "pdf" && mime === "application/zip");
    if (!allowedMime) fail("Tipe MIME tidak sesuai dengan format file");
    if (spec.kind === "pdf") {
        if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") fail("Isi file bukan PDF yang valid");
        return { ...spec, extension, filename: filename.replace(/[\\/\0-\x1f]/g, "_").slice(0, 255) };
    }
    const entries = inspectZip(file.buffer);
    const forbidden = entries.some((name) => /(^|\/)(vbaproject\.bin|externallinks\/|connections\.xml|embeddings\/)/i.test(name));
    if (forbidden) fail("Dokumen berisi macro, tautan eksternal, atau objek tertanam yang tidak didukung");
    const required = spec.kind === "docx" ? "word/document.xml" : "xl/workbook.xml";
    if (!entries.includes(required)) fail("Struktur file tidak sesuai dengan format yang dipilih");
    return { ...spec, extension, filename: filename.replace(/[\\/\0-\x1f]/g, "_").slice(0, 255), entries };
}

module.exports = { LIMITS, TYPES, detectDocument, inspectZip, fail };

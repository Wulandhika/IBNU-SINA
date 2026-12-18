const zlib = require("node:zlib");
const ExcelJS = require("exceljs");

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
function crc32(data) {
    let crc = 0xffffffff;
    for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
    const locals = [];
    const central = [];
    let offset = 0;
    for (const [name, content] of Object.entries(files)) {
        const filename = Buffer.from(name);
        const body = Buffer.from(content);
        const crc = crc32(body);
        const local = Buffer.alloc(30 + filename.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(body.length, 18);
        local.writeUInt32LE(body.length, 22);
        local.writeUInt16LE(filename.length, 26);
        filename.copy(local, 30);
        locals.push(local, body);

        const entry = Buffer.alloc(46 + filename.length);
        entry.writeUInt32LE(0x02014b50, 0);
        entry.writeUInt16LE(20, 4);
        entry.writeUInt16LE(20, 6);
        entry.writeUInt32LE(crc, 16);
        entry.writeUInt32LE(body.length, 20);
        entry.writeUInt32LE(body.length, 24);
        entry.writeUInt16LE(filename.length, 28);
        entry.writeUInt32LE(offset, 42);
        filename.copy(entry, 46);
        central.push(entry);
        offset += local.length + body.length;
    }
    const directory = Buffer.concat(central);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(central.length, 8);
    eocd.writeUInt16LE(central.length, 10);
    eocd.writeUInt32LE(directory.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, eocd]);
}

function makeDocx(paragraphs = [], overrides = {}) {
    const p = (text) => `<w:p><w:r><w:t>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</w:t></w:r></w:p>`;
    const table = `<w:tbl><w:tblPr/><w:tblGrid/>${[
        ["Kode", "Standar", "Pernyataan Standar", "Kode Indikator", "Indikator", "Target", "Unit Penanggung Jawab"],
        [overrides.standard_code || "SIM-STD-01", overrides.standard_name || "Standar Pendidikan", overrides.standard_statement || "Seluruh mata kuliah memiliki RPS", overrides.indicator_code || "SIM-IND-01", overrides.indicator_name || "Mata kuliah memiliki RPS", overrides.target_value || "100", overrides.unit_names || "Fakultas Teknik; Program Studi Informatika"]
    ].map((row) => `<w:tr>${row.map((cell) => `<w:tc><w:tcPr/>${p(cell)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
    const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(p).join("")}${table}<w:sectPr/></w:body></w:document>`;
    return zip({
        "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
        "_rels/.rels": `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
        "word/document.xml": document
    });
}

function makePdf(rows = [["SIM-STD-01", "Standar Pendidikan", "Mata kuliah memiliki RPS", "100", "Fakultas Teknik; Prodi Informatika"]], scanned = false) {
    const commands = scanned ? [] : ["BT /F1 10 Tf 30 780 Td (Penetapan Simulasi) Tj ET"];
    const xs = [30, 125, 260, 435, 485];
    const header = ["Kode", "Standar", "Indikator", "Target", "Unit"];
    const drawRow = (values, y) => values.forEach((value, index) => {
        const safe = String(value).replace(/([\\()])/g, "\\$1").replace(/[^\x20-\x7e]/g, "?");
        commands.push(`BT /F1 8 Tf ${xs[index]} ${y} Td (${safe}) Tj ET`);
    });
    if (!scanned) drawRow(header, 750);
    if (!scanned) rows.forEach((row, index) => drawRow(row, 730 - index * 20));
    const content = commands.join("\n");
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`; }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(pdf, "ascii");
}

async function makeXlsx(overrides = {}) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Penetapan");
    sheet.addRows([
        ["Nama Standar", "Kode Standar", "Indikator Kinerja", "Target Capaian", "Unit Penanggung Jawab"],
        [overrides.standard_name || "Standar Pendidikan", overrides.standard_code || "SIM-STD-01", overrides.indicator_name || "Mata kuliah memiliki RPS", "100", overrides.unit_names || "Fakultas Teknik; Program Studi Informatika"],
        [],
        [overrides.standard_name || "Standar Pendidikan", overrides.standard_code || "SIM-STD-01", "Persentase RPS ditinjau", "minimal 80%", "Fakultas Teknik"],
        [overrides.standard_name || "Standar Pendidikan", overrides.standard_code || "SIM-STD-01", "Formula ignored", { formula: "1+1", result: 2 }, "Fakultas Teknik"]
    ]);
    return Buffer.from(await workbook.xlsx.writeBuffer());
}

const file = (filename, mimetype, buffer) => ({ originalname: filename, mimetype, buffer, size: buffer.length });
module.exports = { makeDocx, makePdf, makeXlsx, file };

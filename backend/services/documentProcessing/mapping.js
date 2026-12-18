const { LIMITS } = require("./validate");

const ALIASES = Object.freeze({
    standard_name: ["standar", "nama standar", "standard", "standard name"],
    standard_code: ["kode", "kode standar", "code", "standard code"],
    standard_statement: ["pernyataan", "pernyataan standar", "isi standar", "standard statement"],
    indicator_name: ["indikator", "indikator kinerja", "nama indikator", "indicator", "indicator name"],
    indicator_code: ["kode indikator", "kode ind", "indicator code"],
    target_value: ["target", "target capaian", "target mutu", "sasaran", "target value"],
    unit_names: ["penanggung jawab", "unit penanggung jawab", "unit", "unit pelaksana", "responsible unit"]
});

function normalize(value) {
    return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ").trim();
}

function identifyHeader(rows) {
    let best = null;
    for (let index = 0; index < Math.min(rows.length, 15); index++) {
        const values = rows[index].values || [];
        const columns = {};
        for (const [field, names] of Object.entries(ALIASES)) {
            const aliases = new Set(names.map(normalize));
            const col = values.findIndex((value) => aliases.has(normalize(value)));
            if (col >= 0) columns[field] = col;
        }
        const score = Object.keys(columns).length;
        if (!best || score > best.score) best = { index, columns, score };
    }
    return best && best.score >= 2 ? best : null;
}

function splitUnits(value) {
    return [...new Set(String(value || "").split(/[;,\n|]+/).map((unit) => unit.trim()).filter(Boolean))];
}

function mapRows(extracted) {
    const mapped = [];
    const warnings = [...(extracted.warnings || [])];
    const unitNames = new Set();
    const tables = [...(extracted.tables || [])];
    if (extracted.paragraphs?.length) {
        const records = [];
        let standard = {};
        let current = {};
        const findField = (label) => Object.entries(ALIASES).find(([, names]) => names.map(normalize).includes(normalize(label)))?.[0];
        for (const paragraph of extracted.paragraphs) {
            const match = String(paragraph).match(/^\s*([^:：]{1,60})\s*[:：]\s*(.*?)\s*$/);
            if (!match) continue;
            const field = findField(match[1]);
            if (!field) continue;
            if (field.startsWith("standard_")) standard[field] = match[2];
            else if (field === "indicator_name" && current.indicator_name) {
                records.push({ ...standard, ...current });
                current = {};
            }
            if (field.startsWith("indicator_") || field === "target_value" || field === "unit_names") current[field] = match[2];
        }
        if (current.indicator_name || current.target_value) records.push({ ...standard, ...current });
        if (records.length) {
            const headers = Object.keys(ALIASES);
            tables.push({ source: "paragraph", rows: [
                { row: 1, values: headers },
                ...records.map((record, index) => ({ row: index + 2, values: headers.map((field) => field === "unit_names" ? splitUnits(record[field]).join("; ") : record[field] || "") }))
            ] });
        }
    }
    for (const table of tables) {
        const sourceRows = table.rows || [];
        const header = identifyHeader(sourceRows);
        if (!header) continue;
        let previous = {};
        for (let i = header.index + 1; i < sourceRows.length; i++) {
            const row = sourceRows[i];
            const values = row.values || [];
            if (!values.some((value) => String(value ?? "").trim())) continue;
            const read = (field) => header.columns[field] === undefined ? "" : String(values[header.columns[field]] ?? "").trim();
            const current = {
                standard_name: read("standard_name") || previous.standard_name || "",
                standard_code: read("standard_code") || previous.standard_code || "",
                standard_statement: read("standard_statement") || previous.standard_statement || "",
                unit_names: splitUnits(read("unit_names") || previous.unit_raw || ""),
                indicator_name: read("indicator_name"),
                indicator_code: read("indicator_code"),
                target_value: read("target_value")
            };
            const standard = { standard_name: current.standard_name, standard_code: current.standard_code, standard_statement: current.standard_statement };
            if (current.standard_name || current.standard_code || current.standard_statement) previous = { ...previous, ...standard, unit_raw: read("unit_names") || previous.unit_raw || "" };
            for (const name of current.unit_names) unitNames.add(name);
            if (!current.indicator_name && !current.target_value) continue;
            const missingFields = [];
            if (!current.standard_code) missingFields.push("standard_code");
            if (!current.standard_name) missingFields.push("standard_name");
            if (!current.standard_statement) missingFields.push("standard_statement");
            if (!current.indicator_name) missingFields.push("indicator_name");
            if (!current.target_value) missingFields.push("target_value");
            if (!current.unit_names.length) missingFields.push("unit_names");
            mapped.push({
                ...current,
                source: { type: table.source, name: table.name || null, ...(table.source === "page" ? { page: Number(String(table.name).match(/\d+/)?.[0] || 0) } : {}), row: row.row ?? i + 1 },
                status: missingFields.length ? "needs_review" : "ready",
                missing_fields: missingFields,
                issues: []
            });
        }
    }
    const seen = new Map();
    for (const row of mapped) {
        const key = [normalize(row.standard_code || row.standard_name), normalize(row.indicator_code || row.indicator_name), normalize(row.target_value), row.unit_names.map(normalize).sort().join(",")].join("|");
        if (seen.has(key)) {
            row.issues.push({ code: "duplicate_row", duplicate_of: seen.get(key) });
            row.status = "needs_review";
        } else seen.set(key, row.source);
    }
    if (!mapped.length) warnings.push({ code: "no_structured_rows", message: "Header standar dan indikator tidak dikenali; periksa dokumen atau masukkan data secara manual" });
    if (mapped.length > LIMITS.rowsPerSheet) return { rows: [], warnings: [...warnings, { code: "row_limit", message: "Jumlah baris hasil pemetaan melebihi batas" }], unit_names: [...unitNames], status: "failed" };
    return {
        rows: mapped,
        warnings,
        unit_names: [...unitNames],
        valid_count: mapped.filter((row) => row.status === "ready").length,
        review_count: mapped.filter((row) => row.status !== "ready").length,
        status: mapped.some((row) => row.status === "ready") ? "preview" : "needs_review"
    };
}

function matchUnits(names, masterUnits) {
    const index = new Map();
    for (const unit of masterUnits) {
        const key = normalize(unit.unit_name);
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(unit);
    }
    return names.map((name) => {
        const matches = index.get(normalize(name)) || [];
        return { name, status: matches.length === 1 ? "matched" : matches.length ? "ambiguous" : "unmatched", unit_id: matches.length === 1 ? String(matches[0].id) : null, candidates: matches.length > 1 ? matches.map((item) => ({ id: String(item.id), name: item.unit_name })) : [] };
    });
}

module.exports = { mapRows, matchUnits, normalize, identifyHeader, splitUnits };

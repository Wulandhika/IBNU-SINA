const crypto = require("node:crypto");
const pool = require("../config/database");
const { extract } = require("./documentProcessing/extract");
const { detectDocument, LIMITS } = require("./documentProcessing/validate");
const { mapRows, matchUnits, normalize } = require("./documentProcessing/mapping");
const { drive } = require("./scope");
const TARGET_WITH_UNIT = /^(-?(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?)(?:\s*(%|[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ._-]{0,19}))?$/;
const parseTarget = (value) => {
    const display = String(value ?? "").trim();
    const match = display.match(TARGET_WITH_UNIT);
    return match ? { value: match[1], measurement_unit: match[2] || null, display } : null;
};
const isNumericTarget = (value) => parseTarget(value) !== null;

function reject(status, message) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

async function ensureSchema(db = pool) {
    const result = await db.query("SELECT to_regclass('public.document_imports') IS NOT NULL AS ready");
    if (!result.rows[0].ready) reject(503, "Document processing menunggu migration 010");
}

function text(value, max, optional = false) {
    if (optional && (value === undefined || value === null || value === "")) return null;
    if (typeof value !== "string" || !value.trim() || value.includes("\0") || [...value.trim()].length > max) reject(400, "Field dokumen tidak valid");
    return value.trim();
}

function id(value) {
    if (!/^[1-9]\d{0,18}$/.test(String(value ?? "")) || BigInt(value) > 9223372036854775807n) reject(400, "ID tidak valid");
    return String(value);
}

function limitUtf8(value, max) {
    let output = "";
    for (const char of value) {
        if (Buffer.byteLength(output + char, "utf8") > max) break;
        output += char;
    }
    return output;
}

async function writablePeriod(db, periodId) {
    const result = await db.query(`SELECT id,academic_year FROM periods WHERE annual_start IS NOT NULL AND status='active'
        AND current_date BETWEEN start_date AND end_date AND id=$1 FOR SHARE`, [periodId]);
    if (!result.rows.length) reject(409, "Tahun akademik bukan periode aktif yang dapat ditulis");
    return result.rows[0];
}

function storedRow(row, index, unitResults) {
    const issues = [...row.issues];
    const missing = [...row.missing_fields];
    const clean = { ...row };
    const limits = { standard_code: 50, standard_name: 255, standard_statement: 10000, indicator_code: 50, indicator_name: 255, target_value: 1000 };
    for (const [field, max] of Object.entries(limits)) {
        if (String(clean[field] || "").length > max) {
            clean[field] = "";
            missing.push(field);
            issues.push({ code: "field_too_long", field, maximum: max });
        }
    }
    const units = row.unit_names.map((name) => name.length > 200
        ? { name: name.slice(0, 200), status: "unmatched", unit_id: null, candidates: [], original_length: name.length }
        : unitResults.get(normalize(name)) || { name, status: "unmatched", unit_id: null, candidates: [] });
    for (const unit of units) if (unit.status !== "matched") issues.push({ code: unit.status === "ambiguous" ? "unit_ambiguous" : "unit_unmatched", unit_name: unit.name, candidates: unit.candidates });
    if (units.some((unit) => unit.original_length)) {
        missing.push("unit_names");
        issues.push({ code: "unit_name_too_long", field: "unit_names", maximum: 200 });
    }
    if (!units.length) missing.push("unit_names");
    const verification = missing.length || issues.length ? "needs_review" : "ready";
    return { row: clean, index: index + 1, units, issues, verification };
}

async function preview(actor, input) {
    await ensureSchema();
    const detected = detectDocument(input.file);
    const title = text(input.document_title, 255);
    const category = text(input.document_category, 100);
    const sourceUrl = input.source_url ? drive(input.source_url) : null;
    const periodId = id(input.period_id);
    const extracted = await extract(input.file.buffer, detected);
    const mapped = mapRows(extracted);
    const rawText = limitUtf8(extracted.rawText, LIMITS.textChars);
    if (Buffer.byteLength(extracted.rawText, "utf8") > Buffer.byteLength(rawText, "utf8")) extracted.warnings.push({ code: "text_truncated", message: "Teks hasil ekstraksi dipotong pada batas penyimpanan" });
    const names = [...new Set(mapped.unit_names.filter((name) => name.length <= 200))];
    const master = names.length ? (await pool.query("SELECT id,unit_name FROM organizational_units")).rows : [];
    const unitResults = new Map(matchUnits(names, master).map((unit) => [normalize(unit.name), unit]));
    const rows = mapped.rows.map((row, index) => storedRow(row, index, unitResults));
    const extractionStatus = extracted.warnings.some((warning) => warning.code === "ocr_required") ? "needs_ocr" : rows.some((row) => row.verification === "ready") ? (rows.some((row) => row.verification !== "ready") ? "needs_review" : "preview") : "needs_review";
    const extractionResult = {
        metadata: extracted.metadata,
        page_count: extracted.pages.length,
        table_count: extracted.tables.length,
        sources: rows.map((item) => item.row.source)
    };
    if (Buffer.byteLength(rawText, "utf8") > LIMITS.textChars || Buffer.byteLength(JSON.stringify(extractionResult), "utf8") > 8 * 1024 * 1024) reject(413, "Hasil ekstraksi melebihi batas penyimpanan");

    const db = await pool.connect();
    const rowResponse = [];
    try {
        await db.query("BEGIN");
        await db.query("SET LOCAL TIME ZONE 'Asia/Jakarta'");
        await db.query("SELECT pg_advisory_xact_lock(721901)");
        await writablePeriod(db, periodId);
        const hash = crypto.createHash("sha256").update(input.file.buffer).digest("hex");
        const result = await db.query(`INSERT INTO document_imports
            (period_id,document_title,document_category,original_filename,file_format,mime_type,file_size_bytes,file_sha256,
             source_url,uploaded_by,extraction_status,raw_text,extraction_result,warnings)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb) RETURNING id,period_id,document_title,document_category,
             original_filename,file_format,mime_type,file_size_bytes,file_sha256,source_url,extraction_status,created_at`, [
            periodId, title, category, detected.filename, detected.kind, detected.mime, input.file.size, hash,
            sourceUrl, actor.id, extractionStatus, rawText, JSON.stringify(extractionResult), JSON.stringify([...extracted.warnings, ...mapped.warnings])
        ]);
        const imported = result.rows[0];
        for (const [i, item] of rows.entries()) {
            const r = item.row;
            const inserted = await db.query(`INSERT INTO document_import_rows
                (import_id,row_number,standard_code,standard_name,standard_statement,indicator_code,indicator_name,target_value_text,
                 source_location,verification_status,issues)
                VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11::jsonb) RETURNING id`, [
                imported.id, i + 1, r.standard_code || null, r.standard_name || null, r.standard_statement || null,
                r.indicator_code || null, r.indicator_name || null, r.target_value || null,
                JSON.stringify(r.source || {}), item.verification, JSON.stringify(item.issues)
            ]);
            rowResponse.push({ id: String(inserted.rows[0].id), ...r, units: item.units, status: item.verification, issues: item.issues });
            for (const unit of item.units) {
                if (unit.original_length) continue;
                await db.query(`INSERT INTO document_import_row_units(row_id,unit_name,unit_id,matched_at,matched_by)
                    VALUES($1,$2,$3,CASE WHEN $3::bigint IS NULL THEN NULL ELSE now() END,CASE WHEN $3::bigint IS NULL THEN NULL ELSE $4::bigint END)`,
                [inserted.rows[0].id, unit.name, unit.status === "matched" ? unit.unit_id : null, actor.id]);
            }
        }
        await db.query("INSERT INTO document_import_events(import_id,actor_id,action,details) VALUES($1,$2,'uploaded',$3::jsonb)", [imported.id, actor.id, JSON.stringify({ filename: detected.filename, format: detected.kind, size: input.file.size, row_count: rows.length, status: extractionStatus })]);
        await db.query("COMMIT");
        const textTargets = rowResponse.filter((row) => !isNumericTarget(row.target_value));
        const canConfirm = extractionStatus !== "needs_ocr" && (rows.length === 0 ? Boolean(rawText.trim()) : rows.every((item) => item.verification === "ready") && textTargets.length === 0);
        return { ...imported, raw_text: rawText, rows: rowResponse, valid_count: rows.filter((item) => item.verification === "ready").length, review_count: rows.filter((item) => item.verification !== "ready").length, warnings: [...extracted.warnings, ...mapped.warnings], confirmation_issues: textTargets.map((row) => ({ row_id: row.id, field: "target_value_text", code: "target_requires_numeric_review", message: "Target teks dipertahankan apa adanya; koreksi ke angka eksplisit sebelum masuk ke Pelaksanaan" })), can_confirm: canConfirm };
    } catch (error) {
        await db.query("ROLLBACK");
        if (error.code === "23505") reject(409, "Dokumen yang sama sudah diimpor pada tahun akademik ini");
        throw error;
    } finally { db.release(); }
}

async function loadImport(db, actor, importId, lock = false) {
    await ensureSchema(db);
    const result = await db.query(`SELECT * FROM document_imports WHERE id=$1 AND uploaded_by=$2 ${lock ? "FOR UPDATE" : ""}`, [id(importId), actor.id]);
    if (!result.rows.length) reject(404, "Draft import tidak ditemukan");
    return result.rows[0];
}

async function refreshImportRows(db, importId) {
    const rows = (await db.query(`SELECT r.id,r.standard_code,r.standard_name,r.standard_statement,r.indicator_code,r.indicator_name,r.target_value_text,
        coalesce(array_agg(u.unit_id::text) FILTER(WHERE u.unit_id IS NOT NULL),'{}') AS unit_ids,
        count(u.id)::int AS unit_count,bool_and(u.unit_id IS NOT NULL) AS units_matched
        FROM document_import_rows r LEFT JOIN document_import_row_units u ON u.row_id=r.id
        WHERE r.import_id=$1 GROUP BY r.id ORDER BY r.row_number`, [importId])).rows;
    const duplicateRows = new Map();
    for (const row of rows) for (const unitId of row.unit_ids) {
        const key = [normalize(row.standard_code), normalize(row.indicator_code || row.indicator_name), unitId].join("|");
        if (!duplicateRows.has(key)) duplicateRows.set(key, []);
        duplicateRows.get(key).push(String(row.id));
    }
    let ready = 0;
    for (const row of rows) {
        const issues = [];
        for (const field of ["standard_code", "standard_name", "standard_statement", "indicator_name", "target_value_text"]) if (!row[field]) issues.push({ code: "missing_field", field });
        if (!row.unit_count || !row.units_matched) issues.push({ code: "unit_unresolved", field: "unit_names" });
        for (const unitId of row.unit_ids) {
            const key = [normalize(row.standard_code), normalize(row.indicator_code || row.indicator_name), unitId].join("|");
            if ((duplicateRows.get(key) || []).length > 1) issues.push({ code: "duplicate_indicator_unit", unit_id: unitId, row_ids: duplicateRows.get(key) });
        }
        const status = issues.length ? "needs_review" : "ready";
        if (status === "ready") ready++;
        await db.query("UPDATE document_import_rows SET verification_status=$2,issues=$3::jsonb,updated_at=now() WHERE id=$1", [row.id, status, JSON.stringify(issues)]);
    }
    return { total: rows.length, ready };
}

async function get(actor, importId) {
    const imported = await loadImport(pool, actor, importId);
    const rows = await pool.query(`SELECT r.id,r.row_number,r.standard_code,r.standard_name,r.standard_statement,r.indicator_code,r.indicator_name,
        r.target_value_text,r.source_location,r.verification_status,r.issues,
        coalesce(json_agg(json_build_object('id',u.unit_id,'name',u.unit_name,'status',CASE WHEN u.unit_id IS NULL THEN 'unmatched' ELSE 'matched' END))
            FILTER(WHERE u.id IS NOT NULL),'[]'::json) AS units
        FROM document_import_rows r LEFT JOIN document_import_row_units u ON u.row_id=r.id
        WHERE r.import_id=$1 GROUP BY r.id ORDER BY r.row_number`, [imported.id]);
    const events = await pool.query("SELECT action,details,created_at FROM document_import_events WHERE import_id=$1 ORDER BY id", [imported.id]);
    const confirmationIssues = rows.rows.filter((row) => !isNumericTarget(row.target_value_text)).map((row) => ({ row_id: String(row.id), field: "target_value_text", code: "target_requires_numeric_review", message: "Target teks dipertahankan apa adanya; koreksi ke angka eksplisit sebelum masuk ke Pelaksanaan" }));
    const readyRows = rows.rows.length > 0 && rows.rows.every((row) => row.verification_status === "ready");
    return { ...imported, rows: rows.rows.map((row) => ({ ...row, id: String(row.id), status: row.verification_status })), events: events.rows, valid_count: rows.rows.filter((row) => row.verification_status === "ready").length, review_count: rows.rows.filter((row) => row.verification_status !== "ready").length, confirmation_issues: confirmationIssues, can_confirm: imported.extraction_status !== "needs_ocr" && (rows.rows.length === 0 ? Boolean(imported.raw_text.trim()) : readyRows && confirmationIssues.length === 0) };
}

function correctionString(value, max, required = false) {
    if (value === null || value === "") return required ? reject(400, "Field koreksi wajib diisi") : null;
    return text(value, max);
}

async function correct(actor, importId, body) {
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => key !== "rows") || !Array.isArray(body.rows) || !body.rows.length || body.rows.length > 20) reject(400, "Koreksi maksimal 20 baris per permintaan");
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await db.query("SELECT pg_advisory_xact_lock(721901)");
        const imported = await loadImport(db, actor, importId, true);
        if (["confirmed", "cancelled"].includes(imported.extraction_status)) reject(409, "Draft import sudah ditutup");
        const changes = [];
        let nextRowNumber = Number((await db.query("SELECT coalesce(max(row_number),0)::int AS value FROM document_import_rows WHERE import_id=$1", [imported.id])).rows[0].value) + 1;
        for (const correction of body.rows) {
            const allowed = ["id", "standard_code", "standard_name", "standard_statement", "indicator_code", "indicator_name", "target_value_text", "unit_ids"];
            if (!correction || typeof correction !== "object" || Array.isArray(correction) || Object.keys(correction).some((key) => !allowed.includes(key))) reject(400, "Field koreksi tidak diizinkan");
            const isNew = correction.id === undefined;
            const rowId = isNew ? null : id(correction.id);
            const current = isNew ? { rows: [] } : await db.query("SELECT * FROM document_import_rows WHERE id=$1 AND import_id=$2 FOR UPDATE", [rowId, imported.id]);
            if (!isNew && !current.rows.length) reject(404, "Baris import tidak ditemukan");
            const before = current.rows[0] || {};
            const previousUnitIds = isNew ? [] : (await db.query("SELECT unit_id FROM document_import_row_units WHERE row_id=$1 ORDER BY id", [rowId])).rows.map((unit) => unit.unit_id === null ? null : String(unit.unit_id));
            const next = {
                standard_code: Object.hasOwn(correction, "standard_code") ? correctionString(correction.standard_code, 50) : before.standard_code,
                standard_name: Object.hasOwn(correction, "standard_name") ? correctionString(correction.standard_name, 255) : before.standard_name,
                standard_statement: Object.hasOwn(correction, "standard_statement") ? correctionString(correction.standard_statement, 10000) : before.standard_statement,
                indicator_code: Object.hasOwn(correction, "indicator_code") ? correctionString(correction.indicator_code, 50) : before.indicator_code,
                indicator_name: Object.hasOwn(correction, "indicator_name") ? correctionString(correction.indicator_name, 255) : before.indicator_name,
                target_value_text: Object.hasOwn(correction, "target_value_text") ? correctionString(correction.target_value_text, 1000) : before.target_value_text
            };
            let selectedUnits;
            if (Object.hasOwn(correction, "unit_ids")) {
                if (!Array.isArray(correction.unit_ids) || correction.unit_ids.length < 1 || correction.unit_ids.length > 20) reject(400, "Pilih satu sampai dua puluh unit");
                selectedUnits = [...new Set(correction.unit_ids.map(id))];
                if (selectedUnits.length !== correction.unit_ids.length) reject(400, "Unit duplikat");
                const units = await db.query("SELECT id,unit_name FROM organizational_units WHERE id=ANY($1::bigint[]) ORDER BY id", [selectedUnits]);
                if (units.rows.length !== selectedUnits.length) reject(400, "Unit tidak ditemukan");
                if (!isNew) await db.query("DELETE FROM document_import_row_units WHERE row_id=$1", [rowId]);
                if (isNew) selectedUnits = units.rows;
                else for (const unit of units.rows) await db.query("INSERT INTO document_import_row_units(row_id,unit_name,unit_id,matched_at,matched_by) VALUES($1,$2,$3,now(),$4)", [rowId, unit.unit_name, unit.id, actor.id]);
            }
            if (isNew) {
                const inserted = await db.query(`INSERT INTO document_import_rows
                    (import_id,row_number,standard_code,standard_name,standard_statement,indicator_code,indicator_name,target_value_text,source_location,verification_status,issues)
                    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'{"type":"manual"}'::jsonb,'needs_review','[]'::jsonb) RETURNING id`,
                [imported.id, nextRowNumber++, next.standard_code, next.standard_name, next.standard_statement, next.indicator_code, next.indicator_name, next.target_value_text]);
                rowId = String(inserted.rows[0].id);
            }
            if (isNew && selectedUnits) for (const unit of selectedUnits) await db.query("INSERT INTO document_import_row_units(row_id,unit_name,unit_id,matched_at,matched_by) VALUES($1,$2,$3,now(),$4)", [rowId, unit.unit_name, unit.id, actor.id]);
            const unitCount = await db.query("SELECT count(*)::int AS count,bool_and(unit_id IS NOT NULL) AS matched FROM document_import_row_units WHERE row_id=$1", [rowId]);
            const missing = ["standard_code", "standard_name", "standard_statement", "indicator_name", "target_value_text"].filter((key) => !next[key]);
            if (!unitCount.rows[0].count || !unitCount.rows[0].matched) missing.push("unit_names");
            const status = missing.length ? "needs_review" : "ready";
            await db.query(`UPDATE document_import_rows SET standard_code=$2,standard_name=$3,standard_statement=$4,indicator_code=$5,
                indicator_name=$6,target_value_text=$7,verification_status=$8,issues=$9::jsonb,updated_at=now() WHERE id=$1`,
            [rowId, next.standard_code, next.standard_name, next.standard_statement, next.indicator_code, next.indicator_name, next.target_value_text, status, JSON.stringify(missing.map((field) => ({ code: "missing_field", field })))]);
            const changedFields = Object.keys(next).filter((key) => next[key] !== before[key]);
            if (Object.hasOwn(correction, "unit_ids")) changedFields.push("unit_ids");
            changes.push({ row_id: rowId, operation: isNew ? "added" : "corrected", fields: changedFields, before: { standard_code: before.standard_code, standard_name: before.standard_name, statement_sha256: before.standard_statement ? crypto.createHash("sha256").update(before.standard_statement).digest("hex") : null, indicator_code: before.indicator_code, indicator_name: before.indicator_name, target_value_text: before.target_value_text, unit_ids: previousUnitIds }, after: { standard_code: next.standard_code, standard_name: next.standard_name, statement_sha256: next.standard_statement ? crypto.createHash("sha256").update(next.standard_statement).digest("hex") : null, indicator_code: next.indicator_code, indicator_name: next.indicator_name, target_value_text: next.target_value_text, unit_ids: Object.hasOwn(correction, "unit_ids") ? selectedUnits.map((unit) => String(unit.id || unit)) : previousUnitIds } });
        }
        const counts = await refreshImportRows(db, imported.id);
        const status = counts.ready > 0 && counts.ready === counts.total ? "preview" : "needs_review";
        await db.query("UPDATE document_imports SET extraction_status=$2,updated_at=now() WHERE id=$1", [imported.id, status]);
        await db.query("INSERT INTO document_import_events(import_id,actor_id,action,details) VALUES($1,$2,'corrected',$3::jsonb)", [imported.id, actor.id, JSON.stringify({ changes })]);
        await db.query("COMMIT");
        return get(actor, imported.id);
    } catch (error) { await db.query("ROLLBACK"); throw error; }
    finally { db.release(); }
}

async function removeRow(actor, importId, rowId) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await db.query("SELECT pg_advisory_xact_lock(721901)");
        const imported = await loadImport(db, actor, importId, true);
        if (["confirmed", "cancelled"].includes(imported.extraction_status)) reject(409, "Draft import sudah ditutup");
        const row = await db.query("SELECT id,row_number,source_location FROM document_import_rows WHERE id=$1 AND import_id=$2 FOR UPDATE", [id(rowId), imported.id]);
        if (!row.rows.length) reject(404, "Baris import tidak ditemukan");
        await db.query("DELETE FROM document_import_rows WHERE id=$1", [row.rows[0].id]);
        const counts = await refreshImportRows(db, imported.id);
        const status = counts.total > 0 && counts.ready === counts.total ? "preview" : "needs_review";
        await db.query("UPDATE document_imports SET extraction_status=$2,updated_at=now() WHERE id=$1", [imported.id, status]);
        await db.query("INSERT INTO document_import_events(import_id,actor_id,action,details) VALUES($1,$2,'corrected',$3::jsonb)", [imported.id, actor.id, JSON.stringify({ removed_row_id: String(row.rows[0].id), row_number: row.rows[0].row_number, source: row.rows[0].source_location })]);
        await db.query("COMMIT");
        return get(actor, imported.id);
    } catch (error) { await db.query("ROLLBACK"); throw error; }
    finally { db.release(); }
}

function numericTarget(value) {
    const parsed = parseTarget(value);
    if (!parsed) reject(400, "Target harus berupa angka eksplisit atau angka dengan satuan yang jelas; target teks tetap tersimpan di draft dan tidak dikonversi");
    return parsed;
}

async function getOrCreateVersion(db, actor, row) {
    let existing = await db.query(`SELECT s.id AS standard_id,s.standard_name,v.id AS version_id,v.standard_statement,v.version_number
        FROM quality_standards s JOIN LATERAL (SELECT * FROM standard_versions WHERE standard_id=s.id ORDER BY version_number DESC LIMIT 1) v ON true
        WHERE s.standard_code=$1 FOR UPDATE OF s`, [row.standard_code]);
    if (!existing.rows.length) {
        const standard = (await db.query(`INSERT INTO quality_standards(standard_code,standard_name,standard_category,standard_statement,created_by)
            VALUES($1,$2,NULL,$3,$4) RETURNING id`, [row.standard_code, row.standard_name, row.standard_statement, actor.id])).rows[0];
        const version = (await db.query(`INSERT INTO standard_versions(standard_id,standard_statement,version_number,created_by)
            VALUES($1,$2,1,$3) RETURNING id,version_number,standard_statement`, [standard.id, row.standard_statement, actor.id])).rows[0];
        return { standard_id: standard.id, standard_name: row.standard_name, version_id: version.id, version_number: version.version_number, standard_statement: version.standard_statement };
    }
    const current = existing.rows[0];
    if (normalize(current.standard_name) !== normalize(row.standard_name)) reject(409, "Nama standar berbeda untuk kode yang sudah ada; koreksi dokumen terlebih dahulu");
    if (current.standard_statement === row.standard_statement) return current;
    const next = (await db.query(`INSERT INTO standard_versions(standard_id,standard_statement,version_number,created_by)
        SELECT $1,$2,coalesce(max(version_number),0)+1,$3 FROM standard_versions WHERE standard_id=$1 RETURNING id,version_number,standard_statement`,
    [current.standard_id, row.standard_statement, actor.id])).rows[0];
    return { ...current, version_id: next.id, version_number: next.version_number, standard_statement: next.standard_statement };
}

async function confirm(actor, importId) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await db.query("SET LOCAL TIME ZONE 'Asia/Jakarta'");
        await db.query("SELECT pg_advisory_xact_lock(721901)");
        const imported = await loadImport(db, actor, importId, true);
        if (imported.extraction_status === "confirmed") { await db.query("COMMIT"); return { id: String(imported.id), status: "confirmed", already_confirmed: true, result: imported.extraction_result.confirmed_records || [] }; }
        if (["cancelled", "failed", "needs_ocr"].includes(imported.extraction_status)) reject(409, "Draft belum dapat dikonfirmasi");
        await writablePeriod(db, imported.period_id);
        const rows = (await db.query("SELECT * FROM document_import_rows WHERE import_id=$1 ORDER BY row_number FOR UPDATE", [imported.id])).rows;
        for (const row of rows) row.units = (await db.query("SELECT unit_id,unit_name FROM document_import_row_units WHERE row_id=$1 ORDER BY id", [row.id])).rows;
        const result = [];
        if (rows.length) {
            if (rows.some((row) => row.verification_status !== "ready" || !row.standard_code || !row.standard_name || !row.standard_statement || !row.indicator_name || !row.target_value_text || !row.units.length || row.units.some((unit) => !unit.unit_id))) reject(400, "Lengkapi dan petakan semua baris serta unit sebelum konfirmasi");
            const standards = new Map();
            const targetKeys = new Set();
            for (const row of rows) {
                const previous = standards.get(row.standard_code);
                if (previous && (previous.standard_name !== row.standard_name || previous.standard_statement !== row.standard_statement)) reject(400, "Baris dengan kode standar yang sama memiliki isi yang berbeda");
                standards.set(row.standard_code, row);
                const parsed = numericTarget(row.target_value_text);
                for (const unit of row.units) {
                    const targetKey = [normalize(row.standard_code), normalize(row.indicator_code || row.indicator_name), String(unit.unit_id)].join("|");
                    if (targetKeys.has(targetKey)) reject(400, "Indikator/unit muncul lebih dari sekali; gabungkan unit pada satu baris atau hapus baris duplikat");
                    targetKeys.add(targetKey);
                }
            }
            const standardVersions = new Map();
            for (const [code, row] of standards) standardVersions.set(code, await getOrCreateVersion(db, actor, row));
            const indicators = new Map();
            for (const row of rows) {
                const version = standardVersions.get(row.standard_code);
                const key = version.version_id + "|" + normalize(row.indicator_code || row.indicator_name);
                const target = numericTarget(row.target_value_text);
                let indicatorEntry = indicators.get(key);
                if (indicatorEntry) {
                    if (normalize(indicatorEntry.indicator.indicator_name) !== normalize(row.indicator_name) || indicatorEntry.unit !== target.measurement_unit) reject(409, "Kode indikator yang sama memiliki nama atau satuan target berbeda");
                } else {
                    let existing = null;
                    if (row.indicator_code) {
                        existing = (await db.query("SELECT id,standard_id,version_id,indicator_name,measurement_unit FROM standard_indicators WHERE indicator_code=$1 FOR UPDATE", [row.indicator_code])).rows[0] || null;
                        if (existing && (String(existing.standard_id) !== String(version.standard_id) || String(existing.version_id) !== String(version.version_id) || normalize(existing.indicator_name) !== normalize(row.indicator_name))) reject(409, "Kode indikator telah digunakan pada standar atau versi berbeda");
                    } else {
                        existing = (await db.query("SELECT id,standard_id,version_id,indicator_name,measurement_unit FROM standard_indicators WHERE standard_id=$1 AND version_id=$2 AND lower(btrim(indicator_name))=lower(btrim($3)) LIMIT 1 FOR UPDATE", [version.standard_id, version.version_id, row.indicator_name])).rows[0] || null;
                    }
                    if (existing && existing.measurement_unit !== target.measurement_unit) reject(409, "Satuan indikator yang sudah ada berbeda; versi lama tidak diubah oleh import");
                    const indicator = existing || (await db.query(`INSERT INTO standard_indicators(standard_id,version_id,indicator_code,indicator_name,measurement_unit)
                        VALUES($1,$2,$3,$4,$5) RETURNING id,standard_id,version_id,indicator_name,measurement_unit`, [version.standard_id, version.version_id, row.indicator_code || null, row.indicator_name, target.measurement_unit])).rows[0];
                    indicatorEntry = { indicator, unit: target.measurement_unit };
                    indicators.set(key, indicatorEntry);
                }
                const indicator = indicatorEntry.indicator;
                for (const unit of row.units) {
                    const pairKey = version.standard_id + "|" + unit.unit_id;
                    let assignment = result.find((entry) => entry._key === pairKey);
                    if (!assignment) {
                        const found = (await db.query("SELECT * FROM standard_assignments WHERE period_id=$1 AND unit_id=$2 AND standard_id=$3 FOR UPDATE", [imported.period_id, unit.unit_id, version.standard_id])).rows[0];
                        if (found && String(found.version_id) !== String(version.version_id)) reject(409, "Unit sudah memiliki versi standar lain pada tahun akademik ini");
                        assignment = found || (await db.query(`INSERT INTO standard_assignments(period_id,unit_id,standard_id,version_id,assigned_by)
                            VALUES($1,$2,$3,$4,$5) RETURNING *`, [imported.period_id, unit.unit_id, version.standard_id, version.version_id, actor.id])).rows[0];
                        assignment._key = pairKey;
                        result.push(assignment);
                    }
                    const priorTarget = (await db.query("SELECT id,target_value FROM standard_targets WHERE assignment_id=$1 AND indicator_id=$2 FOR UPDATE", [assignment.id, indicator.id])).rows[0];
                    if (priorTarget) reject(409, "Target indikator untuk unit dan tahun ini sudah ada; import tidak menggandakan data");
                    await db.query(`INSERT INTO standard_targets(assignment_id,version_id,indicator_id,unit_id,period_id,target_value,target_notes)
                        VALUES($1,$2,$3,$4,$5,$6,$7)`, [assignment.id, version.version_id, indicator.id, unit.unit_id, imported.period_id, target.value, "Target sumber import #" + imported.id + ": " + target.display]);
                }
            }
            result.forEach((entry) => { delete entry._key; });
        }
        const metadata = rows.length ? result.map((assignment) => ({ assignment_id: String(assignment.id), standard_id: String(assignment.standard_id), version_id: String(assignment.version_id), unit_id: String(assignment.unit_id) })) : [];
        await db.query("UPDATE document_imports SET extraction_status='confirmed',confirmed_by=$2,confirmed_at=now(),extraction_result=extraction_result||jsonb_build_object('confirmed_records',$3::jsonb),updated_at=now() WHERE id=$1", [imported.id, actor.id, JSON.stringify(metadata)]);
        await db.query("INSERT INTO document_import_events(import_id,actor_id,action,details) VALUES($1,$2,'confirmed',$3::jsonb)", [imported.id, actor.id, JSON.stringify({ rows: rows.length, assignments: metadata })]);
        await db.query("COMMIT");
        return { id: String(imported.id), status: "confirmed", already_confirmed: false, result: metadata };
    } catch (error) { await db.query("ROLLBACK"); throw error; }
    finally { db.release(); }
}

async function cancel(actor, importId) {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await db.query("SELECT pg_advisory_xact_lock(721901)");
        const imported = await loadImport(db, actor, importId, true);
        if (["confirmed", "cancelled"].includes(imported.extraction_status)) reject(409, "Draft import sudah ditutup");
        await db.query("UPDATE document_imports SET extraction_status='cancelled',updated_at=now() WHERE id=$1", [imported.id]);
        await db.query("INSERT INTO document_import_events(import_id,actor_id,action,details) VALUES($1,$2,'cancelled','{}'::jsonb)", [imported.id, actor.id]);
        await db.query("COMMIT");
        return { id: String(imported.id), status: "cancelled" };
    } catch (error) { await db.query("ROLLBACK"); throw error; }
    finally { db.release(); }
}

async function list(actor, periodId) {
    await ensureSchema();
    const params = [actor.id];
    let filter = "uploaded_by=$1";
    if (periodId !== undefined) { params.push(id(periodId)); filter += " AND period_id=$2"; }
    const result = await pool.query(`SELECT id,period_id,document_title,document_category,original_filename,file_format,file_size_bytes,
        extraction_status,uploaded_by,created_at,updated_at,confirmed_at FROM document_imports WHERE ${filter} ORDER BY id DESC LIMIT 100`, params);
    return result.rows;
}

module.exports = { preview, get, correct, removeRow, confirm, cancel, list, parseTarget };

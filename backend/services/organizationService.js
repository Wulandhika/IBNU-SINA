const pool = require("../config/database");
const { lockAdmin, validId, reject } = require("./accountChanges");

// Identitas tabel dan kolom hanya berasal dari definisi internal ini.
const resources = {
    faculties: {
        table: "faculties",
        fields: { faculty_code: 30, faculty_name: 200 }
    },
    "study-programs": {
        table: "study_programs",
        fields: { program_code: 30, program_name: 200, degree_level: 30, faculty_id: "id" },
        optional: ["degree_level"]
    },
    units: {
        table: "organizational_units",
        fields: { unit_code: 30, unit_name: 200, unit_type: 50, parent_id: "id", faculty_id: "id" },
        optional: ["parent_id", "faculty_id"]
    }
};

function parseBody(resource, body) {
    const { fields, optional = [] } = resource;
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => !Object.hasOwn(fields, key))
    ) {
        reject(400, "Kolom permintaan tidak sesuai");
    }
    return Object.entries(fields).map(([key, type]) => {
        const value = body[key];
        if (value == null && optional.includes(key)) return null;
        if (type === "id") {
            if (!validId(value)) reject(400, key + " tidak valid");
            return String(value);
        }
        if (
            typeof value !== "string" ||
            !value.trim() ||
            value.includes("\0") ||
            [...value.trim()].length > type
        )
            reject(400, key + " tidak valid");
        return value.trim();
    });
}

function columns(resource) {
    return ["id", ...Object.keys(resource.fields), "created_at"].join(", ");
}

async function list(resource, { page = "1", limit = "50", search = "", faculty_id }) {
    if (
        ![page, limit].every((v) => typeof v === "string" && /^[1-9]\d{0,6}$/.test(v)) ||
        Number(limit) > 100 ||
        typeof search !== "string" ||
        search.length > 200 ||
        search.includes("\0")
    )
        reject(400, "Parameter daftar tidak valid");
    const [code, name] = Object.keys(resource.fields);
    const args = [search.trim(), Number(limit), (Number(page) - 1) * Number(limit)];
    let filter = "";
    if (faculty_id !== undefined) {
        if (!resource.fields.faculty_id || !validId(faculty_id)) reject(400, "Filter fakultas tidak valid");
        args.push(faculty_id);
        filter = "AND faculty_id=$4";
    }
    const match = `FROM ${resource.table}
        WHERE ($1::text='' OR strpos(lower(${code}),lower($1))>0
               OR strpos(lower(${name}),lower($1))>0) ${filter}`;
    const result = await pool.query(
        `SELECT ${columns(resource)}, count(*) OVER() AS matched_count ${match}
         ORDER BY id LIMIT $2 OFFSET $3`,
        args
    );
    let total = Number(result.rows[0]?.matched_count || 0);
    if (!result.rows.length && args[2]) {
        const count = await pool.query(
            `SELECT count(*) AS total FROM (SELECT id ${match} LIMIT $2 OFFSET $3) m`,
            [args[0], null, 0, ...args.slice(3)]
        );
        total = Number(count.rows[0].total);
    }
    const data = result.rows.map(({ matched_count, ...row }) => row);
    return { total, page: Number(page), limit: Number(limit), data };
}

async function detail(resource, id, db = pool, lock = false) {
    if (!validId(id)) reject(400, "ID tidak valid");
    const result = await db.query(
        `SELECT ${columns(resource)} FROM ${resource.table} WHERE id=$1 ${lock ? "FOR UPDATE" : ""}`,
        [id]
    );
    if (!result.rows.length) reject(404, "Data organisasi tidak ditemukan");
    return result.rows[0];
}

async function checkParent(db, id, parent) {
    if (!parent) return;
    const result = await db.query(
        `
        WITH RECURSIVE ancestors AS (
            SELECT id,parent_id FROM organizational_units WHERE id=$1
            UNION
            SELECT u.id,u.parent_id FROM organizational_units u
            JOIN ancestors a ON a.parent_id=u.id
        )
        SELECT count(*) AS total, bool_or(id=$2::bigint) AS cycle,
               bool_or(parent_id IS NULL) AS rooted FROM ancestors`,
        [parent, id]
    );
    const row = result.rows[0];
    if (!Number(row.total)) reject(400, "Unit induk tidak ditemukan");
    if (row.cycle || !row.rooted) reject(409, "Hierarki unit membentuk siklus");
}

async function save(resource, actor, body, id = null) {
    if (id !== null && !validId(id)) reject(400, "ID tidak valid");
    const values = parseBody(resource, body);
    const keys = Object.keys(resource.fields);
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await lockAdmin(db, actor);
        const before = id === null ? null : await detail(resource, id, db, true);
        if (
            before &&
            resource === resources.units &&
            (String(before.faculty_id) !== String(body.faculty_id ?? null) ||
                before.unit_type !== body.unit_type) &&
            (await db.query("SELECT to_regclass('public.positions') AS offices")).rows[0]?.offices
        ) {
            const linked = await db.query("SELECT 1 FROM positions WHERE unit_id=$1 LIMIT 1", [id]);
            if (linked.rowCount) reject(409, "Perubahan unit dengan jabatan perlu peninjauan");
        }
        if (resource === resources.units) await checkParent(db, id, values[keys.indexOf("parent_id")]);
        const placeholders = keys.map((_, i) => "$" + (i + 1));
        let sql;
        if (id === null) {
            sql = `INSERT INTO ${resource.table} (${keys.join(",")}) VALUES (${placeholders.join(",")})`;
        } else {
            const assignments = keys.map((key, i) => key + "=" + placeholders[i]);
            values.push(id);
            sql = `UPDATE ${resource.table} SET ${assignments.join(",")} WHERE id=$${values.length}`;
        }
        const result = await db.query(sql + " RETURNING " + columns(resource), values);
        const after = result.rows[0];
        await db.query(
            `INSERT INTO activity_logs(user_id,activity,table_name,record_id,old_data,new_data)
            VALUES ($1,$2,$3,$4,$5,$6)`,
            [
                actor.id,
                resource.table + (before ? ".edit" : ".create"),
                resource.table,
                after.id,
                before,
                after
            ]
        );
        await db.query("COMMIT");
        return after;
    } catch (error) {
        await db.query("ROLLBACK");
        throw error;
    } finally {
        db.release();
    }
}

module.exports = { resources, list, detail, save, parseBody };

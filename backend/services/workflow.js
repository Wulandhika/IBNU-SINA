const pool = require("../config/database");
const { validId, reject } = require("./accountChanges");

function check(ok, message = "Input tidak valid", status = 400) {
    if (!ok) reject(status, message);
}
function id(value) {
    check(validId(value), "ID tidak valid");
    return String(value);
}
function str(value, max = 4000) {
    check(typeof value === "string" && value.trim() && !value.includes("\0") && value.length <= max);
    return value.trim();
}
function date(value) {
    check(
        typeof value === "string" &&
            /^\d{4}-\d\d-\d\d$/.test(value) &&
            Number.isFinite(Date.parse(value)) &&
            new Date(value).toISOString().slice(0, 10) === value
    );
    return value;
}
const forbidden = () => reject(403, "Di luar kewenangan");
async function execute(req, spec) {
    const { method, body = {}, params, query, actor } = req;
    const writing = method !== "GET" && method !== "HEAD";
    const db = await pool.connect();
    const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
    const one = async (sql, args) => {
        const [row] = await rows(sql, args);
        check(row, "Data tidak ditemukan", 404);
        return row;
    };
    try {
        await db.query(writing ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        await db.query("SET LOCAL TIME ZONE 'Asia/Jakarta'");
        if (writing) {
            const target = await one("SELECT current_database() AS name");
            check(
                target.name === process.env.DB_NAME && ["simutu", "simutu_test"].includes(target.name),
                "Target tidak sesuai",
                503
            );
            await rows("SELECT pg_advisory_xact_lock(721901)");
            check(
                body &&
                    typeof body === "object" &&
                    !Array.isArray(body) &&
                    Object.keys(body).every((k) => spec.fields.includes(k)),
                "Kolom tidak diizinkan"
            );
        }
        const ready = await one("SELECT to_regclass($1) IS NOT NULL AS ok", ["public." + spec.requires]);
        check(ready.ok, "Modul menunggu migrasi", 503);
        const accounts = await rows(
            `SELECT r.role_name,u.unit_id,u.program_id, u.id FROM users u
            JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
            WHERE u.id=$1 AND u.is_active AND u.token_version=$2`,
            [actor.id, actor.version]
        );
        if (!accounts.length) forbidden();
        const admin = accounts.some((r) => r.role_name === "super_admin");
        if (spec.admin && !admin) forbidden();
        const terms = await rows(
            `SELECT t.id,t.position_id,p.unit_id,r.role_name FROM office_terms t
            JOIN positions p ON p.id=t.position_id JOIN roles r ON r.id=p.role_id
            JOIN users u ON u.id=t.user_id AND u.unit_id=p.unit_id
            JOIN user_roles ur ON ur.user_id=u.id AND ur.role_id=p.role_id
            JOIN organizational_units ou ON ou.id=p.unit_id
            WHERE t.user_id=$1 AND t.revoked_at IS NULL AND t.started_at<=now()
            AND (t.ends_on IS NULL OR t.ends_on>=current_date)
            AND (r.role_name<>'dekan' OR ou.faculty_id IS NOT NULL)
            AND (r.role_name<>'kaprodi' OR EXISTS(SELECT FROM study_programs s
                WHERE s.id=u.program_id AND s.unit_id=p.unit_id AND s.faculty_id=ou.faculty_id))`,
            [actor.id]
        );
        const uid = actor.id;
        const data = await spec.handle({ one, rows, body, params, query, uid, terms, admin });
        if (writing) {
            await rows(
                `INSERT INTO activity_logs(user_id,activity,table_name,record_id,new_data)
                VALUES ($1,$2,$3,$4,$5)`,
                [
                    uid,
                    method + " " + spec.path,
                    spec.table,
                    data?.id || null,
                    {
                        terms: terms.map((t) => t.id),
                        params,
                        ids: Array.isArray(data) ? data.map((d) => d.id) : undefined
                    }
                ]
            );
        }
        await db.query("COMMIT");
        return data;
    } catch (e) {
        await db.query("ROLLBACK");
        throw e;
    } finally {
        db.release();
    }
}
module.exports = { check, id, str, date, forbidden, execute };

const bcrypt = require("bcrypt");
const pool = require("../config/database");
const { allowedRoles, sessionVersion } = require("./authService");

function reject(status, message) {
    throw Object.assign(new Error(message), { status });
}

function validId(id) {
    return (
        (typeof id === "string" || Number.isSafeInteger(id)) &&
        /^[1-9]\d{0,18}$/.test(String(id)) &&
        BigInt(id) <= 9223372036854775807n
    );
}

function validate(action, body) {
    const fields = {
        edit: ["full_name", "email", "role", "unit_id", "program_id"],
        status: ["is_active"],
        reset: ["password"]
    }[action];
    if (
        !fields ||
        !body ||
        fields.some((k) => !Object.hasOwn(body, k)) ||
        Object.keys(body).some((k) => !fields.includes(k))
    ) {
        reject(400, "Kolom permintaan tidak sesuai");
    }
    if (action === "status" && typeof body.is_active !== "boolean") reject(400, "Status harus boolean");
    if (
        action === "reset" &&
        (typeof body.password !== "string" ||
            body.password.trim().length < 12 ||
            Buffer.byteLength(body.password) > 72)
    )
        reject(400, "Kata sandi harus minimal 12 karakter dan maksimal 72 byte");
    if (action === "edit") {
        const { full_name, email, role, unit_id, program_id } = body;
        if (
            typeof full_name !== "string" ||
            !full_name.trim() ||
            full_name.trim().length > 200 ||
            typeof email !== "string" ||
            email.trim().length > 200 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            !allowedRoles.includes(role) ||
            [unit_id, program_id].some((id) => id !== null && !validId(id))
        )
            reject(400, "Profil atau role tidak valid");
    }
}

async function lockAdmin(db, actor) {
    // Serialisasi perubahan akun, lalu periksa ulang sesi setelah menunggu lock.
    await db.query("SELECT pg_advisory_xact_lock(721901)");
    const result = await db.query(
        `SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id=u.id
         JOIN roles r ON r.id=ur.role_id WHERE current_database()=$3 AND u.id=$1 AND u.is_active
         AND ${sessionVersion}=$2 AND r.role_name='super_admin' FOR UPDATE OF u`,
        [actor.id, actor.version, process.env.DB_NAME]
    );
    if (!result.rowCount) reject(403, "Sesi administrator tidak berlaku");
}

async function validateScope(db, { role, unit_id, program_id }) {
    if (role === "kaprodi" && (!unit_id || !program_id)) reject(400, "Kaprodi memerlukan prodi dan unit");
    if (["dekan", "rektor", "kepala_unit", "kepala_lpmi"].includes(role) && !unit_id)
        reject(400, "Unit jabatan wajib diisi");
    if (program_id) {
        if (!unit_id) reject(400, "Unit prodi wajib diisi");
        const result = await db.query(
            `SELECT 1 FROM public.study_programs s
            WHERE s.id=$1 AND (to_jsonb(s)->>'unit_id')::bigint=$2`,
            [program_id, unit_id]
        );
        if (!result.rowCount) reject(409, "Unit tidak sesuai pemetaan prodi");
    }
    if (role === "dekan") {
        const result = await db.query(
            "SELECT 1 FROM organizational_units WHERE id=$1 AND faculty_id IS NOT NULL",
            [unit_id]
        );
        if (!result.rowCount) reject(409, "Unit dekan harus memiliki fakultas");
    }
}

function snapshot(user) {
    if (!user) return null;
    const { id, full_name, email, unit_id, program_id, is_active, roles } = user;
    return { id, full_name, email, unit_id, program_id, is_active, roles };
}

async function audit(db, actor, id, action, before, after) {
    await db.query(
        `INSERT INTO activity_logs(user_id,activity,table_name,record_id,old_data,new_data)
         VALUES ($1,$2,'users',$3,$4,$5)`,
        [actor.id, "users." + action, id, snapshot(before), snapshot(after)]
    );
}

async function change(actor, id, action, body) {
    if (!validId(id)) reject(400, "ID pengguna tidak valid");
    validate(action, body);
    if (actor.version === -1) reject(503, "Perubahan akun menunggu migrasi 001");
    const hash = action === "reset" ? await bcrypt.hash(body.password, 12) : null;
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await lockAdmin(db, actor);
        const { getUserById } = require("./userService");
        const before = await getUserById(id, db);
        if (!before) reject(404, "Pengguna tidak ditemukan");
        if (action === "edit") {
            await validateScope(db, body);
            const changedScope =
                !before.roles.includes(body.role) ||
                String(before.unit_id) !== String(body.unit_id) ||
                String(before.program_id) !== String(body.program_id);
            if (
                changedScope &&
                (await db.query("SELECT to_regclass('public.office_terms') AS terms")).rows[0]?.terms
            ) {
                const active = await db.query(
                    `SELECT 1 FROM office_terms WHERE user_id=$1 AND revoked_at IS NULL
                    AND (ends_on IS NULL OR ends_on >= (now() AT TIME ZONE 'Asia/Jakarta')::date)`,
                    [id]
                );
                if (active.rowCount) reject(409, "Akhiri jabatan aktif sebelum mengganti lingkup akun");
            }
            if (before.roles.length > 1) reject(409, "Akun dengan beberapa role perlu ditinjau");
            const { full_name, email, role, unit_id, program_id } = body;
            await db.query(
                `UPDATE users SET full_name=$2,email=$3,unit_id=$4,program_id=$5
                WHERE id=$1`,
                [id, full_name.trim(), email.trim().toLowerCase(), unit_id, program_id]
            );
            if (!before.roles.includes(role)) {
                const sql = before.roles.length
                    ? "UPDATE user_roles ur SET role_id=r.id FROM roles r WHERE ur.user_id=$1 AND r.role_name=$2"
                    : "INSERT INTO user_roles(user_id,role_id) SELECT $1,id FROM roles WHERE role_name=$2";
                const result = await db.query(sql, [id, role]);
                if (result.rowCount !== 1) reject(400, "Role tidak tersedia");
            }
        } else if (action === "status") {
            await db.query("UPDATE users SET is_active=$2 WHERE id=$1", [id, body.is_active]);
        } else {
            await db.query("UPDATE users SET password_hash=$2 WHERE id=$1", [id, hash]);
        }
        const admins = await db.query(`SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id=u.id
            JOIN roles r ON r.id=ur.role_id WHERE u.is_active AND r.role_name='super_admin' LIMIT 1`);
        if (!admins.rowCount) reject(409, "Minimal satu Super Admin harus aktif");
        await db.query("UPDATE users SET token_version=token_version+1,updated_at=now() WHERE id=$1", [id]);
        const after = await getUserById(id, db);
        await audit(db, actor, id, action, before, after);
        await db.query("COMMIT");
        return after;
    } catch (error) {
        await db.query("ROLLBACK");
        throw error;
    } finally {
        db.release();
    }
}

module.exports = { validateScope, change, audit, lockAdmin, validate, validId, reject };

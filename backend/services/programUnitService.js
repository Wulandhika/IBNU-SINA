const pool = require("../config/database");
const { validId, reject, lockAdmin } = require("./accountChanges");

async function ensureReady(db) {
    const result = await db.query(`
        SELECT count(*) = 3 AS ready FROM pg_constraint
        WHERE conrelid = 'public.study_programs'::regclass AND convalidated
          AND ((conname='programs_unit_key' AND contype='u' AND pg_get_constraintdef(oid)='UNIQUE (unit_id)')
            OR (conname='programs_unit_requires_faculty' AND contype='c'
                AND pg_get_constraintdef(oid) LIKE '%unit_id IS NULL%OR%faculty_id IS NOT NULL%')
            OR (conname='programs_unit_faculty_fk' AND contype='f'
                AND confrelid='public.organizational_units'::regclass
                AND pg_get_constraintdef(oid) LIKE 'FOREIGN KEY (unit_id, faculty_id) REFERENCES %organizational_units(id, faculty_id)%'))`);
    if (!result.rows[0].ready) reject(503, "Pemetaan prodi menunggu migrasi 002");
}

async function program(db, id, lock = false) {
    const result = await db.query(
        `
        SELECT id AS program_id, program_code, program_name, faculty_id, unit_id
        FROM public.study_programs WHERE id=$1 ${lock ? "FOR UPDATE" : ""}`,
        [id]
    );
    if (!result.rowCount) reject(404, "Program studi tidak ditemukan");
    return result.rows[0];
}

async function read(id) {
    if (!validId(id)) reject(400, "ID prodi tidak valid");
    await ensureReady(pool);
    return program(pool, id);
}

async function assign(id, body, actor) {
    if (
        !validId(id) ||
        !body ||
        !Object.hasOwn(body, "unit_id") ||
        Object.keys(body).length !== 1 ||
        !validId(body.unit_id)
    ) {
        reject(400, "Kirim hanya unit_id yang valid untuk prodi yang dipilih");
    }
    const unitId = String(body.unit_id);
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        await ensureReady(db);
        await lockAdmin(db, actor);
        const before = await program(db, id, true);
        if (before.unit_id !== null) {
            if (String(before.unit_id) !== unitId) reject(409, "Prodi sudah terhubung ke unit lain");
            await db.query("COMMIT");
            return before;
        }

        const unit = await db.query(
            "SELECT faculty_id FROM public.organizational_units WHERE id=$1 FOR UPDATE",
            [unitId]
        );
        if (!unit.rowCount) reject(404, "Unit tidak ditemukan");
        if (!before.faculty_id || before.faculty_id !== unit.rows[0].faculty_id)
            reject(409, "Prodi dan unit harus terhubung ke fakultas yang sama");

        const result = await db.query(
            `
            UPDATE public.study_programs SET unit_id=$2 WHERE id=$1
            RETURNING id AS program_id, program_code, program_name, faculty_id, unit_id`,
            [id, unitId]
        );
        const after = result.rows[0];
        await db.query(
            `
            INSERT INTO activity_logs(user_id,activity,table_name,record_id,old_data,new_data)
            VALUES ($1,'study_programs.assign_unit','study_programs',$2,$3,$4)`,
            [actor.id, id, before, after]
        );
        await db.query("COMMIT");
        return after;
    } catch (error) {
        await db.query("ROLLBACK");
        if (error.constraint === "programs_unit_key") reject(409, "Unit sudah dipakai prodi lain");
        throw error;
    } finally {
        db.release();
    }
}

module.exports = { read, assign };

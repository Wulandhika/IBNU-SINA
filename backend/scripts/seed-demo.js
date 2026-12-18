require("dotenv").config();
const pool = require("../config/database");

async function main() {
    const protectedDatabases = new Set(["simutu", "simutu_test", "simutu_restore_check"]);
    if (process.env.NODE_ENV === "production") throw new Error("Data demo tidak boleh dibuat pada production");
    const email = process.env.DEMO_ADMIN_EMAIL?.trim();
    if (!email) throw new Error("DEMO_ADMIN_EMAIL harus menunjuk Super Admin lokal yang sudah dibuat");
    const client = await pool.connect();
    try {
        const target = await client.query("SELECT current_database() AS db,current_setting('is_superuser') AS privileged");
        if (protectedDatabases.has(target.rows[0].db.toLowerCase()) || target.rows[0].privileged !== "off") {
            throw new Error("Seed demo hanya menerima database lokal non-superuser yang tidak dilindungi");
        }
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(721903)");
        const migration = await client.query("SELECT 1 FROM schema_migrations WHERE version='010'");
        if (!migration.rowCount) throw new Error("Migration 010 belum diterapkan");
        const admin = await client.query(`SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id
            JOIN roles r ON r.id=ur.role_id WHERE lower(btrim(u.email))=lower(btrim($1))
            AND u.is_active AND r.role_name='super_admin'`, [email]);
        if (admin.rowCount !== 1) throw new Error("Super Admin lokal aktif tidak ditemukan");
        const adminId = admin.rows[0].id;

        const faculty = await client.query(`INSERT INTO faculties(faculty_code,faculty_name)
            VALUES('DEMO-F','SIMULASI Fakultas Demo') ON CONFLICT(faculty_code) DO NOTHING`);
        const facultyRow = await client.query("SELECT id,faculty_name FROM faculties WHERE faculty_code='DEMO-F'");
        if (faculty.rowCount === 0 && facultyRow.rows[0]?.faculty_name !== "SIMULASI Fakultas Demo") throw new Error("Kode demo DEMO-F sudah digunakan data lain");
        const facultyId = facultyRow.rows[0].id;

        const units = [];
        for (const [code, name] of [["DEMO-UA", "SIMULASI Unit Demo A"], ["DEMO-UB", "SIMULASI Unit Demo B"]]) {
            await client.query(`INSERT INTO organizational_units(unit_code,unit_name,unit_type,faculty_id)
                VALUES($1,$2,'simulasi',$3) ON CONFLICT(unit_code) DO NOTHING`, [code, name, facultyId]);
            const result = await client.query("SELECT id,unit_name,faculty_id FROM organizational_units WHERE unit_code=$1", [code]);
            if (result.rowCount !== 1 || result.rows[0].unit_name !== name || String(result.rows[0].faculty_id) !== String(facultyId)) throw new Error(`Kode demo ${code} sudah digunakan data lain`);
            units.push(result.rows[0]);
        }

        const period = await client.query("SELECT id FROM periods WHERE annual_start=2026 AND status='active' AND current_date BETWEEN start_date AND end_date");
        if (period.rowCount !== 1) throw new Error("Periode 2026/2027 tidak aktif; seed demo dihentikan");
        const standardStatement = "Data simulasi untuk demonstrasi alur penjaminan mutu; bukan standar resmi universitas.";
        await client.query(`INSERT INTO quality_standards(standard_code,standard_name,standard_category,standard_statement,created_by)
            VALUES('DEMO-STD-01','SIMULASI Standar Layanan','simulasi',$1,$2) ON CONFLICT(standard_code) DO NOTHING`, [standardStatement, adminId]);
        const standard = await client.query("SELECT id,standard_name,standard_statement FROM quality_standards WHERE standard_code='DEMO-STD-01'");
        if (standard.rowCount !== 1 || standard.rows[0].standard_name !== "SIMULASI Standar Layanan" || standard.rows[0].standard_statement !== standardStatement) throw new Error("Kode demo DEMO-STD-01 sudah digunakan data lain");
        await client.query(`INSERT INTO standard_versions(standard_id,version_number,standard_statement,created_by)
            VALUES($1,1,$2,$3) ON CONFLICT(standard_id,version_number) DO NOTHING`, [standard.rows[0].id, standardStatement, adminId]);
        const version = await client.query("SELECT id,standard_statement FROM standard_versions WHERE standard_id=$1 AND version_number=1", [standard.rows[0].id]);
        if (version.rowCount !== 1 || version.rows[0].standard_statement !== standardStatement) throw new Error("Versi standar demo berbeda; seed dihentikan");
        await client.query(`INSERT INTO standard_indicators(standard_id,version_id,indicator_code,indicator_name,measurement_unit,measurement_method)
            VALUES($1,$2,'DEMO-IND-01','SIMULASI Capaian Layanan','%','Nilai simulasi untuk demonstrasi') ON CONFLICT(indicator_code) DO NOTHING`, [standard.rows[0].id, version.rows[0].id]);
        const indicator = await client.query("SELECT id,standard_id,version_id,indicator_name FROM standard_indicators WHERE indicator_code='DEMO-IND-01'");
        if (indicator.rowCount !== 1 || String(indicator.rows[0].standard_id) !== String(standard.rows[0].id) || String(indicator.rows[0].version_id) !== String(version.rows[0].id) || indicator.rows[0].indicator_name !== "SIMULASI Capaian Layanan") throw new Error("Kode indikator demo sudah digunakan data lain");

        for (const unit of units) {
            await client.query(`INSERT INTO standard_assignments(period_id,unit_id,standard_id,version_id,assigned_by)
                VALUES($1,$2,$3,$4,$5) ON CONFLICT(period_id,unit_id,standard_id) DO NOTHING`, [period.rows[0].id, unit.id, standard.rows[0].id, version.rows[0].id, adminId]);
            const assignment = await client.query("SELECT id,version_id FROM standard_assignments WHERE period_id=$1 AND unit_id=$2 AND standard_id=$3", [period.rows[0].id, unit.id, standard.rows[0].id]);
            if (assignment.rowCount !== 1 || String(assignment.rows[0].version_id) !== String(version.rows[0].id)) throw new Error("Penugasan demo memiliki versi yang tidak sesuai");
            await client.query(`INSERT INTO standard_targets(assignment_id,version_id,indicator_id,unit_id,period_id,target_value,target_notes)
                VALUES($1,$2,$3,$4,$5,100,'SIMULASI; bukan target resmi') ON CONFLICT(assignment_id,indicator_id) DO NOTHING`, [assignment.rows[0].id, version.rows[0].id, indicator.rows[0].id, unit.id, period.rows[0].id]);
            const target = await client.query("SELECT target_value,target_notes FROM standard_targets WHERE assignment_id=$1 AND indicator_id=$2", [assignment.rows[0].id, indicator.rows[0].id]);
            if (target.rowCount !== 1 || Number(target.rows[0].target_value) !== 100 || target.rows[0].target_notes !== "SIMULASI; bukan target resmi") throw new Error("Target demo berbeda; seed tidak akan menimpanya");
        }
        await client.query("COMMIT");
        console.log("Data demo SIMULASI berhasil disiapkan; tidak ada akun atau password demo dibuat.");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}

main().catch((error) => { console.error("Seed demo dihentikan:", error.message); process.exitCode = 1; });

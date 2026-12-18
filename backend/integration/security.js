const { run, write, assert, pool, crypto } = require("./qa");
const { start, api, account, organization, login, tag, pass } = require("./base");
run(() =>
    start(async ({ root, admin }) => {
        const roles = await api("roles");
        assert.equal(roles.length, 7);
        const old = require("jsonwebtoken").sign({ sub: admin.id, ver: -1 }, process.env.JWT_SECRET, {
            expiresIn: "1h"
        });
        await api("auth/me", undefined, old, 401);
        await api("auth/register", {}, null, 404);
        for (const role of ["dosen", "mahasiswa", "guest"])
            await api(
                "users",
                {
                    full_name: "SIM",
                    password: pass(),
                    email: tag + "@example.invalid",
                    role
                },
                root,
                400
            );
        const { a, b, faculty_id, program } = await organization();
        const prodi = await program("P");
        const path = "study-programs/" + prodi.id + "/unit";
        await api(path, { unit_id: a.id }, root, 200, "PUT");
        await api(path, { unit_id: a.id }, root, 200, "PUT");
        await api(path, { unit_id: b.id }, root, 409, "PUT");
        const other = await api(
            "faculties",
            { faculty_code: tag + "X", faculty_name: "Simulasi" },
            root,
            201
        );
        await assert.rejects(
            write("UPDATE study_programs SET faculty_id=$1 WHERE id=$2", [other.id, prodi.id]),
            { code: "23503" }
        );
        await assert.rejects(write("UPDATE study_programs SET faculty_id=NULL WHERE id=$1", [prodi.id]), {
            code: "23514"
        });
        await assert.rejects(write("UPDATE users SET token_version=-2 WHERE id=$1", [admin.id]), {
            code: "23514"
        });
        const head = await account("head", "kaprodi", { program_id: prodi.id, unit_id: a.id });
        const { password, id, ...form } = head;
        const token = await login(head);
        await api("users/" + head.id, { ...form, full_name: "SIM new" }, root, 200, "PUT");
        await api("auth/me", undefined, token, 401);
        await api("users", { ...form, email: form.email.toUpperCase(), password: pass() }, root, 409);
        const position = await api("positions", { title: "SIM", role: "kaprodi", unit_id: a.id }, root, 201);
        await api("positions/" + position.id + "/terms", { user_id: head.id }, root, 201);
        await api("users/" + head.id, { ...form, role: "auditor" }, root, 409, "PUT");
        const resetPassword = pass();
        await api("users/" + head.id + "/reset-password", { password: resetPassword }, root, 200, "PATCH");
        await api("auth/login", head, null, 401);
        head.password = resetPassword;
        const resetToken = await login(head);
        await api("users/" + head.id + "/status", { is_active: false }, root, 200, "PATCH");
        await api("auth/me", undefined, resetToken, 401);
        await api("users/" + head.id + "/status", { is_active: true }, root, 200, "PATCH");
        const user = await login(head);
        assert.equal((await api("my-terms", undefined, user)).length, 1);
        const closed =
            await write(`INSERT INTO periods(period_name,academic_year,annual_start,start_date,end_date,status)
        VALUES('SIM 2025/2026','2025/2026',2025,'2025-09-01','2026-08-31','closed')
        ON CONFLICT(annual_start) DO NOTHING`);
        const history = (await api("periods")).find((p) => p.annual_start === 2025);
        const cycle = await api("periods/" + history.id, undefined, user);
        assert.equal(cycle.semesters.ganjil[1], "2026-02-28");
        await api("standard-assignments", { period_id: cycle.id, assignments: [] }, root, 409);
        await api("periods/" + cycle.id + "/activate", {}, root, 404, "PATCH");
        assert.equal((await api("reports?period_id=" + cycle.id, undefined, user)).matrix.length, 0);
        const logs =
            await pool.query(`SELECT count(*) n FROM activity_logs WHERE new_data ?| array['password','password_hash','token']
        OR old_data ?| array['password','password_hash','token']`);
        assert.equal(Number(logs.rows[0].n), 0);
        const audit = await pool.query(
            "select count(*) n from activity_logs where activity='study_programs.assign_unit' and record_id=$1",
            [prodi.id]
        );
        assert.equal(Number(audit.rows[0].n), 1);
        console.log("OK roles, constraints, scope, old session, protected history, sanitized log");
    })
);

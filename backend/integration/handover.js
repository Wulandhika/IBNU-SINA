const { run, assert, pool } = require("./qa");
const { start, api, account, login, tag } = require("./base");
run(() =>
    start(async ({ root, admin }) => {
        await api("../", undefined, null);
        await api("health", undefined, null);
        assert.equal((await api("users/" + admin.id)).id, admin.id);
        assert.equal((await api("users?search=" + tag)).length, 1);
        await api("users?limit=101", undefined, root, 400);
        const { first, second, a, b, r, i, v, token, e } = await require("./008")(root);
        const faculty = await api("faculties/" + a.faculty_id);
        await api("faculties/" + faculty.id, {
            faculty_code: faculty.faculty_code, faculty_name: "Simulasi revisi"
        }, root, 200, "PUT");
        assert.equal((await api("faculties?search=" + tag)).length, 1);
        const data = { program_name: "Prodi Simulasi", program_code: tag, faculty_id: a.faculty_id };
        const p = await api("study-programs", data, root, 201);
        await api("study-programs/" + p.id, { ...data, degree_level: "S1" }, root, 200, "PUT");
        assert.equal((await api("study-programs/" + p.id)).degree_level, "S1");
        assert.equal((await api("study-programs?faculty_id=" + a.faculty_id)).length, 1);
        assert.equal((await api("study-programs/" + p.id + "/unit")).unit_id, null);
        await api("study-programs/" + p.id + "/unit", { unit_id: a.id }, root, 200, "PUT");
        const form = u => ({unit_type:u.unit_type,unit_name:u.unit_name,unit_code:u.unit_code,faculty_id:u.faculty_id});
        await api("units/"+b.id, {...form(b),parent_id:a.id}, root, 200, "PUT");
        await api("units/"+a.id, {...form(a),parent_id:b.id}, root, 409, "PUT");
        assert.equal((await api("units/"+b.id)).parent_id,a.id);
        assert.equal((await api("units?faculty_id="+a.faculty_id)).length,2);
        assert.ok((await api("positions")).some(x=>x.id===first.term.position_id));
        assert.equal((await api("indicators?version_id="+v.id))[0].id,i.id);
        assert.equal((await api("targets",undefined,first.token)).length,1);
        assert.equal((await api("documents",undefined,first.token)).length,1);
        assert.equal((await api("implementations",undefined,first.token)).length,1);
        assert.equal((await api("evaluations",undefined,token)).length,1);
        assert.equal((await api("ami",undefined,token)).length,1);
        assert.equal((await api("evaluations",undefined,second.token)).length,0);
        await api("evaluations/"+e.id,undefined,second.token,404);
        const successor=await account("replacement","kepala_unit",{unit_id:a.id});
        const path="positions/"+first.term.position_id+"/terms";
        await api(path,{user_id:successor.id,previous_term_id:first.term.id},root,201);
        await api("implementations/"+r.id,undefined,first.token,401);
        const retired=await login(first.user);
        await api("implementations/"+r.id,undefined,retired,403);
        const active=await login(successor);
        const historical=await api("implementations/"+r.id,undefined,active);
        assert.equal(historical.submitted_by,first.user.id);
        assert.equal(historical.evidence.length,1);
        console.log("OK original submitter preserved, handover, old access denied");
        const count=await pool.query("SELECT count(*) n FROM pg_tables WHERE schemaname='public'");
        assert.equal(Number(count.rows[0].n),40);
        console.log("OK 40 tables");
    })
);

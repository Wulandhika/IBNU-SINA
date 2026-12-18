const { pool, guard, write, migrate, run, assert, crypto } = require("./qa");
const app = require("../server");
const bcrypt = require("bcrypt");
const tag = crypto.randomBytes(5).toString("hex");
const pass = () => crypto.randomBytes(26).toString("hex");
const email = (label) => label + tag + "@example.invalid";
let root, url;
async function api(path, body, token = root, expected = 200, method = body ? "POST" : "GET") {
    if (method !== "GET") await guard(pool);
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(url + path, { method, headers, body: JSON.stringify(body) });
    require("./routeCoverage").record(method, url + path, res.status);
    const json = await res.json();
    if (![expected].flat().includes(res.status)) {
        console.error(method, path, res.status, expected);
        throw Error("HTTP");
    }
    assert.ok(!JSON.stringify(json).includes("password_hash"));
    return res.status >= 400 ? res.status : json.data;
}
async function login(user) {
    return (await api("auth/login", user, null)).token;
}
async function account(label, role, extra = {}) {
    const data = { full_name: "SIMULASI " + label, email: email(label), password: pass(), role, ...extra };
    const user = await api("users", data, root, 201);
    return { ...data, id: user.id };
}
async function start(task) {
    const server = app.listen(0, "127.0.0.1");
    await require("events").once(server, "listening");
    url = "http://127.0.0.1:" + server.address().port + "/api/";
    try {
        const roles = require("../services/authService").allowedRoles;
        await write("INSERT INTO roles(role_name) SELECT unnest($1::varchar[]) ON CONFLICT DO NOTHING", [
            roles
        ]);
        const admin = { email: email("admin"), password: pass() };
        const sql = `WITH added AS (
            INSERT INTO users(full_name,email,password_hash) VALUES ('Simulasi QA',$1,$2) RETURNING id)
            INSERT INTO user_roles(user_id,role_id) SELECT added.id,r.id FROM added,roles r
            WHERE role_name='super_admin' RETURNING user_id`;
        admin.id = (await write(sql, [admin.email, await bcrypt.hash(admin.password, 12)])).rows[0].user_id;
        root = await login(admin);
        await api("auth/me", undefined, root, 200);
        await task({ root, admin });
    } finally {
        server.close();
    }
}
async function organization() {
    const faculty = await api("faculties", { faculty_name: "Simulasi", faculty_code: tag }, root, 201);
    const faculty_id = faculty.id;
    const unit = async (code) =>
        api(
            "units",
            { unit_code: tag + code, unit_name: "Simulasi " + code, unit_type: "simulasi", faculty_id },
            root,
            201
        );
    const program = async (code) =>
        api(
            "study-programs",
            { program_code: tag + code, program_name: "Simulasi " + code, faculty_id },
            root,
            201
        );
    const a = await unit("A"),
        b = await unit("B");
    return { a, b, faculty_id, program };
}
module.exports = { api, account, organization, login, start, tag, pass };
if (require.main === module)
    run(() =>
        start(async ({ admin }) => {
            await api("users", undefined, null, 401);
            const status = (id, active, token = root, expected = 200) =>
                api("users/" + id + "/status", { is_active: active }, token, expected, "PATCH");
            const count = async () =>
                Number(
                    (
                        await pool.query(
                            "SELECT count(*) n FROM users u JOIN user_roles ur ON u.id=ur.user_id JOIN roles r ON r.id=ur.role_id WHERE u.is_active AND role_name='super_admin'"
                        )
                    ).rows[0].n
                );
            if ((await count()) === 1) {
                await status(admin.id, false, root, 409);
                const second = await account("second", "super_admin");
                const t = await login(second);
                const results = await Promise.all([
                    status(admin.id, false, root, [200, 409]),
                    status(second.id, false, t, [200, 409])
                ]);
                assert.equal(await count(), 1);
                if (results[0] !== 409) root = t;
                console.log("OK concurrent last admin");
            }
            const u = await account("aud", "auditor");
            const old = await login(u);
            await api("users", undefined, old, 403);
            const password = pass();
            await api("users/" + u.id + "/reset-password", { password }, root, 200, "PATCH");
            await api("auth/me", undefined, old, 401);
            await api("auth/login", u, null, 401);
            const fresh = await login({ ...u, password });
            await status(u.id, false);
            await status(u.id, true);
            await api("auth/me", undefined, fresh, 401);
            console.log("OK reset and reactivation");
            const { a, b, program } = await organization();
            const p = await program("X"),
                q = await program("Y");
            const attach = (id) =>
                api("study-programs/" + id + "/unit", { unit_id: a.id }, root, [200, 409], "PUT");
            const pair = await Promise.all([attach(p.id), attach(q.id)]);
            assert.equal(pair.filter((x) => x === 409).length, 1);
            await migrate("002_program_units.down", true);
            await api(
                "users",
                {
                    email: email("bad"),
                    full_name: "Simulasi",
                    role: "kaprodi",
                    password: pass(),
                    unit_id: b.id,
                    program_id: pair[0] === 409 ? q.id : p.id
                },
                root,
                409
            );
            console.log("OK mapping concurrency and mismatched account");
        })
    );

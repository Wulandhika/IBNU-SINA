// Server lokal QA. Masukkan kredensial simulasi melalui prompt tersembunyi PowerShell.
const { guard, pool, write } = require("./qa");
const app = require("../server");
async function serve() {
    await guard(pool);
    const email = "qa.admin@example.invalid";
    const existing = await pool.query("SELECT id FROM users WHERE email=$1", [email]);
    if (!existing.rowCount) {
        const value = process.env.SIMUTU_QA_INITIAL;
        if (!value || value.trim().length < 12 || Buffer.byteLength(value) > 72) throw Error("QA_SETUP");
        await write(
            `WITH u AS (INSERT INTO users(full_name,email,password_hash)
            VALUES('Admin Integrasi Simulasi',$1,$2) RETURNING id)
            INSERT INTO user_roles(user_id,role_id) SELECT u.id,r.id FROM u,roles r WHERE role_name='super_admin'`,
            [email, await require("bcrypt").hash(value, 12)]
        );
    }
    delete process.env.SIMUTU_QA_INITIAL;
    app.listen(5001, "127.0.0.1", () => console.log("QA http://127.0.0.1:5001/api"));
}
serve().catch(async (e) => {
    console.error(e.code || "Cek konfigurasi dan kredensial awal QA");
    process.exitCode = 1;
    await pool.end();
});

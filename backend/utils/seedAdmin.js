require("dotenv").config();

const bcrypt = require("bcrypt");
const pool = require("../config/database");

async function seedAdmin() {
  let client;

  try {
    const fullName = process.env.INITIAL_ADMIN_NAME?.trim();
    const email = process.env.INITIAL_ADMIN_EMAIL?.trim();
    const password = process.env.INITIAL_ADMIN_PASSWORD;

    if (
      !fullName || [...fullName].length > 200 ||
      !email || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password ||
      password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      throw new Error("Nama, email, atau password Super Admin awal tidak valid");
    }

    client = await pool.connect();
    const target = await client.query("SELECT current_database() AS db");
    if (["simutu", "simutu_test", "simutu_restore_check"].includes(target.rows[0].db.toLowerCase())) {
      throw new Error("Pembuatan akun awal diblokir pada database yang dilindungi");
    }

    await client.query("BEGIN");

    const existingUser = await client.query(
      "SELECT id FROM users WHERE lower(btrim(email)) = lower(btrim($1))",
      [email]
    );

    if (existingUser.rows.length > 0) {
      await client.query("ROLLBACK");
      console.log("Akun untuk email tersebut sudah tersedia; tidak ada perubahan.");
      return;
    }

    const role = await client.query(
      "SELECT id FROM roles WHERE role_name = $1",
      ["super_admin"]
    );

    if (role.rows.length === 0) {
      throw new Error("Role super_admin tidak ditemukan");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await client.query(
      `INSERT INTO users
       (full_name, email, password_hash, is_active)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id`,
      [fullName, email, passwordHash]
    );

    await client.query(
      `INSERT INTO user_roles (user_id, role_id)
       VALUES ($1, $2)`,
      [result.rows[0].id, role.rows[0].id]
    );

    await client.query("COMMIT");

    console.log("Super Admin awal berhasil dibuat. Simpan kredensial secara privat.");

  } catch (error) {
    if (client) {
      await client.query("ROLLBACK");
    }

    console.error("ERROR:", error.message);
    process.exitCode = 1;

  } finally {
    if (client) {
      client.release();
    }

    await pool.end();
  }
}

seedAdmin();

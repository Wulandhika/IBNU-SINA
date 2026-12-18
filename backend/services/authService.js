const pool = require("../config/database");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// Skema awal memakai -1. Setelah migration 001 semua sesi awal kedaluwarsa.
const sessionVersion = "COALESCE((to_jsonb(u)->>'token_version')::integer, -1)";

// Role yang diperbolehkan mengakses sistem
const allowedRoles = ["super_admin", "rektor", "kepala_lpmi", "auditor", "dekan", "kaprodi", "kepala_unit"];

// Mengambil data role pengguna
async function getUserRoles(userId) {
    const result = await pool.query(
        `SELECT r.role_name
     FROM roles r
     JOIN user_roles ur ON r.id = ur.role_id
     WHERE ur.user_id = $1`,
        [userId]
    );

    return result.rows.map((row) => row.role_name).filter((role) => allowedRoles.includes(role));
}

// Proses login
async function login(email, password) {
    const result = await pool.query(
        `SELECT id, full_name, email,
            password_hash, is_active, ${sessionVersion} AS token_version,
            unit_id, program_id,
            ARRAY(SELECT rr.role_name FROM user_roles ur JOIN roles rr ON rr.id=ur.role_id
                  WHERE ur.user_id=u.id AND rr.role_name=ANY($2::varchar[])) AS roles
     FROM users u
     WHERE lower(btrim(email)) = $1`,
        [email, allowedRoles]
    );

    if (result.rows.length !== 1) {
        return null;
    }

    const user = result.rows[0];

    // Periksa password
    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid || !user.is_active) {
        return null;
    }

    const roles = user.roles;

    // Pengguna tanpa role internal ditolak
    if (roles.length === 0) {
        return null;
    }

    // Membuat JWT token
    const token = jwt.sign(
        {
            sub: String(user.id),
            ver: user.token_version
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "8h"
        }
    );

    return {
        token,
        user: {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            unit_id: user.unit_id,
            program_id: user.program_id,
            roles
        }
    };
}

module.exports = {
    sessionVersion,
    login,
    getUserRoles,
    allowedRoles
};

const { audit, lockAdmin, validateScope } = require("./accountChanges");
const pool = require("../config/database");
const bcrypt = require("bcrypt");
const { allowedRoles } = require("./authService");

// Kolom pengguna yang aman untuk dikirim ke frontend
const userQuery = `
    SELECT
        u.id,
        u.full_name,
        u.email,
        u.unit_id,
        u.program_id,
        u.is_active,
        u.created_at,
        ARRAY(
            SELECT r.role_name
            FROM user_roles ur
            JOIN roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id
            ORDER BY r.role_name
        ) AS roles
    FROM users u
`;

// ==============================
// GET ALL USERS
// ==============================

async function getAllUsers(limit, offset, search) {
    const filter = `WHERE strpos(lower(u.full_name),lower($1)) > 0
                         OR strpos(lower(u.email),lower($1)) > 0`;
    const count = await pool.query(`SELECT count(*) AS total FROM users u ${filter}`, [search]);
    const result = await pool.query(
        `
        ${userQuery} ${filter}
        ORDER BY u.id ASC LIMIT $2 OFFSET $3
    `,
        [search, limit, offset]
    );
    return { users: result.rows, total: Number(count.rows[0].total) };
}

// ==============================
// GET USER BY ID
// ==============================

async function getUserById(id, db = pool) {
    const result = await db.query(
        `${userQuery}
         WHERE u.id = $1`,
        [id]
    );

    return result.rows[0] || null;
}

// ==============================
// GET ALL ROLES
// ==============================

async function getAllRoles() {
    const result = await pool.query(
        `SELECT id, role_name, description
         FROM roles
         WHERE role_name = ANY($1::varchar[])
         ORDER BY id ASC`,
        [allowedRoles]
    );

    return result.rows;
}

// ==============================
// CREATE USER
// ==============================

async function createUser(data, actor) {
    const { full_name, email, password, role, unit_id, program_id } = data;

    const passwordHash = await bcrypt.hash(password, 12);

    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        await lockAdmin(client, actor);
        await validateScope(client, data);

        // Periksa role
        const roleResult = await client.query(
            `SELECT id
             FROM roles
             WHERE role_name = $1
             AND role_name = ANY($2::varchar[])`,
            [role, allowedRoles]
        );

        if (roleResult.rows.length === 0) {
            const error = new Error("Role tidak tersedia");
            error.status = 400;
            throw error;
        }

        // Simpan pengguna
        const userResult = await client.query(
            `INSERT INTO users (
                full_name,
                email,
                password_hash,
                unit_id,
                program_id,
                is_active
            )
            VALUES ($1, $2, $3, $4, $5, TRUE)
            RETURNING id`,
            [full_name, email, passwordHash, unit_id, program_id]
        );

        const userId = userResult.rows[0].id;
        const roleId = roleResult.rows[0].id;

        // Hubungkan pengguna dengan role
        await client.query(
            `INSERT INTO user_roles (
                user_id,
                role_id
            )
            VALUES ($1, $2)`,
            [userId, roleId]
        );

        const newUser = await getUserById(userId, client);

        await audit(client, actor, userId, "create", null, newUser);
        await client.query("COMMIT");

        return newUser;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

module.exports = {
    getAllUsers,
    getUserById,
    getAllRoles,
    createUser
};

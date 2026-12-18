const jwt = require("jsonwebtoken");
const pool = require("../config/database");
const { allowedRoles, sessionVersion } = require("../services/authService");

// Memeriksa autentikasi pengguna
async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Silakan login terlebih dahulu"
        });
    }

    const token = authHeader.slice(7);

    let decoded;

    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, {
            algorithms: ["HS256"]
        });

        if (
            typeof decoded.sub !== "string" ||
            !/^[1-9][0-9]{0,18}$/.test(decoded.sub) ||
            BigInt(decoded.sub) > 9223372036854775807n ||
            !Number.isInteger(decoded.ver) ||
            decoded.ver < -1 ||
            !Number.isInteger(decoded.exp)
        ) {
            throw new Error("Token tidak valid");
        }
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token tidak valid atau sudah kedaluwarsa"
        });
    }

    try {
        const result = await pool.query(
            `SELECT id, full_name, email,
              is_active, unit_id, program_id,
              ARRAY(SELECT rr.role_name FROM user_roles ur JOIN roles rr ON rr.id=ur.role_id
                    WHERE ur.user_id=u.id AND rr.role_name=ANY($3::varchar[])) AS roles
       FROM users u
       WHERE id = $1 AND ${sessionVersion} = $2`,
            [decoded.sub, decoded.ver, allowedRoles]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Sesi tidak berlaku"
            });
        }

        const user = result.rows[0];

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                message: "Akun tidak aktif"
            });
        }

        const roles = user.roles;

        if (roles.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Pengguna tidak memiliki hak akses"
            });
        }

        req.actor = { id: user.id, version: decoded.ver };
        req.user = {
            ...user,
            roles
        };

        next();
    } catch (error) {
        console.error("Authentication error:", error.code || "UNKNOWN");

        return res.status(500).json({
            success: false,
            message: "Terjadi kesalahan pada server"
        });
    }
}

// Memeriksa role yang diperbolehkan
function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Silakan login terlebih dahulu"
            });
        }

        const hasAccess = req.user.roles.some((role) => allowedRoles.includes(role));

        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                message: "Anda tidak memiliki izin mengakses fitur ini"
            });
        }

        next();
    };
}

module.exports = {
    authenticate,
    authorizeRoles
};

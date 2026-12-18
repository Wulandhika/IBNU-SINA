
const authService = require("../services/authService");

// POST /api/auth/login
async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    // Validasi input
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password ||
      email.length > 200 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Email atau password tidak valid"
      });
    }

    const result = await authService.login(
      email.trim().toLowerCase(),
      password
    );

    if (!result) {
      return res.status(401).json({
        success: false,
        message: "Email atau password salah, atau akun tidak memiliki akses"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login berhasil",
      data: result
    });

  } catch (error) {
    console.error("Login error:", error.code || "UNKNOWN");

    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server"
    });
  }
}

// GET /api/auth/me
async function me(req, res) {
  return res.status(200).json({
    success: true,
    message: "Profil pengguna berhasil diambil",
    data: req.user
  });
}

module.exports = {
  login,
  me
};

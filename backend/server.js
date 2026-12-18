require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const pool = require("./config/database");

// ==============================
// IMPORT ROUTES
// ==============================

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");

// ==============================
// VALIDASI JWT SECRET
// ==============================

if (!process.env.JWT_SECRET || !/^[a-f0-9]{128}$/i.test(process.env.JWT_SECRET)) {
    throw new Error("JWT_SECRET belum dikonfigurasi dengan benar");
}

// Inisialisasi Express
const app = express();

// ==============================
// MIDDLEWARE
// ==============================

app.use(helmet());
app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

app.use(
    cors({
        origin: process.env.FRONTEND_URL || "http://localhost:5173"
    })
);

app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));

// ==============================
// ROUTE UTAMA
// ==============================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "API SIMUTU UIS berjalan"
    });
});

// ==============================
// DATABASE CONNECTION TEST
// ==============================

app.get("/api/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.status(200).json({
            success: true,
            message: "Database berhasil terhubung"
        });
    } catch (error) {
        console.error("Database error:", error.code || "UNKNOWN");

        res.status(500).json({
            success: false,
            message: "Database gagal terhubung"
        });
    }
});

// ==============================
// AUTHENTICATION ROUTES
// ==============================

// Login dan profil pengguna
app.use("/api/auth", authRoutes);

// ==============================
// USER MANAGEMENT ROUTES
// ==============================

// Manajemen pengguna dan role
// Khusus Super Admin
app.use("/api", userRoutes);

// ==============================
// MASTER DATA ROUTES
// ==============================

app.use("/api", require("./routes/organizationRoutes"));

app.use("/api", require("./routes/workflowRoutes").router);
app.use("/api", require("./routes/documentImportRoutes"));

// ==============================
// API PPEPP
// ==============================

// Route Penetapan

// Route Pelaksanaan (belum dibuat)

// Route Evaluasi (belum dibuat)

// Route Pengendalian (belum dibuat)

// Route Peningkatan (belum dibuat)

// ==============================
// PUBLIC API
// ==============================

app.use("/api/public", require("./routes/publicRoutes"));

// ==============================
// 404 NOT FOUND
// ==============================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Endpoint tidak ditemukan"
    });
});

// ==============================
// GLOBAL ERROR HANDLER
// ==============================

app.use((error, req, res, next) => {
    console.error("Server error:", error.code || "UNKNOWN");

    if (res.headersSent) {
        return next(error);
    }

    const errorStatus = error.status || error.statusCode;

    const status =
        Number.isInteger(errorStatus) && errorStatus >= 400 && errorStatus < 500 ? errorStatus : 500;

    res.status(status).json({
        success: false,
        message:
            status === 413
                ? "Ukuran permintaan terlalu besar"
                : status < 500
                  ? "Permintaan tidak valid"
                  : "Terjadi kesalahan pada server"
    });
});

// ==============================
// START SERVER
// ==============================

const PORT = process.env.PORT || 5000;

module.exports = app;
if (require.main === module)
    app.listen(PORT, () => {
        console.log("========================================");
        console.log("         SIMUTU UIS BACKEND");
        console.log("========================================");
        console.log(`Server  : http://localhost:${PORT}`);
        console.log(`Health  : http://localhost:${PORT}/api/health`);
        console.log(`Login   : http://localhost:${PORT}/api/auth/login`);
        console.log(`Profile : http://localhost:${PORT}/api/auth/me`);
        console.log(`Users   : http://localhost:${PORT}/api/users`);
        console.log(`Roles   : http://localhost:${PORT}/api/roles`);
        console.log("========================================");
    });

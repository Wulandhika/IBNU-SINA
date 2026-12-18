const express = require("express");
const { rateLimit } = require("express-rate-limit");

const authController = require("../controllers/authController");

const { authenticate } = require("../middleware/authMiddleware");

const router = express.Router();

// Membatasi percobaan login
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Terlalu banyak percobaan login. Coba lagi nanti."
    }
});

// Endpoint login
router.post("/login", loginLimiter, authController.login);

// Endpoint profil pengguna
router.get("/me", authenticate, authController.me);

module.exports = router;

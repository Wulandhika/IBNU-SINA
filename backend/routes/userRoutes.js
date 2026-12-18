const express = require("express");

const userController = require("../controllers/userController");

const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// Middleware khusus Super Admin
const adminOnly = [authenticate, authorizeRoles("super_admin")];

// GET daftar role
router.get("/roles", ...adminOnly, userController.getAllRoles);

// GET daftar pengguna
router.get("/users", ...adminOnly, userController.getAllUsers);

// GET detail pengguna
router.get("/users/:id", ...adminOnly, userController.getUserById);

// POST membuat akun internal
router.post("/users", ...adminOnly, userController.createUser);

router.put("/users/:id", ...adminOnly, userController.update("edit"));
router.patch("/users/:id/status", ...adminOnly, userController.update("status"));
router.patch("/users/:id/reset-password", ...adminOnly, userController.update("reset"));

module.exports = router;

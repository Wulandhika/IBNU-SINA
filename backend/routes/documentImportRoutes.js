const express = require("express");
const multer = require("multer");
const { rateLimit } = require("express-rate-limit");
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");
const controller = require("../controllers/documentImportController");
const { LIMITS } = require("../services/documentProcessing/validate");

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LIMITS.uploadBytes, files: 1, fields: 4, fieldSize: 8192, parts: 5 }
});
const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Batas upload dokumen tercapai. Coba lagi nanti." }
});
const admin = [authenticate, authorizeRoles("super_admin")];

router.post("/document-imports", ...admin, uploadLimiter, upload.single("file"), (req, res, next) => {
    if (!req.file) return res.status(400).json({ success: false, message: "Pilih file DOCX, PDF, atau XLSX" });
    return controller.preview(req, res, next);
});
router.get("/document-imports", ...admin, controller.list);
router.get("/document-imports/:id", ...admin, controller.detail);
router.patch("/document-imports/:id/rows", ...admin, controller.correct);
router.delete("/document-imports/:id/rows/:rowId", ...admin, controller.removeRow);
router.post("/document-imports/:id/confirm", ...admin, controller.confirm);
router.post("/document-imports/:id/cancel", ...admin, controller.cancel);

router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
            success: false,
            message: error.code === "LIMIT_FILE_SIZE" ? "Ukuran file maksimum 10 MB" : "Multipart upload tidak valid"
        });
    }
    next(error);
});

module.exports = router;

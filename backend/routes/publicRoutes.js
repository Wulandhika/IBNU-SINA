const pool = require("../config/database");
const router = require("express").Router();
const { categories } = require("../services/summary");
for (const category of categories) {
    router.get("/" + category, async (req, res, next) => {
        try {
            const { page = "1", limit = "20" } = req.query;
            if (
                ![page, limit].every((s) => typeof s === "string" && /^[1-9]\d{0,6}$/.test(s)) ||
                Number(limit) > 100
            )
                return res.status(400).json({ success: false, message: "Parameter tidak valid" });
            const result = await pool.query(
                `SELECT id,title,content,published_at FROM public.publications
                WHERE category=$1 AND withdrawn_at IS NULL AND published_at<=now()
                ORDER BY published_at DESC,id DESC LIMIT $2 OFFSET $3`,
                [category, Number(limit), (Number(page) - 1) * Number(limit)]
            );
            res.set("Cache-Control", "no-store").json({
                success: true,
                message: "Informasi publik",
                page: Number(page),
                limit: Number(limit),
                data: result.rows
            });
        } catch (e) {
            if (e.code === "42P01")
                return res.status(503).json({ success: false, message: "Publikasi belum tersedia" });
            next(e);
        }
    });
}
module.exports = router;

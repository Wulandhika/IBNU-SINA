const router = require("express").Router();
const { authenticate } = require("../middleware/authMiddleware");
const { execute } = require("../services/workflow");
const specs = [];
function register(method, path, table, fields, handle, admin = true, requires = "office_terms") {
    const spec = { method, path, table, fields: fields.split(" ").filter(Boolean), handle, admin, requires };
    specs.push(spec);
    router[method.toLowerCase()](path, authenticate, async (req, res, next) => {
        try {
            const data = await execute(req, spec);
            res.status(method === "POST" ? 201 : 200).json({
                success: true,
                message: "Permintaan berhasil",
                total: Array.isArray(data) ? data.length : undefined,
                data
            });
        } catch (e) {
            const status =
                e.status ||
                { 23505: 409, 23503: 409, 23514: 400, 23502: 400, 22003: 400, 22001: 400, "22P02": 400 }[
                    e.code
                ];
            if (!status) return next(e);
            res.status(status).json({
                success: false,
                message: e.status ? e.message : status === 409 ? "Konflik data" : "Input tidak valid"
            });
        }
    });
}
require("../services/offices")(register);
require("../services/years")(register);
require("../services/standards")(register);
require("../services/reports")(register);
require("../services/evaluation")(register);
require("../services/ami")(register);
require("../services/followUp")(register);
require("../services/summary").registerViews(register);
module.exports = { router, specs };

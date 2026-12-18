const imports = require("../services/documentImports");

function send(action, status = 200) {
    return async (req, res, next) => {
        try {
            const data = await action(req);
            res.status(status).json({ success: true, message: "Permintaan berhasil", data });
        } catch (error) {
            if (error.code) console.error("Document import database error:", error.code, error.constraint || "", error.column || "");
            const mapped = error.status || {
                23505: 409, 23503: 409, 23514: 400, 23502: 400,
                22001: 400, "22P02": 400
            }[error.code];
            if (mapped) return res.status(mapped).json({ success: false, message: error.status ? error.message : mapped === 409 ? "Konflik data" : "Input tidak valid" });
            next(error);
        }
    };
}

module.exports = {
    preview: send((req) => imports.preview(req.actor, {
        file: req.file,
        period_id: req.body.period_id,
        document_title: req.body.document_title,
        document_category: req.body.document_category,
        source_url: req.body.source_url
    }), 201),
    list: send((req) => imports.list(req.actor, req.query.period_id)),
    detail: send((req) => imports.get(req.actor, req.params.id)),
    correct: send((req) => imports.correct(req.actor, req.params.id, req.body)),
    removeRow: send((req) => imports.removeRow(req.actor, req.params.id, req.params.rowId)),
    confirm: send((req) => imports.confirm(req.actor, req.params.id)),
    cancel: send((req) => imports.cancel(req.actor, req.params.id))
};

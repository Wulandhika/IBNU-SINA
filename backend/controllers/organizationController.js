const service = require("../services/organizationService");

const mapping = require("../services/programUnitService");

function endpoint(resource, action) {
    return async (req, res, next) => {
        try {
            if (action === "mapping") {
                const data =
                    req.method === "PUT"
                        ? await mapping.assign(req.params.id, req.body, req.actor)
                        : await mapping.read(req.params.id);
                return res.json({ success: true, message: "Status pemetaan prodi", data });
            }
            if (action === "list") {
                const page = await service.list(resource, req.query);
                return res.json({ success: true, message: "Daftar organisasi berhasil diambil", ...page });
            }
            const data =
                action === "detail"
                    ? await service.detail(resource, req.params.id)
                    : await service.save(resource, req.actor, req.body, req.params.id);
            const message =
                action === "detail" ? "Data organisasi berhasil diambil" : "Data organisasi disimpan";
            return res.status(action === "create" ? 201 : 200).json({ success: true, message, data });
        } catch (error) {
            if (["programs_unit_faculty_fk", "programs_unit_requires_faculty"].includes(error.constraint))
                return res
                    .status(409)
                    .json({ success: false, message: "Perubahan bertentangan dengan pemetaan prodi" });
            if (error.code === "23505")
                return res.status(409).json({ success: false, message: "Kode sudah digunakan" });
            if (error.code === "23503")
                return res
                    .status(400)
                    .json({ success: false, message: "Referensi organisasi tidak ditemukan" });
            if ([400, 403, 404, 409, 503].includes(error.status))
                return res.status(error.status).json({ success: false, message: error.message });
            next(error);
        }
    };
}

module.exports = { endpoint };

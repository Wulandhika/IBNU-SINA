const router = require("express").Router();
const { authenticate, authorizeRoles } = require("../middleware/authMiddleware");
const { resources } = require("../services/organizationService");
const { endpoint } = require("../controllers/organizationController");

const adminOnly = [authenticate, authorizeRoles("super_admin")];
for (const [path, resource] of Object.entries(resources)) {
    router.get("/" + path, ...adminOnly, endpoint(resource, "list"));
    router.get("/" + path + "/:id", ...adminOnly, endpoint(resource, "detail"));
    router.post("/" + path, ...adminOnly, endpoint(resource, "create"));
    router.put("/" + path + "/:id", ...adminOnly, endpoint(resource, "edit"));
}

const mapping = endpoint(resources["study-programs"], "mapping");
router.get("/study-programs/:id/unit", ...adminOnly, mapping);
router.put("/study-programs/:id/unit", ...adminOnly, mapping);

module.exports = router;

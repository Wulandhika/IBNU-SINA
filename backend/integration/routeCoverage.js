const fs = require("node:fs");

const entries = [];
function addRouter(instance, prefix = "") {
    const router = instance.router || instance;
    for (const layer of router.stack) {
        if (!layer.route) continue;
        for (const method of Object.keys(layer.route.methods)) entries.push({ method: method.toUpperCase(), path: prefix + layer.route.path });
    }
}
addRouter(require("../routes/authRoutes"), "/auth");
addRouter(require("../routes/userRoutes"));
addRouter(require("../routes/organizationRoutes"));
addRouter(require("../routes/workflowRoutes"));
addRouter(require("../routes/documentImportRoutes"));
addRouter(require("../routes/publicRoutes"), "/public");
entries.push({ method: "GET", path: "/" }, { method: "GET", path: "/health" });

const seen = new Map();
function record(method, url, status) {
    const pathname = new URL(url, "http://localhost").pathname.replace(/^\/api(?=\/|$)/, "") || "/";
    const match = entries.find((entry) => entry.method === method.toUpperCase() && new RegExp("^" + entry.path.split("/").map((part) => part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/") + "$").test(pathname));
    if (!match) return;
    const key = `${match.method} ${match.path}`;
    if (!seen.has(key)) seen.set(key, new Set());
    seen.get(key).add(Number(status));
    if (process.env.SIMUTU_COVERAGE_PATH) fs.appendFileSync(process.env.SIMUTU_COVERAGE_PATH, JSON.stringify({ endpoint: key, status: Number(status) }) + "\n", { encoding: "utf8" });
}

function report() {
    const successful = [...seen].filter(([, statuses]) => [...statuses].some((status) => status >= 200 && status < 300)).length;
    console.log(`QA route requests=${seen.size}; route with 2xx=${successful}`);
}

module.exports = { entries, record, report };

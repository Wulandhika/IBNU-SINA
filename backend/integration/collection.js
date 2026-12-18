// Jalankan dari root backend. Tidak membuka koneksi database.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { specs } = require("../routes/workflowRoutes");
const { categories } = require("../services/summary");
const { resources } = require("../services/organizationService");
const routes = [];
function add(method, path, fields = "", admin = true) {
    routes.push({ method, path, fields: fields.split(" ").filter(Boolean), admin });
}
add("GET", "/", "", false);
add("GET", "/health", "", false);
add("POST", "/auth/login", "email password", false);
add("GET", "/auth/me", "", false);
add("GET", "/roles");
add("GET", "/users");
add("GET", "/users/:id");
add("POST", "/users", "full_name email password role unit_id program_id");
add("PUT", "/users/:id", "full_name email role unit_id program_id");
add("PATCH", "/users/:id/status", "is_active");
add("PATCH", "/users/:id/reset-password", "password");
for (const [name, r] of Object.entries(resources)) {
    const fields = Object.keys(r.fields).join(" ");
    add("GET", "/" + name);
    add("GET", "/" + name + "/:id");
    add("POST", "/" + name, fields);
    add("PUT", "/" + name + "/:id", fields);
}
add("GET", "/study-programs/:id/unit");
add("PUT", "/study-programs/:id/unit", "unit_id");
routes.push(...specs);
for (const [method, path, fields, customStatus] of [
    ["POST", "/document-imports", "", 201],
    ["GET", "/document-imports", "", 200],
    ["GET", "/document-imports/:id", "", 200],
    ["PATCH", "/document-imports/:id/rows", "rows", 200],
    ["DELETE", "/document-imports/:id/rows/:rowId", "", 200],
    ["POST", "/document-imports/:id/confirm", "", 200],
    ["POST", "/document-imports/:id/cancel", "", 200]
]) routes.push({ method, path, fields: fields.split(" ").filter(Boolean), admin: true, customStatus });
for (const cat of categories) add("GET", "/public/" + cat, "", false);
const v = (key) => "{{" + key + "}}";
const ids = {
    users: "user",
    faculties: "faculty",
    "study-programs": "program",
    units: "unit",
    positions: "position",
    periods: "period",
    standards: "standard",
    "standard-assignments": "assignment",
    implementations: "implementation",
    realizations: "realization",
    evaluations: "evaluation",
    ami: "schedule",
    "corrective-actions": "action",
    publications: "publication",
    "document-imports": "document_import"
};
const examples = {
    email: v("email"),
    password: v("password"),
    is_active: false,
    role: "kepala_unit",
    previous_term_id: null,
    ends_on: null,
    annual_start: 2027,
    degree_level: "S1",
    parent_id: null,
    unit_type: "simulasi",
    faculty_code: "SIM-F",
    program_code: "SIM-P",
    unit_code: "SIM-U",
    standard_code: "SIM-S",
    indicator_code: "SIM-I",
    measurement_unit: "hari",
    measurement_method: "Durasi dari pengajuan sampai selesai",
    realization_value: 2,
    assignments: [
        {
            unit_id: v("unit_id"),
            version_id: v("version_id"),
            targets: [{ indicator_id: v("indicator_id"), target_value: 3 }]
        }
    ],
    realizations: [{ indicator_id: v("indicator_id"), realization_value: 2, notes: "Simulasi" }],
    url: "https://drive.google.com/file/d/simulasi/view",
    request_id: v("request_id"),
    confirm_regeneration: false,
    details: [{ realization_id: v("realization_id"), notes: "Simulasi", findings: "Catatan simulasi" }],
    rows: [{ id: v("import_row_id"), standard_code: "SIM-STD-01", standard_name: "Standar Simulasi", standard_statement: "Pernyataan simulasi", indicator_name: "Indikator simulasi", target_value_text: "100", unit_ids: [v("unit_id")] }],
    questions: ["Apakah laporan memiliki bukti?"],
    audit_date: "2026-12-18",
    due_date: "2027-02-28",
    proposed_target: 2,
    category: "news",
    confirmed: false
};
function describe(s) {
    const p = s.path,
        group = p.split("/")[1];
    const pub = ["/", "/auth/login", "/health"].includes(p) || p.startsWith("/public/");
    const scope = pub
        ? "Publik"
        : s.admin
          ? "Super Admin"
          : ["auth", "periods", "my-terms"].includes(group)
            ? "Internal"
            : group === "ami"
              ? "Auditor ditugaskan"
              : group === "evaluations"
                ? "Evaluator ditugaskan"
                : ["dashboard", "reports"].includes(group)
                  ? "Jabatan atau penugasan"
                  : "Pejabat unit";
    const access =
        scope + (!pub && !s.admin && scope !== "Internal" && s.method === "GET" ? " atau Super Admin" : "");
    const status = s.customStatus ?? (s.method === "POST" && p !== "/auth/login" ? 201 : 200);
    let query = "";
    if (s.method === "GET") {
        if (/^\/(users|units|faculties|study-programs)$/.test(p)) query = "?page=1&limit=20&search=";
        if (p.startsWith("/public/")) query = "?page=1&limit=20";
        if (p === "/indicators") query = "?version_id=" + v("version_id");
        if (p === "/document-imports") query = "?period_id=" + v("period_id");
    }
    const path = p.replace(":id", v(ids[group] + "_id")).replace(":rowId", v("import_row_id")).replace(":report", v("implementation_id"));
    const url = v("base_url") + (p === "/" ? "/" : "/api" + path) + query;
    const body = {};
    for (const k of s.fields)
        body[k] = Object.hasOwn(examples, k) ? examples[k] : k.endsWith("_id") ? v(k) : "Simulasi " + k;
    if (group === "users") {
        if (s.method === "POST") {
            body.email = v("new_email");
            body.password = v("new_password");
        }
        if (p.endsWith("reset-password")) body.password = v("new_password");
        if ("program_id" in body) body.program_id = null;
    }
    if (p === "/corrective-actions") delete body.finding_id;
    if (p === "/positions/:id/terms" && s.method === "POST") body.previous_term_id = null;
    const request = {
        method: s.method,
        url,
        description: access + ". Target sukses " + status + ". Lihat docs/API.md.",
        auth: pub
            ? { type: "noauth" }
            : { type: "bearer", bearer: [{ key: "token", value: v("token"), type: "string" }] },
        header: []
    };
    if (s.method !== "GET") {
        if (p === "/document-imports" && s.method === "POST") {
            request.body = { mode: "formdata", formdata: [
                { key: "period_id", value: v("period_id"), type: "text" },
                { key: "document_title", value: "Simulasi Penetapan", type: "text" },
                { key: "document_category", value: "standar mutu", type: "text" },
                { key: "file", type: "file", src: "" }
            ] };
            request.description = "Pilih file .docx, .pdf, atau .xlsx; jangan menambahkan header Content-Type secara manual. Lihat docs/DOCUMENT-PROCESSING.md.";
        } else {
            request.header.push({ key: "Content-Type", value: "application/json" });
            request.body = {
            mode: "raw",
            raw: JSON.stringify(body, null, 2),
            options: { raw: { language: "json" } }
            };
        }
    }
    const item = { name: s.method + " " + p, request };
    if (p === "/auth/login")
        item.event = [
            {
                listen: "test",
                script: {
                    type: "text/javascript",
                    exec: [
                        "pm.environment.unset('token');",
                        "if (pm.response.code === 200) pm.environment.set('token',pm.response.json().data.token);"
                    ]
                }
            }
        ];
    return { item, access, status, group: group || "health" };
}
const groups = new Map();
const index = [
    "# Daftar endpoint SIMUTU",
    "",
    "Semua path berawalan `/api` kecuali `/`. Contoh body lengkap tersedia dalam koleksi Postman. Lihat [panduan](API.md).",
    "",
    "| Method | Path | Akses | Sukses | Field body |",
    "|---|---|---|---|---|"
];
for (const s of routes) {
    const { item, access, status, group } = describe(s);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
    index.push(
        "| " + [s.method, "`" + s.path + "`", access, status, s.fields.join(", ") || "-"].join(" | ") + " |"
    );
}
const collection = {
    info: {
        name: "SIMUTU UIS | Local",
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },
    variable: [{ key: "base_url", value: "http://localhost:5000" }],
    item: [...groups].map(([name, item]) => ({ name, item }))
};
const actual = [];
for (const [group, prefix] of Object.entries({
    auth: "/auth",
    user: "",
    organization: "",
    workflow: "",
    public: "/public"
})) {
    const instance = require("../routes/" + group + "Routes");
    for (const layer of (instance.router || instance).stack) {
        if (layer.route)
            for (const method of Object.keys(layer.route.methods))
                actual.push(method.toUpperCase() + " " + prefix + layer.route.path);
    }
}
for (const layer of require("../routes/documentImportRoutes").stack)
    if (layer.route)
        for (const method of Object.keys(layer.route.methods))
            actual.push(method.toUpperCase() + " " + layer.route.path);
for (const l of require("../server").router.stack)
    if (l.route) actual.push("GET " + l.route.path.replace(/^\/api\//, "/"));
assert.deepEqual(actual.sort(), routes.map((s) => s.method + " " + s.path).sort());
fs.writeFileSync("docs/SIMUTU.postman_collection.json", JSON.stringify(collection, null, 2) + "\n");
fs.writeFileSync("docs/ENDPOINTS.md", index.join("\n") + "\n");
console.log(actual.length, "routes matched");

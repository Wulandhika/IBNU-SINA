const { check, id, forbidden, str } = require("./workflow");
function amount(n) {
    check(
        (typeof n === "number" || typeof n === "string") && /^-?\d{1,13}(\.\d{1,2})?$/.test(String(n)),
        "Nilai numerik maksimal 13 digit dan 2 desimal"
    );
    return String(n);
}
function drive(value) {
    const raw = str(value, 2048);
    let url;
    try {
        url = new URL(raw);
    } catch {
        check(false, "URL tidak valid");
    }
    check(
        url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            !url.port &&
            ["drive.google.com", "docs.google.com"].includes(url.hostname) &&
            /^\/(file\/d|drive\/(u\/\d+\/)?folders|document\/d|spreadsheets\/d|presentation\/d|forms\/d)\/[\w-]+/.test(
                url.pathname
            ),
        "Gunakan tautan HTTPS Google Drive atau Docs"
    );
    return url.href;
}
async function period(c, key, writing = false) {
    const p = await c.one(
        `SELECT id,academic_year,status='active' AND current_date BETWEEN start_date AND end_date AS current_cycle
        FROM periods WHERE annual_start IS NOT NULL AND
        (id=$1 OR ($1 IS NULL AND status='active' AND current_date BETWEEN start_date AND end_date))`,
        [key === undefined ? null : id(key)]
    );
    if (writing) check(p.current_cycle, "Periode terkunci", 409);
    return p.id;
}
function owners(c) {
    return c.terms.filter((t) =>
        ["dekan", "kaprodi", "kepala_unit", "rektor", "kepala_lpmi"].includes(t.role_name)
    );
}
function scope(c) {
    const keys = owners(c).map((t) => t.unit_id);
    if (!c.admin && !keys.length) forbidden();
    if (c.query.unit_id !== undefined) {
        const key = id(c.query.unit_id);
        if (!c.admin && !keys.includes(key)) forbidden();
        return [key];
    }
    return c.admin ? null : keys;
}
async function matrix(c) {
    const units = scope(c);
    const p = await period(c, c.query.period_id);
    const key = c.params.id ? id(c.params.id) : null;
    const data = await c.rows(
        `SELECT a.id,a.unit_id,u.unit_name,a.period_id,a.standard_id,a.version_id,
        s.standard_code,s.standard_name,s.standard_category,v.standard_statement,v.version_number,a.status,
        i.id AS indicator_id,i.indicator_name,i.measurement_method,i.measurement_unit,t.target_value,
        m.id AS implementation_id,m.status AS report_status,r.realization_value
        FROM standard_assignments a JOIN organizational_units u ON u.id=a.unit_id
        JOIN quality_standards s ON s.id=a.standard_id JOIN standard_versions v ON v.id=a.version_id
        JOIN standard_targets t ON t.assignment_id=a.id JOIN standard_indicators i ON i.id=t.indicator_id
        LEFT JOIN implementations m ON m.standard_id=a.standard_id AND m.unit_id=a.unit_id AND m.period_id=a.period_id
        LEFT JOIN indicator_realizations r ON r.implementation_id=m.id AND r.indicator_id=i.id
        WHERE a.period_id=$1 AND ($2::bigint[] IS NULL OR a.unit_id=ANY($2))
        AND ($3::bigint IS NULL OR a.id=$3) ORDER BY a.id,i.id`,
        [p, units, key]
    );
    if (key) check(data.length, "Penugasan tidak ditemukan", 404);
    return data;
}
module.exports = { drive, amount, period, scope, owners, matrix };

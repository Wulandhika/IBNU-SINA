const { id, str, check } = require("./workflow");
const { matrix, period, scope, amount, drive } = require("./scope");
module.exports = (register) => {
    const add = (...a) => register(...a);
    function route(method, path, table, fields, handle, admin = true) {
        add(method, path, table, fields, handle, admin, "standard_assignments");
    }
    route(
        "POST",
        "/standards",
        "quality_standards",
        "standard_code standard_name standard_category standard_statement",
        async ({ one, body: b, uid }) => {
            const text = str(b.standard_statement);
            const s = await one(
                `INSERT INTO quality_standards(standard_code,standard_name,standard_category,standard_statement,created_by)
            VALUES($1,$2,$3,$4,$5) RETURNING id`,
                [
                    str(b.standard_code, 50),
                    str(b.standard_name, 255),
                    str(b.standard_category, 100),
                    text,
                    uid
                ]
            );
            return one(
                `INSERT INTO standard_versions(standard_id,standard_statement,version_number,created_by)
            VALUES($1,$2,1,$3) RETURNING *`,
                [s.id, text, uid]
            );
        }
    );
    route(
        "POST",
        "/standards/:id/versions",
        "standard_versions",
        "standard_statement",
        ({ one, params, body, uid }) =>
            one(
                `
        INSERT INTO standard_versions(standard_id,standard_statement,version_number,created_by)
        SELECT $1,$2,coalesce(max(version_number),0)+1,$3 FROM standard_versions WHERE standard_id=$1 RETURNING *`,
                [id(params.id), str(body.standard_statement), uid]
            )
    );
    route("GET", "/standards", "standard_versions", "", ({ rows }) =>
        rows(`SELECT s.standard_code,s.standard_name,s.standard_category,v.*
        FROM quality_standards s JOIN standard_versions v ON v.standard_id=s.id ORDER BY s.id,v.version_number`)
    );
    route(
        "POST",
        "/indicators",
        "standard_indicators",
        "version_id indicator_code indicator_name measurement_unit measurement_method",
        async ({ body: b, one, rows }) => {
            const version = id(b.version_id);
            check(
                !(await rows("SELECT 1 FROM standard_assignments WHERE version_id=$1", [version])).length,
                "Versi sudah ditugaskan",
                409
            );
            return one(
                `INSERT INTO standard_indicators(standard_id,version_id,indicator_code,indicator_name,measurement_unit,measurement_method,measurement_direction)
            SELECT standard_id,id,$2,$3,$4,$5,NULL FROM standard_versions WHERE id=$1 RETURNING *`,
                [
                    version,
                    str(b.indicator_code, 50),
                    str(b.indicator_name, 255),
                    str(b.measurement_unit, 50),
                    str(b.measurement_method)
                ]
            );
        }
    );
    route("GET", "/indicators", "standard_indicators", "", ({ rows, query }) =>
        rows("SELECT * FROM standard_indicators WHERE version_id=$1 ORDER BY id", [id(query.version_id)])
    );
    route("POST", "/standard-assignments", "standard_assignments", "period_id assignments", async (c) => {
        const p = await period(c, c.body.period_id, true);
        const list = c.body.assignments;
        check(Array.isArray(list) && list.length && list.length <= 200);
        const result = [];
        for (const item of list) {
            check(
                item &&
                    Object.keys(item).every((k) => ["unit_id", "version_id", "targets"].includes(k)) &&
                    Array.isArray(item.targets) &&
                    item.targets.length &&
                    item.targets.length <= 200
            );
            const a = await c.one(
                `INSERT INTO standard_assignments(period_id,unit_id,standard_id,version_id,assigned_by)
                SELECT $1,$2,standard_id,id,$4 FROM standard_versions WHERE id=$3 RETURNING *`,
                [p, id(item.unit_id), id(item.version_id), c.uid]
            );
            for (const target of item.targets) {
                check(
                    target && Object.keys(target).every((k) => ["indicator_id", "target_value"].includes(k))
                );
                await c.one(
                    `INSERT INTO standard_targets(assignment_id,version_id,indicator_id,unit_id,period_id,target_value)
                    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
                    [a.id, a.version_id, id(target?.indicator_id), a.unit_id, p, amount(target.target_value)]
                );
            }
            result.push(a);
        }
        return result;
    });
    for (const path of ["/standard-assignments", "/standard-assignments/:id", "/targets"])
        route("GET", path, "standard_assignments", "", matrix, false);
    route(
        "POST",
        "/documents",
        "documents",
        "period_id version_id document_title document_category url",
        async (c) => {
            const b = c.body;
            return c.one(
                `INSERT INTO documents(period_id,version_id,document_title,document_category,file_path,uploaded_by)
            VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
                [
                    await period(c, b.period_id, true),
                    id(b.version_id),
                    str(b.document_title, 255),
                    str(b.document_category, 100),
                    drive(b.url),
                    c.uid
                ]
            );
        }
    );
    route(
        "GET",
        "/documents",
        "documents",
        "",
        async (c) =>
            c.rows(
                `SELECT d.* FROM documents d WHERE d.period_id=$1 AND
        ($2::bigint[] IS NULL OR EXISTS(SELECT FROM standard_assignments a WHERE a.period_id=d.period_id
        AND a.version_id=d.version_id AND a.unit_id=ANY($2))) ORDER BY d.id`,
                [await period(c, c.query.period_id), scope(c)]
            ),
        false
    );
};

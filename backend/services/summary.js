const { period, matrix } = require("./scope");
const { termIds } = require("./evaluation");
const { check, str, id, forbidden } = require("./workflow");
const categories = ["profile", "news", "accreditations", "standards", "documents"];
const distinct = (data, key) => new Set(data.map((r) => r[key])).size;

async function report(c) {
    const p = await period(c, c.query.period_id);
    const ids = termIds(c);
    const reviewOnly = !c.admin && !c.terms.some((t) => t.role_name !== "auditor");
    if (reviewOnly && !ids.length) forbidden();
    const unit = c.query.unit_id === undefined ? null : id(c.query.unit_id);
    if (reviewOnly && unit) {
        const allowed = await c.rows(
            `SELECT FROM evaluations WHERE period_id=$1 AND unit_id=$2 AND evaluator_term_id=ANY($3::bigint[])
            UNION ALL SELECT FROM ami_schedules s JOIN ami_assignments a ON s.id=a.schedule_id
            WHERE s.period_id=$1 AND s.unit_id=$2 AND a.auditor_term_id=ANY($3::bigint[])`,
            [p, unit, ids]
        );
        if (!allowed.length) forbidden();
    }
    const data = reviewOnly ? [] : await matrix(c);
    const args = [p, c.admin, ids, unit];
    const evaluations = await c.rows(
        `SELECT id,unit_id,status,standard_id,evaluation_date,evaluation_result,recommendation
        FROM evaluations WHERE period_id=$1 AND ($2 OR evaluator_term_id=ANY($3::bigint[]))
        AND ($4::bigint IS NULL OR unit_id=$4) ORDER BY id`,
        args
    );
    const audits = await c.rows(
        `SELECT s.id,s.unit_id,s.audit_date,s.status,f.id AS finding_id,
        f.finding_description,f.recommendation FROM ami_schedules s LEFT JOIN ami_findings f ON s.id=f.schedule_id
        WHERE s.period_id=$1 AND ($2 OR EXISTS(SELECT FROM ami_assignments a WHERE a.schedule_id=s.id
        AND a.auditor_term_id=ANY($3::bigint[]))) AND ($4::bigint IS NULL OR s.unit_id=$4) ORDER BY s.id,f.id`,
        args
    );
    const actions = c.admin
        ? await c.rows(
              `SELECT ca.id,ca.status,ca.due_date,ca.responsible_unit_id FROM corrective_actions ca
        LEFT JOIN evaluation_details d ON ca.evaluation_detail_id=d.id LEFT JOIN evaluations e ON d.evaluation_id=e.id
        LEFT JOIN ami_findings f ON ca.finding_id=f.id LEFT JOIN ami_schedules s ON f.schedule_id=s.id
        WHERE coalesce(e.period_id,s.period_id)=$1 AND ($2::bigint IS NULL OR ca.responsible_unit_id=$2)`,
              [p, unit]
          )
        : null;
    const proposals = c.admin
        ? await c.rows(
              `SELECT id,status,unit_id,proposal_title FROM improvement_proposals
        WHERE period_id=$1 AND ($2::bigint IS NULL OR unit_id=$2)`,
              [p, unit]
          )
        : null;
    return {
        period_id: p,
        matrix: reviewOnly ? null : data,
        evaluations: c.admin || ids.length ? evaluations : null,
        audits: c.admin || ids.length ? audits : null,
        actions,
        proposals
    };
}
async function dashboard(c) {
    const r = await report(c);
    const m = r.matrix;
    const submitted = m?.filter((x) => x.report_status === "submitted");
    const units = new Set(
        [...(m || []), ...(r.audits || []), ...(r.evaluations || [])].map((x) => x.unit_id)
    );
    return {
        period_id: r.period_id,
        units_with_activity: units.size,
        achievements:
            submitted?.map((x) => ({
                unit_id: x.unit_id,
                indicator_id: x.indicator_id,
                target: x.target_value,
                realization: x.realization_value,
                measurement_unit: x.measurement_unit
            })) ?? null,
        standards: m ? distinct(m, "standard_id") : null,
        indicators: m ? distinct(m, "indicator_id") : null,
        assignments: m ? distinct(m, "id") : null,
        targets: m?.length ?? null,
        submitted: submitted ? distinct(submitted, "id") : null,
        reported_indicators: submitted?.filter((x) => x.realization_value !== null).length ?? null,
        evaluations: r.evaluations?.length ?? null,
        recorded: r.evaluations?.filter((e) => e.status === "recorded").length ?? null,
        findings: r.audits?.filter((a) => a.finding_id).length ?? null,
        corrective_actions: r.actions?.length ?? null,
        improvements: r.proposals?.length ?? null
    };
}
function registerViews(register) {
    const add = (m, path, table, fields, h, admin = false) =>
        register(m, path, table, fields, h, admin, "publications");
    add("GET", "/dashboard", "periods", "", dashboard);
    add("GET", "/reports", "periods", "", report);
    add(
        "POST",
        "/publications",
        "publications",
        "category title content approval_reference confirmed",
        async (c) => {
            const b = c.body;
            check(categories.includes(b.category) && b.confirmed === true, "Persetujuan publikasi wajib");
            const title = str(b.title, 255),
                content = str(b.content, 10000);
            check(
                !/(https?:|www\.|drive\.google|docs\.google|@|<|>)/i.test(title + content),
                "Hanya ringkasan teks publik"
            );
            return c.one(
                `INSERT INTO publications(category,title,content,approval_reference,published_by)
            VALUES($1,$2,$3,$4,$5) RETURNING id,category,title,published_at`,
                [b.category, title, content, str(b.approval_reference, 255), c.uid]
            );
        },
        true
    );
    add(
        "PATCH",
        "/publications/:id/withdraw",
        "publications",
        "",
        (c) =>
            c.one(
                `UPDATE publications SET withdrawn_at=now()
        WHERE id=$1 AND withdrawn_at IS NULL RETURNING id,withdrawn_at`,
                [id(c.params.id)]
            ),
        true
    );
}
module.exports = { registerViews, categories };

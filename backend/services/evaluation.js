const { check, id, str, forbidden } = require("./workflow");
const { period } = require("./scope");
const { detail } = require("./reports");

async function reviewer(c, term, unit, audit = false) {
    const person = await c.one(
        `SELECT t.user_id,p.unit_id,r.role_name FROM office_terms t
        JOIN positions p ON p.id=t.position_id JOIN roles r ON r.id=p.role_id
        JOIN users u ON u.id=t.user_id AND u.unit_id=p.unit_id
        JOIN user_roles ur ON ur.role_id=r.id AND ur.user_id=u.id
        WHERE t.id=$1 AND t.revoked_at IS NULL AND (t.ends_on IS NULL OR t.ends_on>=current_date) AND u.is_active`,
        [id(term)]
    );
    if (
        person.unit_id === unit ||
        !(audit ? ["auditor"] : ["auditor", "kepala_lpmi"]).includes(person.role_name)
    )
        forbidden();
    return person.user_id;
}
function termIds(c) {
    return c.terms.filter((t) => ["auditor", "kepala_lpmi"].includes(t.role_name)).map((t) => t.id);
}
async function assigned(c, write = false) {
    const e = await c.one(
        `SELECT * FROM evaluations WHERE id=$1 AND implementation_id IS NOT NULL
        AND ($2 OR (evaluator_id=$3 AND evaluator_term_id=ANY($4::bigint[])))`,
        [id(c.params.id), c.admin && !write, c.uid, termIds(c)]
    );
    if (write) {
        await period(c, e.period_id, true);
        if (!termIds(c).includes(e.evaluator_term_id) || c.terms.some((t) => t.unit_id === e.unit_id))
            forbidden();
    }
    return e;
}
module.exports = (register) => {
    const add = (m, path, table, fields, h, admin = false) =>
        register(m, path, table, fields, h, admin, "evaluation_ai_suggestions");
    add(
        "POST",
        "/evaluations",
        "evaluations",
        "implementation_id evaluator_term_id",
        async (c) => {
            const b = c.body;
            const r = await c.one(
                "SELECT * FROM implementations WHERE id=$1 AND assignment_id IS NOT NULL AND status='submitted'",
                [id(b.implementation_id)]
            );
            await period(c, r.period_id, true);
            const user = await reviewer(c, b.evaluator_term_id, r.unit_id);
            if (user === r.submitted_by) forbidden();
            return c.one(
                `INSERT INTO evaluations(implementation_id,standard_id,period_id,unit_id,evaluation_type,status,
            evaluator_id,evaluator_term_id,assigned_by) VALUES($1,$2,$3,$4,'formal','assigned',$5,$6,$7) RETURNING *`,
                [r.id, r.standard_id, r.period_id, r.unit_id, user, b.evaluator_term_id, c.uid]
            );
        },
        true
    );
    add("GET", "/evaluations", "evaluations", "", async (c) =>
        c.rows(
            `SELECT * FROM evaluations
        WHERE period_id=$1 AND implementation_id IS NOT NULL AND ($2 OR evaluator_term_id=ANY($3::bigint[])) ORDER BY id`,
            [await period(c, c.query.period_id), c.admin, termIds(c)]
        )
    );
    add("GET", "/evaluations/:id", "evaluations", "", async (c) => {
        const e = await assigned(c);
        return {
            ...e,
            report: await detail(c, e.implementation_id),
            details: await c.rows("SELECT * FROM evaluation_details WHERE evaluation_id=$1 ORDER BY id", [
                e.id
            ])
        };
    });
    add("PATCH", "/evaluations/:id", "evaluations", "evaluation_result recommendation details", async (c) => {
        const e = await assigned(c, true),
            b = c.body;
        check(e.status === "assigned", "Evaluasi sudah dicatat", 409);
        const report = await detail(c, e.implementation_id);
        check(Array.isArray(b.details) && b.details.length === report.indicators.length);
        for (const d of b.details) {
            check(d && Object.keys(d).every((k) => ["realization_id", "notes", "findings"].includes(k)));
            const key = id(d?.realization_id);
            const r = report.indicators.find((x) => x.id === key);
            check(r, "Realisasi tidak sesuai");
            await c.rows(
                `INSERT INTO evaluation_details(evaluation_id,realization_id,indicator_id,target_value,realization_value,notes,findings)
                VALUES($1,$2,$3,$4,$5,$6,$7)`,
                [
                    e.id,
                    r.id,
                    r.indicator_id,
                    r.target_value,
                    r.realization_value,
                    str(d.notes),
                    d.findings ? str(d.findings) : null
                ]
            );
        }
        return c.one(
            `UPDATE evaluations SET evaluation_result=$2,recommendation=$3,evaluation_date=current_date,
            status='recorded' WHERE id=$1 RETURNING *`,
            [e.id, str(b.evaluation_result), str(b.recommendation)]
        );
    });
    add("GET", "/evaluations/:id/ai-suggestions", "evaluation_ai_suggestions", "", async (c) =>
        c.rows("SELECT * FROM evaluation_ai_suggestions WHERE evaluation_id=$1 ORDER BY id", [
            (await assigned(c)).id
        ])
    );
    add(
        "POST",
        "/evaluations/:id/ai-suggestions",
        "evaluation_ai_suggestions",
        "request_id confirm_regeneration",
        async (c) => {
            const e = await assigned(c, true);
            check(e.status === "assigned", "Evaluasi sudah dicatat", 409);
            const key = str(c.body.request_id, 80);
            const prev = await c.rows(
                "SELECT request_id FROM evaluation_ai_suggestions WHERE evaluation_id=$1",
                [e.id]
            );
            check(!prev.some((x) => x.request_id === key), "Permintaan duplikat", 409);
            check(
                !prev.length || c.body.confirm_regeneration === true,
                "Konfirmasi regenerasi diperlukan",
                409
            );
            const { provider, text } = require("./suggestionProvider").generate(
                (await detail(c, e.implementation_id)).indicators
            );
            return c.one(
                `INSERT INTO evaluation_ai_suggestions(evaluation_id,generated_by,provider,suggestion_text,request_id)
            VALUES($1,$2,$3,$4,$5) RETURNING *`,
                [e.id, c.uid, provider, text, key]
            );
        }
    );
};
module.exports.reviewer = reviewer;
module.exports.termIds = termIds;

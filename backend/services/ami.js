const { id, str, date, forbidden } = require("./workflow");
const { period } = require("./scope");
const { reviewer, termIds } = require("./evaluation");
const { detail } = require("./reports");
async function schedule(c, write = false) {
    const s = await c.one(
        `SELECT s.* FROM ami_schedules s WHERE s.id=$1 AND EXISTS(
        SELECT FROM ami_assignments a WHERE a.schedule_id=s.id AND a.auditor_term_id IS NOT NULL
        AND ($2 OR (a.auditor_id=$3 AND a.auditor_term_id=ANY($4::bigint[]))))`,
        [id(c.params.id), c.admin && !write, c.uid, termIds(c)]
    );
    if (write) await period(c, s.period_id, true);
    return s;
}
module.exports = (register) => {
    const add = (m, path, table, fields, h, admin = false) =>
        register(m, path, table, fields, h, admin, "instruments_schedule");
    add(
        "POST",
        "/ami",
        "ami_schedules",
        "period_id unit_id schedule_name audit_date auditor_term_id questions",
        async (c) => {
            const b = c.body;
            const p = await period(c, b.period_id, true),
                unit = id(b.unit_id);
            const user = await reviewer(c, b.auditor_term_id, unit, true);
            const s = await c.one(
                `INSERT INTO ami_schedules(schedule_name,period_id,unit_id,audit_date,created_by)
            SELECT $1,id,$3,$4::date,$5 FROM periods WHERE id=$2 AND $4::date BETWEEN start_date AND end_date RETURNING *`,
                [str(b.schedule_name, 200), p, unit, date(b.audit_date), c.uid]
            );
            await c.rows(
                "INSERT INTO ami_assignments(schedule_id,auditor_id,auditor_term_id) VALUES($1,$2,$3)",
                [s.id, user, b.auditor_term_id]
            );
            require("./workflow").check(
                Array.isArray(b.questions) && b.questions.length && b.questions.length <= 100
            );
            for (const question of b.questions)
                await c.rows("INSERT INTO ami_instruments(schedule_id,audit_question) VALUES ($1,$2)", [
                    s.id,
                    str(question)
                ]);
            return s;
        },
        true
    );
    add("GET", "/ami", "ami_schedules", "", async (c) =>
        c.rows(
            `SELECT s.* FROM ami_schedules s WHERE s.period_id=$1 AND EXISTS(
        SELECT FROM ami_assignments a WHERE a.schedule_id=s.id AND a.auditor_term_id IS NOT NULL
        AND ($2 OR a.auditor_term_id=ANY($3::bigint[]))) ORDER BY s.id`,
            [await period(c, c.query.period_id), c.admin, termIds(c)]
        )
    );
    add("GET", "/ami/:id", "ami_schedules", "", async (c) => {
        const s = await schedule(c);
        return {
            ...s,
            instruments: await c.rows("SELECT * FROM ami_instruments WHERE schedule_id=$1", [s.id]),
            findings: await c.rows("SELECT * FROM ami_findings WHERE schedule_id=$1", [s.id]),
            reports: await c.rows(
                "SELECT id,standard_id FROM implementations WHERE unit_id=$1 AND period_id=$2 AND status='submitted' AND assignment_id IS NOT NULL",
                [s.unit_id, s.period_id]
            )
        };
    });
    add("GET", "/ami/:id/reports/:report", "implementations", "", async (c) => {
        const s = await schedule(c);
        const r = await c.one(
            `SELECT id FROM implementations WHERE id=$1 AND period_id=$2 AND unit_id=$3
            AND status='submitted' AND assignment_id IS NOT NULL`,
            [id(c.params.report), s.period_id, s.unit_id]
        );
        return detail(c, r.id);
    });
    add(
        "POST",
        "/ami/:id/findings",
        "ami_findings",
        "instrument_id finding_description recommendation",
        async (c) => {
            const s = await schedule(c, true),
                b = c.body;
            if (c.terms.some((t) => t.unit_id === s.unit_id)) forbidden();
            return c.one(
                `INSERT INTO ami_findings(schedule_id,instrument_id,finding_description,recommendation,auditor_id)
            SELECT schedule_id,id,$3,$4,$5 FROM ami_instruments WHERE schedule_id=$1 AND id=$2 RETURNING *`,
                [s.id, id(b.instrument_id), str(b.finding_description), str(b.recommendation), c.uid]
            );
        }
    );
};

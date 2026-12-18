const { id, str, date, check } = require("./workflow");
const { period, drive, amount } = require("./scope");
// Konservatif sampai SOP disetujui. Super Admin hanya merekam draf administratif.
const origin = `FROM corrective_actions ca
 LEFT JOIN ami_findings f ON ca.finding_id=f.id LEFT JOIN ami_schedules s ON s.id=f.schedule_id
 LEFT JOIN evaluation_details d ON ca.evaluation_detail_id=d.id LEFT JOIN evaluations e ON e.id=d.evaluation_id`;
async function action(c, key) {
    const row = await c.one(
        `SELECT ca.*,coalesce(e.period_id,s.period_id) AS period_id,e.id AS evaluation_id
        ${origin} WHERE ca.id=$1 AND ca.created_by IS NOT NULL`,
        [id(key)]
    );
    await period(c, row.period_id, true);
    return row;
}
module.exports = (register) => {
    const add = (m, path, t, f, h) => register(m, path, t, f, h, true, "proposals_period_unit");
    add(
        "POST",
        "/corrective-actions",
        "corrective_actions",
        "finding_id evaluation_detail_id responsible_user_id due_date root_cause corrective_action",
        async (c) => {
            const b = c.body;
            check((b.finding_id != null) !== (b.evaluation_detail_id != null));
            const src =
                b.finding_id != null
                    ? await c.one(
                          `SELECT s.period_id,s.unit_id FROM ami_findings f JOIN ami_schedules s ON s.id=f.schedule_id WHERE f.id=$1`,
                          [id(b.finding_id)]
                      )
                    : await c.one(
                          `SELECT e.period_id,e.unit_id FROM evaluation_details d JOIN evaluations e ON e.id=d.evaluation_id
                WHERE d.id=$1 AND e.status='recorded' AND btrim(d.findings)<>''`,
                          [id(b.evaluation_detail_id)]
                      );
            await period(c, src.period_id, true);
            return c.one(
                `INSERT INTO corrective_actions(finding_id,evaluation_detail_id,responsible_unit_id,responsible_user_id,
            due_date,root_cause,corrective_action,status,created_by)
            SELECT $1,$2,$3,id,$5,$6,$7,'draft',$8 FROM users WHERE id=$4 AND is_active AND unit_id=$3 RETURNING *`,
                [
                    b.finding_id ?? null,
                    b.evaluation_detail_id ?? null,
                    src.unit_id,
                    id(b.responsible_user_id),
                    date(b.due_date),
                    str(b.root_cause),
                    str(b.corrective_action),
                    c.uid
                ]
            );
        }
    );
    add("GET", "/corrective-actions", "corrective_actions", "", async (c) =>
        c.rows(
            `
        SELECT ca.*,
        ARRAY(SELECT ev.file_path FROM follow_up_evidence ev WHERE ev.corrective_action_id=ca.id) AS links,
        ARRAY(SELECT v.verification_notes FROM follow_up_verifications v WHERE v.corrective_action_id=ca.id) AS verification_drafts
        ${origin} WHERE ca.created_by IS NOT NULL AND coalesce(e.period_id,s.period_id)=$1 ORDER BY ca.id`,
            [await period(c, c.query.period_id)]
        )
    );
    add("POST", "/corrective-actions/:id/evidence", "follow_up_evidence", "description url", async (c) => {
        const a = await action(c, c.params.id);
        return c.one(
            `INSERT INTO follow_up_evidence(corrective_action_id,evidence_description,file_path,uploaded_by)
            VALUES($1,$2,$3,$4) RETURNING *`,
            [a.id, str(c.body.description), drive(c.body.url), c.uid]
        );
    });
    add(
        "POST",
        "/corrective-actions/:id/verification-drafts",
        "follow_up_verifications",
        "notes",
        async (c) => {
            const a = await action(c, c.params.id);
            return c.one(
                `INSERT INTO follow_up_verifications(corrective_action_id,verification_result,verification_notes,verified_at)
            VALUES($1,'draft',$2,NULL) RETURNING *`,
                [a.id, str(c.body.notes)]
            );
        }
    );
    add(
        "POST",
        "/improvements",
        "improvement_proposals",
        "evaluation_id action_id proposal_title improvement_reason proposed_improvement proposed_indicator proposed_target next_version_id",
        async (c) => {
            const b = c.body;
            const e = await c.one(
                `SELECT e.*,a.version_id,v.version_number FROM evaluations e JOIN implementations m ON m.id=e.implementation_id
            JOIN standard_assignments a ON a.id=m.assignment_id JOIN standard_versions v ON v.id=a.version_id
            WHERE e.id=$1 AND e.status='recorded'`,
                [id(b.evaluation_id)]
            );
            await period(c, e.period_id, true);
            if (b.action_id != null) {
                const a = await action(c, b.action_id);
                check(
                    a.responsible_unit_id === e.unit_id &&
                        a.period_id === e.period_id &&
                        (!a.evaluation_id || a.evaluation_id === e.id),
                    "Tindak lanjut berbeda",
                    409
                );
            }
            if (b.next_version_id != null)
                await c.one(
                    "SELECT id FROM standard_versions WHERE id=$1 AND standard_id=$2 AND version_number>$3",
                    [id(b.next_version_id), e.standard_id, e.version_number]
                );
            return c.one(
                `INSERT INTO improvement_proposals(standard_id,period_id,proposal_title,improvement_reason,proposed_improvement,
            proposed_indicator,proposed_target,proposed_by,evaluation_id,action_id,unit_id,source_version_id,next_version_id)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
                [
                    e.standard_id,
                    e.period_id,
                    str(b.proposal_title, 255),
                    str(b.improvement_reason),
                    str(b.proposed_improvement),
                    b.proposed_indicator ? str(b.proposed_indicator) : null,
                    b.proposed_target == null ? null : amount(b.proposed_target),
                    c.uid,
                    e.id,
                    b.action_id ?? null,
                    e.unit_id,
                    e.version_id,
                    b.next_version_id ?? null
                ]
            );
        }
    );
    add("GET", "/improvements", "improvement_proposals", "", async (c) =>
        c.rows(
            "SELECT * FROM improvement_proposals WHERE evaluation_id IS NOT NULL AND period_id=$1 ORDER BY id",
            [await period(c, c.query.period_id)]
        )
    );
};

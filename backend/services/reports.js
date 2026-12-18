const { id, str, check, forbidden } = require("./workflow");
const { drive, amount, period, scope, owners } = require("./scope");
async function detail(c, key) {
    const report = await c.one("SELECT * FROM implementations WHERE id=$1 AND assignment_id IS NOT NULL", [
        key
    ]);
    report.indicators = await c.rows(
        `SELECT r.id,r.indicator_id,r.target_value,r.realization_value,r.notes,
        i.indicator_name,i.measurement_method,i.measurement_unit FROM indicator_realizations r
        JOIN standard_indicators i ON r.indicator_id=i.id WHERE implementation_id=$1 ORDER BY r.id`,
        [key]
    );
    report.evidence = await c.rows(
        `SELECT e.id,e.realization_id,e.document_title,e.external_url,e.description,e.uploaded_by,e.uploaded_at
        FROM evidence_documents e JOIN indicator_realizations r ON e.realization_id=r.id
        WHERE r.implementation_id=$1 ORDER BY e.id`,
        [key]
    );
    return report;
}
async function owned(c, key, write = false) {
    const r = await c.one(
        `SELECT * FROM implementations WHERE id=$1 AND assignment_id IS NOT NULL
        AND ($2::bigint[] IS NULL OR unit_id=ANY($2))`,
        [key, scope(c)]
    );
    if (write) {
        await period(c, r.period_id, true);
        check(r.status === "draft", "Laporan sudah dikirim", 409);
        if (!owners(c).some((t) => t.unit_id === r.unit_id)) forbidden();
    }
    return r;
}
module.exports = (register) => {
    const add = (m, path, t, f, h) => register(m, path, t, f, h, false, "proof_realization");
    add("GET", "/implementations", "implementations", "", async (c) =>
        c.rows(
            `SELECT * FROM implementations
        WHERE assignment_id IS NOT NULL AND period_id=$1 AND ($2::bigint[] IS NULL OR unit_id=ANY($2)) ORDER BY id`,
            [await period(c, c.query.period_id), scope(c)]
        )
    );
    add("GET", "/implementations/:id", "implementations", "", async (c) => {
        const key = id(c.params.id);
        await owned(c, key);
        return detail(c, key);
    });
    add(
        "POST",
        "/implementations",
        "implementations",
        "assignment_id description realizations",
        async (c) => {
            const b = c.body;
            const a = await c.one("SELECT * FROM standard_assignments WHERE id=$1 AND status='assigned'", [
                id(b.assignment_id)
            ]);
            const term = owners(c).find((t) => t.unit_id === a.unit_id);
            if (!term) forbidden();
            await period(c, a.period_id, true);
            const targets = await c.rows("SELECT * FROM standard_targets WHERE assignment_id=$1", [a.id]);
            check(
                Array.isArray(b.realizations) && targets.length && b.realizations.length === targets.length,
                "Lengkapi seluruh indikator"
            );
            const r = await c.one(
                `INSERT INTO implementations(standard_id,period_id,unit_id,assignment_id,term_id,description,implementation_date,status)
            VALUES($1,$2,$3,$4,$5,$6,current_date,'draft') RETURNING id`,
                [a.standard_id, a.period_id, a.unit_id, a.id, term.id, str(b.description)]
            );
            for (const v of b.realizations) {
                check(
                    v &&
                        Object.keys(v).every((k) =>
                            ["indicator_id", "realization_value", "notes"].includes(k)
                        )
                );
                const key = id(v?.indicator_id);
                const t = targets.find((x) => x.indicator_id === key);
                check(t, "Indikator di luar penugasan");
                await c.rows(
                    `INSERT INTO indicator_realizations(implementation_id,assignment_id,indicator_id,target_value,realization_value,notes)
                VALUES ($1,$2,$3,$4,$5,$6)`,
                    [
                        r.id,
                        a.id,
                        key,
                        t.target_value,
                        amount(v.realization_value),
                        v.notes ? str(v.notes) : null
                    ]
                );
            }
            return detail(c, r.id);
        }
    );
    add("PUT", "/realizations/:id", "indicator_realizations", "realization_value notes", async (c) => {
        const row = await c.one("SELECT * FROM indicator_realizations WHERE id=$1", [id(c.params.id)]);
        await owned(c, row.implementation_id, true);
        return c.one(
            `UPDATE indicator_realizations SET realization_value=$2,notes=$3,updated_at=now()
            WHERE id=$1 RETURNING *`,
            [row.id, amount(c.body.realization_value), c.body.notes ? str(c.body.notes) : null]
        );
    });
    add(
        "POST",
        "/evidence",
        "evidence_documents",
        "realization_id document_title url description",
        async (c) => {
            const b = c.body;
            const r = await c.one("SELECT id,implementation_id FROM indicator_realizations WHERE id=$1", [
                id(b.realization_id)
            ]);
            await owned(c, r.implementation_id, true);
            return c.one(
                `INSERT INTO evidence_documents(realization_id,document_title,file_path,external_url,description,uploaded_by)
            VALUES($1,$2,$3,$3,$4,$5) RETURNING id,realization_id,document_title,external_url,uploaded_at`,
                [
                    r.id,
                    str(b.document_title, 255),
                    drive(b.url),
                    b.description ? str(b.description) : null,
                    c.uid
                ]
            );
        }
    );
    add("PATCH", "/implementations/:id/submit", "implementations", "", async (c) => {
        const r = await owned(c, id(c.params.id), true);
        await c.rows(
            "UPDATE indicator_realizations SET status='submitted',updated_at=now() WHERE implementation_id=$1",
            [r.id]
        );
        return c.one(
            `UPDATE implementations SET status='submitted',submitted_at=now(),submitted_by=$2,term_id=$3
            WHERE id=$1 RETURNING *`,
            [r.id, c.uid, owners(c).find((t) => t.unit_id === r.unit_id).id]
        );
    });
};
module.exports.detail = detail;

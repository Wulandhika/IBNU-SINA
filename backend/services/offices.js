const { id, str, check, date } = require("./workflow");
module.exports = (add) => {
    add("GET", "/positions", "positions", "", ({ rows }) =>
        rows(`SELECT p.*,r.role_name FROM positions p
        JOIN roles r ON p.role_id=r.id ORDER BY p.id`)
    );
    add("POST", "/positions", "positions", "title role unit_id", async ({ one, body: b }) => {
        check(["rektor", "kepala_lpmi", "auditor", "dekan", "kaprodi", "kepala_unit"].includes(b.role));
        return one(
            `INSERT INTO positions(title,role_id,unit_id)
            SELECT $1,r.id,o.id FROM roles r CROSS JOIN organizational_units o
            WHERE r.role_name=$2 AND o.id=$3 AND (r.role_name<>'dekan' OR o.faculty_id IS NOT NULL)
            AND (r.role_name<>'kaprodi' OR EXISTS(SELECT FROM study_programs WHERE unit_id=o.id))
            RETURNING *`,
            [str(b.title, 150), b.role, id(b.unit_id)]
        );
    });
    add("GET", "/positions/:id/terms", "office_terms", "", ({ rows, params }) =>
        rows(
            `
        SELECT *,CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN ends_on<current_date THEN 'expired'
        ELSE 'active' END AS status FROM office_terms WHERE position_id=$1 ORDER BY id DESC`,
            [id(params.id)]
        )
    );
    add("GET", "/my-terms", "office_terms", "", ({ terms }) => terms, false);
    async function revoke(rows, position) {
        return rows(
            `UPDATE office_terms SET revoked_at=clock_timestamp()
            WHERE position_id=$1 AND revoked_at IS NULL RETURNING *`,
            [position]
        );
    }
    async function invalidate(rows, ids) {
        await rows("UPDATE users SET token_version=token_version+1 WHERE id=ANY($1::bigint[])", [ids]);
    }
    add(
        "POST",
        "/positions/:id/terms",
        "office_terms",
        "user_id ends_on previous_term_id",
        async ({ one, rows, uid, params, body: b }) => {
            const pos = id(params.id),
                user = id(b.user_id);
            await one(
                `SELECT p.id FROM positions p JOIN users u ON u.unit_id=p.unit_id
            JOIN user_roles ur ON ur.user_id=u.id AND ur.role_id=p.role_id
            JOIN roles r ON r.id=p.role_id WHERE p.id=$1 AND u.id=$2 AND u.is_active
            AND (r.role_name<>'kaprodi' OR EXISTS(SELECT FROM study_programs WHERE id=u.program_id AND unit_id=p.unit_id))
            FOR UPDATE OF p,u`,
                [pos, user]
            );
            const [old] = await revoke(rows, pos);
            check(
                (old?.id ?? null) === (b.previous_term_id == null ? null : id(b.previous_term_id)),
                "Periksa kembali pejabat sebelumnya",
                409
            );
            const term = await one(
                `INSERT INTO office_terms(position_id,user_id,ends_on,appointed_by)
            VALUES ($1,$2,$3,$4) RETURNING *`,
                [pos, user, b.ends_on == null ? null : date(b.ends_on), uid]
            );
            await invalidate(rows, old ? [old.user_id, user] : [user]);
            return term;
        }
    );
    add("PATCH", "/positions/:id/revoke", "office_terms", "term_id", async ({ params, body, rows }) => {
        const [old] = await revoke(rows, id(params.id));
        check(old && old.id === id(body.term_id), "Penugasan berubah", 409);
        await invalidate(rows, [old.user_id]);
        return old;
    });
};

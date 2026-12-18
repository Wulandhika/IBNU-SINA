const { check, id } = require("./workflow");
const calendar = `id,annual_start,academic_year,start_date::text,end_date::text,status,
    json_build_object('ganjil',json_build_array(start_date,make_date(annual_start+1,3,1)-1),
    'genap',json_build_array(make_date(annual_start+1,3,1),end_date)) AS semesters,
    (make_date(annual_start+1,3,1)-1)::text AS odd_end,make_date(annual_start+1,3,1)::text AS even_start`;
module.exports = (register) => {
    const add = (method, path, fields, handle) =>
        register(method, path, "periods", fields, handle, method !== "GET", "one_active_cycle");
    add("GET", "/periods", "", ({ rows }) =>
        rows(`SELECT ${calendar} FROM periods WHERE annual_start IS NOT NULL ORDER BY annual_start DESC`)
    );
    add("GET", "/periods/active", "", ({ one }) =>
        one(`SELECT ${calendar} FROM periods WHERE annual_start IS NOT NULL AND status='active'
        AND current_date BETWEEN start_date AND end_date`)
    );
    add("GET", "/periods/:id", "", ({ one, params }) =>
        one(`SELECT ${calendar} FROM periods WHERE annual_start IS NOT NULL AND id=$1`, [id(params.id)])
    );
    add("POST", "/periods", "annual_start", async ({ one, body }) => {
        const y = body.annual_start;
        check(Number.isInteger(y) && y >= 1900 && y <= 9998);
        return one(
            `INSERT INTO periods(period_name,academic_year,annual_start,start_date,end_date,status)
            VALUES ($1,$2,$3,make_date($3,9,1),make_date($3+1,8,31),'draft') RETURNING ${calendar}`,
            ["PPEPP " + y + "/" + (y + 1), y + "/" + (y + 1), y]
        );
    });
    add("PATCH", "/periods/:id/activate", "", async ({ one, rows, params }) => {
        const key = id(params.id);
        await one(
            `SELECT id FROM periods WHERE id=$1 AND annual_start IS NOT NULL AND status='draft'
            AND current_date BETWEEN start_date AND end_date FOR UPDATE`,
            [key]
        );
        await rows(
            "UPDATE periods SET status='closed' WHERE annual_start IS NOT NULL AND status='active' AND end_date<current_date"
        );
        return one(`UPDATE periods SET status='active' WHERE id=$1 RETURNING ${calendar}`, [key]);
    });
};

const { run, assert } = require("./qa");
const { start, api } = require("./base");
const { setup, officer } = require("./006");
async function reviews(root) {
    const data = await setup(root);
    const { a, b, r, first } = data;
    const { term, token } = await officer(root, b, "auditor", "audit");
    const e = await api("evaluations", { implementation_id: r.id, evaluator_term_id: term.id }, root, 201);
    const path = "evaluations/" + e.id;
    await api(path, undefined, first.token, 404);
    await api(path, undefined, token);
    const schedule = await api(
        "ami",
        {
            unit_id: a.id,
            schedule_name: "SIM",
            audit_date: "2026-12-18",
            auditor_term_id: term.id,
            questions: ["Simulasi"]
        },
        root,
        201
    );
    const ami = "ami/" + schedule.id;
    await api(ami, undefined, first.token, 404);
    await api(ami + "/reports/" + r.id, undefined, token);
    const audit = await api(ami, undefined, token);
    const finding = await api(
        ami + "/findings",
        { instrument_id: audit.instruments[0].id, finding_description: "SIM", recommendation: "SIM" },
        token,
        201
    );
    console.log("OK formal scope and AMI");
    const ai = path + "/ai-suggestions";
    await api(ai, { request_id: "test" }, first.token, 404);
    await api(ai, { request_id: "test" }, token, 201);
    await api(ai, { request_id: "test", confirm_regeneration: true }, token, 409);
    await api(ai, { request_id: "again" }, token, 409);
    await api(ai, { request_id: "again", confirm_regeneration: true }, token, 201);
    assert.equal((await api(ai, undefined, token)).length, 2);
    const notes = {
        evaluation_result: "SIM",
        recommendation: "SIM",
        details: [{ realization_id: r.indicators[0].id, notes: "Manusia", findings: "SIM" }]
    };
    await api(path, notes, token, 200, "PATCH");
    await api(path, notes, token, 409, "PATCH");
    await api(ai, { request_id: "after" }, token, 409);
    const result = await api(path, undefined, token);
    assert.equal(result.details[0].notes, "Manusia");
    assert.equal(Number(result.report.indicators[0].realization_value), 1);
    console.log("OK mock only, history, no overwrite");
    return { ...data, e, finding, token };
}
module.exports = reviews;
if (require.main === module) run(() => start(({ root }) => reviews(root)));

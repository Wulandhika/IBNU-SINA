const { run, assert } = require("./qa");
const { start, api, tag, account, login } = require("./base");
async function officer(root, unit, role, label) {
    const u = await account(label, role, { unit_id: unit.id });
    const p = await api("positions", { title: tag + label, role, unit_id: unit.id }, root, 201);
    const term = await api("positions/" + p.id + "/terms", { user_id: u.id }, root, 201);
    return { term, token: await login(u), user: u };
}
async function setup(root) {
    const data = await require("./005")(root);
    const { a, b, x, i } = data;
    const first = await officer(root, a, "kepala_unit", "A"),
        second = await officer(root, b, "rektor", "B");
    const t = first.token,
        other = second.token;
    await api("standard-assignments?unit_id=" + a.id, undefined, other, 403);
    await api("standard-assignments/" + x.id, undefined, other, 404);
    const body = {
        assignment_id: x.id,
        description: "Simulasi",
        realizations: [{ indicator_id: i.id, realization_value: 2 }]
    };
    await api("implementations", body, other, 403);
    await api("implementations", { ...body, unit_id: a.id }, t, 400);
    const r = await api("implementations", body, t, 201);
    const key = r.indicators[0].id;
    await api("implementations/" + r.id, undefined, other, 404);
    const proof = {
        realization_id: key,
        document_title: "SIM",
        url: "https://drive.google.com/file/d/simulasi/view"
    };
    await api("evidence", proof, other, 404);
    await api("evidence", { ...proof, url: "https://drive.google.com.example.invalid/file/d/a" }, t, 400);
    await api("evidence", proof, t, 201);
    await api("realizations/" + key, { realization_value: 1 }, t, 200, "PUT");
    await api("implementations/" + r.id + "/submit", {}, t, 200, "PATCH");
    await api("evidence", proof, t, 409);
    const report = await api("implementations/" + r.id, undefined, t);
    assert.equal(report.evidence.length, 1);
    assert.equal(Number(report.indicators[0].realization_value), 1);
    return { ...data, r, first, second };
}
module.exports = { setup, officer };
if (require.main === module)
    run(() =>
        start(async ({ root }) => {
            await setup(root);
            console.log("OK isolation, draft, evidence validation, submission");
        })
    );

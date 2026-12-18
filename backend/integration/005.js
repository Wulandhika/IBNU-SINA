const { assert, run } = require("./qa");
const { start, api, organization, tag } = require("./base");
async function setup(root) {
    const { a, b } = await organization();
    const v = await api(
        "standards",
        {
            standard_code: tag,
            standard_name: "Simulasi",
            standard_category: "SIM",
            standard_statement: "Simulasi A"
        },
        root,
        201
    );
    const indicator = {
        version_id: v.id,
        indicator_code: tag,
        indicator_name: "Simulasi",
        measurement_unit: "hari",
        measurement_method: "durasi"
    };
    const i = await api("indicators", indicator, root, 201);
    const data = (unit) => ({
        unit_id: unit.id,
        version_id: v.id,
        targets: [{ indicator_id: i.id, target_value: 3 }]
    });
    const path = "standard-assignments";
    await api(path, { assignments: [data(a), data(a)] }, root, 409);
    assert.equal((await api(path + "?unit_id=" + a.id)).length, 0);
    const [x, y] = await api(path, { assignments: [data(a), data(b)] }, root, 201);
    await api("indicators", { ...indicator, indicator_code: tag + "n" }, root, 409);
    await api("standards/" + v.standard_id + "/versions", { standard_statement: "Simulasi B" }, root, 201);
    assert.equal((await api(path + "/" + x.id))[0].standard_statement, "Simulasi A");
    await api(
        "documents",
        {
            version_id: v.id,
            document_title: "SIM",
            document_category: "SOP",
            url: "https://docs.google.com/document/d/simulasi"
        },
        root,
        201
    );
    return { a, b, x, y, i, v };
}
module.exports = setup;
if (require.main === module)
    run(() =>
        start(async ({ root }) => {
            await setup(root);
            const years = await api("periods");
            await api(
                "standard-assignments",
                { period_id: years.find((p) => p.annual_start === 2027).id, assignments: [] },
                root,
                409
            );
            console.log("OK matrix rollback, versioning and closed writes");
        })
    );

const { run, assert } = require("./qa");
const { start, api, tag } = require("./base");
run(() =>
    start(async ({ root }) => {
        const { first, second, a, token } = await require("./008")(root);
        const stats = await api("dashboard", undefined, first.token);
        assert.equal(stats.submitted, 1);
        assert.equal(stats.evaluations, null);
        assert.equal((await api("dashboard", undefined, second.token)).submitted, 0);
        await api("reports?unit_id=" + a.id, undefined, second.token, 403);
        const view = await api("reports?unit_id=" + a.id);
        assert.equal(view.actions.length, 1);
        assert.equal(view.proposals.length, 1);
        assert.equal(view.matrix.length, 1);
        const audit = await api("dashboard", undefined, token);
        assert.equal(audit.findings, 1);
        assert.equal(audit.assignments, null);
        console.log("OK scoped dashboard and reports");
        const pub = {
            category: "news",
            title: "Simulasi " + tag,
            content: "SIMULASI",
            approval_reference: "SIM",
            confirmed: true
        };
        await api("publications", pub, first.token, 403);
        await api("publications", { ...pub, confirmed: false }, root, 400);
        await api("publications", { ...pub, content: "https://drive.google.com/file/d/sample" }, root, 400);
        const created = await api("publications", pub, root, 201);
        for (const cat of ["news", "profile", "accreditations", "standards", "documents"]) {
            const data = await api("public/" + cat, undefined, null);
            if (cat === "news") assert.ok(data.some((x) => x.id === created.id));
            for (const row of data)
                assert.deepEqual(Object.keys(row).sort(), ["content", "id", "published_at", "title"]);
        }
        await api("publications/" + created.id + "/withdraw", {}, root, 200, "PATCH");
        assert.ok(!(await api("public/news", undefined, null)).some((x) => x.id === created.id));
        console.log("OK public allowlist and withdrawal");
    })
);

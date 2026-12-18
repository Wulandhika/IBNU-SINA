const { run, assert } = require("./qa");
const { start, api, tag } = require("./base");
run(() =>
    start(async ({ root }) => {
        const current = await api("periods/active");
        assert.equal(current.annual_start, 2026);
        const all = await api("periods");
        let leap = all.find((p) => p.annual_start === 2027);
        if (!leap) leap = await api("periods", { annual_start: 2027 }, root, 201);
        assert.equal(leap.odd_end, "2028-02-29");
        await api("periods", { annual_start: 2027 }, root, 409);
        await api("periods/" + leap.id + "/activate", {}, root, 404, "PATCH");
        const demoYear = 3000 + parseInt(tag.slice(0, 4), 16) % 5000;
        const created = await api("periods", { annual_start: demoYear }, root, 201);
        assert.equal(created.annual_start, demoYear);
        console.log("OK calendar leap and transition guard");
    })
);

const { run, assert } = require("./qa");
const { start, account, api, organization, login } = require("./base");
run(() =>
    start(async ({ root }) => {
        const { a } = await organization();
        const role = "kepala_unit",
            unit_id = a.id;
        const p = await api("positions", { title: "Simulasi", role, unit_id }, root, 201);
        const first = await account("first", role, { unit_id });
        const next = await account("next", role, { unit_id });
        const path = "positions/" + p.id + "/terms";
        const term = await api(path, { user_id: first.id }, root, 201);
        const old = await login(first);
        assert.equal((await api("my-terms", undefined, old)).length, 1);
        await api(path, { user_id: next.id }, root, 409);
        const second = await api(path, { user_id: next.id, previous_term_id: term.id }, root, 201);
        await api("auth/me", undefined, old, 401);
        assert.equal((await api("my-terms", undefined, await login(first))).length, 0);
        assert.equal((await api(path)).length, 2);
        await api("positions/" + p.id + "/revoke", { term_id: second.id }, root, 200, "PATCH");
        console.log("OK handover, revoke, history");
    })
);

const { run, assert } = require("./qa");
const { start, api } = require("./base");
async function setup(root) {
    const data = await require("./007")(root);
    const { e, first, v, token } = data;
    const evaluation = await api("evaluations/" + e.id);
    const b = {
        evaluation_detail_id: evaluation.details[0].id,
        responsible_user_id: first.user.id,
        due_date: "2027-02-25",
        root_cause: "SIM",
        corrective_action: "SIM"
    };
    await api("corrective-actions", b, token, 403);
    const a = await api("corrective-actions", b, root, 201);
    await api(
        "corrective-actions/" + a.id + "/evidence",
        { description: "SIM", url: "https://drive.google.com/file/d/simulasi" },
        root,
        201
    );
    await api("corrective-actions/" + a.id + "/verification-drafts", { notes: "SIM" }, root, 201);
    assert.ok(
        (await api("corrective-actions")).some((x) => x.id === a.id && x.verification_drafts.length === 1)
    );
    const next = (await api("standards")).find(
        (x) => x.standard_id === v.standard_id && x.version_number === 2
    );
    const proposal = await api(
        "improvements",
        {
            evaluation_id: e.id,
            action_id: a.id,
            proposal_title: "SIM",
            improvement_reason: "SIM",
            proposed_improvement: "SIM",
            proposed_target: 2,
            next_version_id: next.id
        },
        root,
        201
    );
    assert.equal(proposal.source_version_id, v.id);
    assert.ok((await api("improvements")).some((x) => x.id === proposal.id));
    console.log("OK follow-up and proposal lineage");
    return data;
}
module.exports = setup;
if (require.main === module) run(() => start(({ root }) => setup(root)));

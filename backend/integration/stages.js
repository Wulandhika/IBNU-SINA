const { run, migrate, guard, pool } = require("./qa");
const fs = require("fs");
const { execFileSync } = require("child_process");
run(async () => {
    for (const stage of process.argv.slice(2)) {
        const file = fs
            .readdirSync("migrations")
            .find((f) => f.startsWith(stage + "_") && !f.includes(".down."));
        if (!file) throw Error("stage");
        const name = file.slice(0, -4);
        await guard(pool);
        await migrate(name);
        await migrate(name + ".down");
        await migrate(name);
        execFileSync(process.execPath, ["integration/" + stage + ".js"], { stdio: "inherit" });
    }
});

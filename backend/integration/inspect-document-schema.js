const { pool, guard, run } = require("./qa");

run(async () => {
    await guard(pool);
    const columns = await pool.query(`
        SELECT table_name,column_name,data_type,is_nullable,character_maximum_length
        FROM information_schema.columns
        WHERE table_schema='public' AND table_name IN
          ('standard_targets','documents','standard_assignments','quality_standards',
           'standard_versions','standard_indicators','periods','organizational_units')
        ORDER BY table_name,ordinal_position`);
    const constraints = await pool.query(`
        SELECT c.relname AS table_name,k.conname,pg_get_constraintdef(k.oid) AS definition
        FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
        WHERE k.connamespace='public'::regnamespace
          AND c.relname IN ('standard_targets','documents','standard_assignments','quality_standards','standard_indicators')
        ORDER BY 1,2`);
    console.log(JSON.stringify({ columns: columns.rows, constraints: constraints.rows }, null, 2));
});

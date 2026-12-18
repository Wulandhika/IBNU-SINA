const { Pool } = require("pg");
require("dotenv").config();

if (
    process.env.NODE_ENV === "test" &&
    process.env.SIMUTU_QA_FILE &&
    (process.env.DB_NAME !== "simutu_test" || !/^simutu_qa_[a-f0-9]+$/.test(process.env.DB_USER))
) {
    throw new Error("Target QA tidak sah");
}

const pool = new Pool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

pool.on("error", (err) => {
    console.error("Database error:", err.code || "UNKNOWN");
});

module.exports = pool;

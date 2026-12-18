const { parentPort, workerData } = require("node:worker_threads");

Promise.resolve().then(async () => {
    const { parseDocx, parseXlsx } = require("./extract");
    const buffer = Buffer.from(workerData.buffer);
    const result = workerData.detected.kind === "docx" ? await parseDocx(buffer) : await parseXlsx(buffer);
    parentPort.postMessage({ result });
}).catch((error) => parentPort.postMessage({ error: String(error.message || "Dokumen tidak dapat dibaca").slice(0, 300), status: error.status || 422 }));

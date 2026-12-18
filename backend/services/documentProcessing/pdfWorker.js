const { parentPort, workerData } = require("node:worker_threads");

(async () => {
    let task;
    try {
        const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
        task = getDocument({ data: workerData, isEvalSupported: false, useSystemFonts: true, stopAtErrors: true });
        const document = await task.promise;
        if (document.numPages > 100) throw Object.assign(new Error("PDF melebihi batas 100 halaman"), { status: 413 });
        const pages = [];
        let totalChars = 0;
        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
            const page = await document.getPage(pageNumber);
            const content = await page.getTextContent({ includeMarkedContent: false });
            const items = content.items.filter((item) => typeof item.str === "string" && item.str.trim()).map((item) => ({
                text: item.str.trim(), x: Number(item.transform?.[4] || 0), y: Number(item.transform?.[5] || 0)
            })).sort((a, b) => b.y - a.y || a.x - b.x);
            const lines = [];
            for (const item of items) {
                let line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= 2.5);
                if (!line) { line = { y: item.y, cells: [] }; lines.push(line); }
                line.cells.push(item);
            }
            const rows = lines.sort((a, b) => b.y - a.y).map((line) => {
                const cells = line.cells.sort((a, b) => a.x - b.x);
                const values = [];
                for (const cell of cells) {
                    const current = values.at(-1);
                    if (current && cell.x - current.endX < 28) { current.text += " " + cell.text; current.endX = cell.x + cell.text.length * 3; }
                    else values.push({ text: cell.text, endX: cell.x + cell.text.length * 3 });
                }
                return { y: line.y, values: values.map((cell) => cell.text.trim()) };
            });
            const text = rows.map((row) => row.values.join(" | ")).join("\n");
            totalChars += text.length;
            if (totalChars > 2 * 1024 * 1024) throw Object.assign(new Error("Teks PDF melebihi batas 2 MB"), { status: 413 });
            pages.push({ page: pageNumber, text, rows });
            page.cleanup();
        }
        parentPort.postMessage({ pages });
    } catch (error) {
        parentPort.postMessage({ error: String(error.message || "PDF tidak dapat dibaca").slice(0, 300), status: error.status || 422 });
    } finally {
        if (task) await task.destroy();
    }
})().catch(() => parentPort.postMessage({ error: "PDF tidak dapat dibaca", status: 422 }));

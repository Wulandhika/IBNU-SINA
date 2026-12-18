const { check } = require("./workflow");
// Tidak ada koneksi jaringan. Provider nyata memerlukan persetujuan kebijakan data.
function generate(indicators) {
    check(
        process.env.NODE_ENV === "test" && process.env.DB_NAME === "simutu_test",
        "Provider belum diaktifkan",
        503
    );
    return {
        provider: "mock",
        text:
            "SIMULASI. Periksa metode pengukuran dan bukti untuk " +
            indicators.length +
            " indikator. Isi dokumen tidak dibaca."
    };
}
module.exports = { generate };

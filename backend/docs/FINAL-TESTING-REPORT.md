# Laporan final testing backend

**Tanggal:** 18 Desember 2026  
**Branch:** `wulan`  
**Database QA:** `simutu_test` saja untuk regresi yang menulis. Backup QA dibuat dan arsip PostgreSQL diverifikasi sebelum tes tersebut.  
**Database utama / restore check:** tidak dipakai.

## Ringkasan hasil

| Pemeriksaan | Hasil |
|---|---|
| Unit test | 20 lulus, 0 gagal, 0 terblokir |
| Integration regression `simutu_test` | 10/10 skrip lulus, 0 gagal, 0 terblokir; menjalankan skrip 003–009, security, handover, dan document processing |
| Auth sweep read-only | 86/86 endpoint lulus, jumlah baris seluruh tabel sebelum/sesudah sama |
| Setup database kosong | Alur bersih lulus: `npm ci`, baseline, 10 migration, rerun no-op, admin sekali/idempoten, demo seed, dan health check 200 |
| Route terdaftar dan cocok dengan implementasi Express | 86/86 method + path |
| Endpoint diminta pada regression QA | 86/86 template menerima request; 460 request HTTP tercatat; 85/86 menerima setidaknya satu respons 2xx |
| Gagal otomatis final | 0 |
| Terblokir / belum dijalankan | 2 skenario: UAT fisik pada laptop frontend belum dapat dilakukan; jalur sukses aktivasi periode belum dapat dicoba karena hanya periode mendatang yang tersedia. Route aktivasi tetap diuji dan memberi 404 yang diharapkan untuk periode draft/future. |

## Batas interpretasi

Route inventory berasal langsung dari stack router Express dan cocok dengan koleksi. Regression melakukan request ke seluruh 86 template; 85 memperoleh sekurangnya satu status 2xx. `PATCH /periods/:id/activate` hanya memperoleh 404 yang benar karena fixture periode berada di masa depan. Auth sweep tanpa token menguji semua 86 route; route privat menolak akses, route publik dapat dibaca, dan jumlah baris setiap tabel tidak berubah.

Ini bukan kombinasi lengkap semua role, input salah, dan batas unit untuk setiap endpoint. Tes role dan scope dilakukan pada skenario per kelompok layanan, termasuk administrasi Super Admin, auditor/evaluator, pejabat unit, akses lintas-unit, status/sesi, dan batas document import. Pemeriksaan validasi input juga mengikuti skenario tiap kelompok; tidak semua variasi input setiap route telah di-fuzz.

Pengujian upload memakai dokumen fixture bertanda SIMULASI yang dibuat dalam test. Ini memverifikasi jalur parser/API, bukan akurasi terhadap dokumen resmi. Tidak ada isi dokumen resmi yang direkayasa atau dinyatakan sebagai hasil ekstraksi.

## Matriks regresi

`npm test` menghasilkan 20/20 lulus setelah `npm ci` bersih. Sepuluh skrip regression unik pada `simutu_test` lulus: migration-aware HTTP stage 003–009, `security.js`, `handover.js`, dan `document-processing.js`. `integration/stages.js` tidak dijalankan ulang. HTTP test membuat app dengan `app.listen(0)` dalam process Node baru; port ephemeral memastikan hasil tidak berasal dari proses server lama.

Uji awal `handover.js` menemukan assertion tabel yang stale (36, sebelum tabel 010); ekspektasi diperbarui menjadi 40 dan tes akhir lulus. Percobaan pertama auth sweep terhenti oleh guard karena urutan import. Pool `.env` sempat menjalankan hanya `SELECT` identitas database sebelum guard menolak; tidak ada request API atau write. Urutan import diperbaiki, guard selanjutnya memastikan `simutu_test`, lalu sweep final lulus 86/86. Database utama tidak berubah.

## Document processing

Upload HTTP menggunakan fixture sintetik dan bertanda SIMULASI; tidak ada dokumen resmi yang diberikan.

- Word: ekstraksi, preview, koreksi dua unit, konfirmasi serentak dan idempotensi; data target muncul pada assignment kedua unit dan Pelaksanaan unit melihat lingkupnya sendiri.
- PDF: text layer diekstrak dan tampil pada preview. Fixture hanya membuktikan teks PDF terbaca; isinya tidak cukup untuk konfirmasi standar lengkap, lalu draft simulasi dibatalkan.
- Excel: header/rows diekstrak; formula tidak dieksekusi. Target `minimal 80%` tetap tekstual, tidak dikonversi, dan baris itu dihapus dengan audit. Baris numerik terpisah dikoreksi manual dengan teks yang diberi label simulasi, lalu dikonfirmasi dan target tampil di Pelaksanaan.
- Transaksi rollback diuji ketika konflik indikator; standar baru tidak tersimpan parsial. Konfirmasi bersamaan hanya menghasilkan satu insert set. Hash duplikat ditolak. Rollback migration 010 ditolak ketika histori ada.

OCR belum tersedia. PDF scan tanpa text layer ditandai `needs_ocr`. Target teks, rentang, dan kondisi tidak dikonversi otomatis karena `standard_targets.target_value` bertipe `NUMERIC`; keputusan koreksi harus datang dari pengguna.

## Setup portability

Alur dijalankan pada instance PostgreSQL 17.11 sementara yang terisolasi, bukan database QA server. Baseline 000 dimuat tanpa baris data; migration 001–010 menghasilkan 41 tabel termasuk ledger. Rerun `npm run db:migrate` tidak membuat perubahan. Akun Super Admin dibuat sekali dan panggilan ulang tidak mengganti akun. Seed demo dijalankan ulang dengan data tetap konsisten. `/api/health` merespons 200.

`npm ci` selesai. Output otomatis instalasi melaporkan 8 advisories, tetapi `npm audit --json` segera setelahnya melaporkan 0 vulnerability dari 323 dependency. Ketidaksesuaian ringkasan ini dicatat dan perlu diperiksa ulang di laptop penerima; jangan memakai `npm audit fix --force`.

File setup tim: [SETUP-BACKEND-TIM.md](SETUP-BACKEND-TIM.md). Instalasi fisik pada laptop anggota frontend belum dijalankan.

## Security review file handoff

`.env.example` hanya memuat placeholder; `.env`, `node_modules`, dan backup diabaikan Git pada `.gitignore`. Baseline SQL diperiksa tanpa perintah `COPY`/`INSERT` data. Postman collection memakai placeholder token/password dan base URL `http://localhost:5000`; file konfigurasi QA dan backup tidak berada di source handoff. Pemindaian file setup, baseline, Postman, package, dan docs setup tidak menemukan konfigurasi QA privat, secret, atau dependency terhadap path laptop pengembang.

`npm audit --json`: 0 vulnerability pada pemeriksaan terakhir. Peringatan deprecation transitive dan ringkasan advisories saat `npm ci` disebutkan di atas. Tidak ada deployment, commit, push, atau merge.

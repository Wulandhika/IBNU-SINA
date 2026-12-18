# Status backend SIMUTU UIS

## Pembaruan 18 Desember 2026 — final testing dan handoff laptop tim

- `npm ci` berhasil pada Node 26.13.0; `npm test` 20/20. NPM saat install mencetak ringkasan 8 advisory, tetapi pemeriksaan `npm audit --json` setelah install melaporkan 0 vulnerability; catat selisih ini untuk diverifikasi ulang di laptop penerima.
- Sepuluh skrip integration regression pada `simutu_test` lulus; auth sweep 86/86 route mengembalikan perilaku tanpa token yang diharapkan dan jumlah baris seluruh tabel tidak berubah. Dari 460 request regresi, seluruh 86 template endpoint mendapat request; 85 template menerima respons 2xx setidaknya sekali. `PATCH /periods/:id/activate` hanya diuji dengan 404 yang benar untuk periode future/draft.
- Schema-only baseline `migrations/000_base.sql` dan runner migrasi 001–010 diverifikasi di PostgreSQL sementara lokal: 10 migration diterapkan, rerun no-op, 41 tabel termasuk ledger, tujuh role. Akun awal dan seed demo berlabel SIMULASI diuji; `/api/health` merespons 200.
- Upload fixture Word/PDF/Excel diuji melalui HTTP baru di process Node terpisah. Word mengonfirmasi standar ke dua unit; PDF mengekstrak text layer untuk preview; Excel menahan target teks, mengabaikan formula, dan setelah koreksi manual eksplisit mengonfirmasi nilai numerik ke Pelaksanaan. Fixture bukan dokumen resmi. Histori, konfirmasi bersamaan, rollback, duplikasi, scope unit dan audit diuji.
- Lihat [laporan final](FINAL-TESTING-REPORT.md) dan [setup backend laptop tim](SETUP-BACKEND-TIM.md). Tidak ada commit/push. UAT fisik dengan laptop anggota frontend belum dilakukan.

## Pembaruan 18 Desember 2026 — Document Processing Penetapan

- Migration 010 menambahkan empat tabel draft import, baris pemetaan, relasi unit, dan audit. Migration diterapkan hanya pada `simutu_test` setelah backup custom-format dibuat dan diverifikasi dengan `pg_restore --list`; jumlah baris semua tabel lama sama sebelum dan sesudah. Database `simutu`, `simutu_restore_check`, `.env` utama, dan frontend tidak disentuh.
- Parser DOCX, PDF, XLSX memakai batas file/dekompresi/halaman/cell, worker memori dan timeout, pemetaan header fleksibel, pencocokan unit exact, pratinjau, koreksi, audit, konfirmasi transaksi, dan idempotensi hash. Satu standar dapat ditugaskan kepada beberapa unit melalui assignment PPEPP yang sudah ada.
- `npm test`: 20/20 lulus; tujuh tes parser/mapping baru. Tes HTTP document processing nyata pada `simutu_test` lulus untuk koreksi/penghapusan baris, dua unit, target persen, pembacaan tanggung jawab unit, konfirmasi berulang, target teks yang ditahan, hash duplikat, rollback transaksional, dan role. `node integration/collection.js`: 86 route cocok. Syntax JS dan `git diff --check` lulus. `npm audit`: 0 temuan.
- Kesiapan: API untuk tim frontend dapat mulai diintegrasikan pada server QA lokal. UAT browser/Postman Desktop belum dilakukan. OCR belum tersedia; target kualitatif/rentang tetap di draft karena tabel target operasional lama mewajibkan NUMERIC; template dokumen resmi dan SOP pengesahan masih menunggu arahan.
- Panduan: [DOCUMENT-PROCESSING.md](DOCUMENT-PROCESSING.md). Perubahan tetap lokal dan belum di-commit.

## Verifikasi akhir untuk integrasi lokal

- [Panduan untuk tim frontend](INTEGRASI-FRONTEND.md). QA localhost 5001. Launcher diuji dengan bootstrap dalam transaksi sementara dan sesi admin simulasi terpisah untuk alur yang membuka transaksi sendiri. Server smoke test dihentikan. Admin bootstrap belum tersimpan.
- Baseline sebelumnya mencatat 13 tes otomatis dan 10 skrip integrasi. Dengan 7 tes parser/mapping baru, saat ini 20/20 tes otomatis lulus. Skrip integrasi document processing yang baru memakai simutu_test. Riwayat pengujian tahap 001 sampai 009 ada di bawah.
- Koleksi dan daftar 86 route cocok. Browser, Postman Desktop, dan laptop kedua belum diuji manual. Belum ada penerapan migration 010 di `simutu`.


18 Desember 2026 ? branch wulan ? fitur import Penetapan tersedia untuk integrasi lokal di simutu_test, belum diterapkan ke database utama.

## Mulai dari sini

- [Panduan frontend dan Postman](API.md), [86 endpoint](ENDPOINTS.md), [koleksi](SIMUTU.postman_collection.json), [document processing](DOCUMENT-PROCESSING.md), [schema, backup dan prosedur QA](DATABASE.md).
- Gunakan integration/serve.js untuk QA. Variabel SIMUTU_QA_FILE menunjuk konfigurasi privat di luar repository. Jangan menggunakan npm run dev untuk tes tulis pada simutu.
- Migration 001 sampai 010 tersedia di QA. Migration 010 sudah diterapkan pada `simutu_test`; migration 001 sampai 010 masih belum diterapkan di `simutu`. Jangan mengulang stages.js pada QA yang sudah berisi data.
- Backup awal di folder privat di luar repository, ACL privat. backend.tar berhasil diekstrak 27 file tanpa .env atau node_modules. simutu.backup dipulihkan ke simutu_restore_check. Perbandingan jumlah dan ringkasan isi 31 tabel cocok sebelum dan sesudah implementasi. Backup akhir kode backend-ready.tar disimpan terpisah dari database dan rahasia.
- Tidak ada perubahan .env, frontend, kredensial utama, commit, push atau merge. Perubahan lokal termasuk file baru masih belum di-commit.

## Pekerjaan dan file

| Tahap | Implementasi dan keputusan teknis | Verifikasi PostgreSQL 17.11 |
|---|---|---|
| 001 | config/database.js, server.js, middleware/authMiddleware.js, controllers/authController.js dan userController.js, routes/authRoutes.js dan userRoutes.js, services/authService.js, userService.js, accountChanges.js. Satu snapshot role dan versi, transaksi dan audit | Reset dan aktivasi tidak menghidupkan sesi lama. Dua admin menonaktifkan diri bersamaan, satu tetap aktif pada uji awal |
| 002 | controllers/organizationController.js, routes/organizationRoutes.js, services/organizationService.js dan programUnitService.js. FK gabungan dan pemeriksaan scope akun | Dua prodi memperebutkan satu unit, satu berhasil. Rollback ditolak setelah pemetaan. Fakultas tidak sesuai dan siklus unit ditolak |
| 003 | routes/workflowRoutes.js, services/workflow.js dan offices.js. Jabatan individu mulai segera, masa akhir inklusif, pergantian memerlukan ID penugasan lama | Sesi lama 401, login baru pejabat lama kehilangan akses. Pejabat pengganti melihat bukti tanpa mengubah pelapor |
| 004 | services/years.js. Tahun ajaran dan semester Asia/Jakarta. Seluruh proses baru memfilter siklus tahunan, semester warisan tetap tersimpan | Penolakan perubahan tahun tertutup, Februari 2027 dan tahun kabisat 2028. Peralihan kalender nyata belum dilalui |
| 005 | services/scope.js dan standards.js. Standar berversi, matriks transaksional dan dokumen | Batch ganda dibatalkan sepenuhnya. Pernyataan lama tetap terbaca |
| 006 | services/reports.js. Satu laporan tahunan per standar dan unit, catatan dan tautan HTTPS | Rektor lintas unit, manipulasi ID, domain palsu dan perubahan setelah submit ditolak |
| 007 | services/evaluation.js, ami.js, suggestionProvider.js. Evaluasi per penugasan, instrumen dan temuan audit, AI simulasi khusus QA | Pembatasan evaluator, audit dan bukti, regenerasi dan riwayat, tidak menimpa catatan manusia |
| 008 | services/followUp.js. Fondasi pengendalian dan peningkatan dengan draf administratif | Tautan bukti perbaikan, draf verifikasi dan relasi usulan ke versi baru |
| 009 | services/summary.js dan routes/publicRoutes.js. Statistik dan laporan berdasarkan cakupan, ringkasan publik terpisah | Angka dashboard unit, pembatasan auditor, persetujuan eksplisit dan penarikan publikasi |
| 010 | services/documentImports.js, services/documentProcessing/*, document import controller/routes. Draft DOCX/PDF/XLSX, koreksi, audit, dan assignment multi-unit | Backup `simutu_test` diverifikasi; migration additive diterapkan; jumlah baris tabel lama tetap sama. Tes HTTP menguji konfirmasi dan keterlihatan unit |

Pasangan migration 001 sampai 009 diuji naik, turun, naik pada simutu_test sebelum modul terkait diisi. Migration 010 diuji maju pada QA; rollback sengaja menolak ketika histori import ada. QA kini memiliki 40 tabel termasuk seluruh 31 tabel awal. Wajib rotasi kunci sebelum melayani request setelah rollback 001. Setup QA memakai role non-superuser dan kunci terpisah.

## Pemeriksaan akhir

- tests/accounts.test.js, http.test.js, organization.test.js, programUnit.test.js, documentProcessing.test.js. 20/20 lulus; parser fixtures Word, PDF (teks dan scan), Excel, validasi, mapping, duplikasi, dan satuan target.
- integration/qa.js dan stages.js mengawal target. integration/base.js, 003.js sampai 009.js, security.js dan handover.js menjalankan HTTP nyata di localhost dengan PostgreSQL terpisah. Jalankan ulang security.js, handover.js dan 009.js untuk regresi. Tiap run menambah data simulasi. Pengujian tidak menggunakan kredensial utama.
- integration/collection.js memeriksa kesesuaian method/path dengan router Express. 86 kombinasi cocok. `integration/document-processing.js` lulus pada PostgreSQL QA. Postman GUI dan frontend belum diuji. integration/serve.js untuk bootstrap admin simulasi lokal.
- `npm audit --json` menunjukkan 0 temuan. Pemeriksaan seluruh syntax JavaScript dan `git diff --check` lulus.

## Keputusan yang masih dibutuhkan

1. Konfirmasi model jabatan individual, jenis unit resmi, hubungan satu prodi satu unit, pelaksana lintas unit, delegasi LPMI dan Dekan. Tanpa penugasan tidak ada akses PPEPP. Rektor hanya unit sendiri. Perubahan unit yang sudah ditetapkan dan penjadwalan jabatan masa depan belum disediakan.
2. Konfirmasi alur pengesahan, definisi pengukuran capaian, frekuensi laporan, pembukaan ulang periode, SOP AMI, pengendalian dan peningkatan. Pencatatan draf bukan pengesahan. Tak ada perhitungan capaian universal, ekspor maupun penerapan usulan otomatis.
3. Pastikan persetujuan publikasi diverifikasi secara organisasi. Saat ini admin memasukkan referensi dan konfirmasi, hanya ringkasan teks. Tautan Drive tidak diunduh dan hak berbagi harus diperiksa pemilik dokumen. Provider AI eksternal belum aktif.
4. Lakukan UAT tim frontend dengan data simulasi. Sebelum produksi, audit privilege DB utama yang masih superuser, rotasi kredensial terekspos, verifikasi deployment, uji beban dan lakukan backup baru. Lock transaksi tulis masih global dan daftar PPEPP belum dipaginasi. Perubahan manual langsung melalui SQL dapat melewati aturan aplikasi.
5. Minta persetujuan khusus sebelum deployment ke simutu. Jangan jalankan rollback yang menghilangkan riwayat. Jangan mengubah .env utama, menghapus database, data akun atau tabel lama.

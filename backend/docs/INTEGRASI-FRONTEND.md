# SIMUTU UIS | Panduan integrasi frontend

Anggota tim yang menjalankan backend sendiri harus mengikuti [setup laptop tim](SETUP-BACKEND-TIM.md) dan memakai koleksi Postman dengan `base_url=http://localhost:5000`. Bagian di bawah mendeskripsikan QA operator pada port 5001; QA privat itu tidak diperlukan pada laptop tim dan tidak boleh dibagikan.

Gunakan [kontrak API](API.md), [86 route](ENDPOINTS.md), [koleksi Postman](SIMUTU.postman_collection.json), dan [panduan document processing](DOCUMENT-PROCESSING.md). Developer frontend hanya memerlukan akses HTTP dan akun simulasi sesuai tugas. Operator backend menangani launcher dan database memakai [panduan lokal](DATABASE.md). Jangan kirim file konfigurasi, backup, JWT, environment Postman, atau kredensial database.

## 1. Sambungkan klien

| Pengaturan | Nilai |
|---|---|
| Origin server untuk Postman | `http://127.0.0.1:5001` |
| Base URL API untuk klien | `http://127.0.0.1:5001/api` |
| Contoh origin browser yang diizinkan | `http://localhost:5173` |
| Pemeriksaan koneksi | `GET /api/health` tanpa autentikasi |
| Format | JSON, ID BIGINT dalam string, nilai NUMERIC dapat berupa string |
| Batas request | 100 KB. Simpan tautan Drive, jangan mengirim isi file |

Pengecualian upload Penetapan: `POST /api/document-imports` memakai multipart file hingga 10 MB, khusus Super Admin. Untuk route ini browser/Postman harus mengatur boundary multipart otomatis; jangan memakai header JSON. Setelah pratinjau, koreksi dengan `PATCH /api/document-imports/:id/rows`, lalu konfirmasi. Rincian field dan response ada di [DOCUMENT-PROCESSING.md](DOCUMENT-PROCESSING.md).

Launcher hanya mendengarkan 127.0.0.1 pada port 5001. Port 5000 berpotensi menggunakan database utama, jangan dipakai untuk QA. Gunakan HTTP lokal melalui loopback. Untuk situs HTTPS gunakan proxy HTTPS tepercaya yang dikonfigurasi tim.

### Laptop yang sama

Operator memilih satu origin persis dari `window.location.origin` di browser frontend. Di PowerShell operator tetapkan `$env:FRONTEND_URL = 'http://localhost:5173'` sebelum menjalankan launcher. Restart launcher setelah perubahan. Jangan tambahkan /api, path atau garis miring akhir. Skema, host dan port harus sama. localhost dan 127.0.0.1 adalah origin berbeda. Nilai ini hanya berlaku pada proses yang dimulai dari terminal tersebut. Tanpa override, konfigurasi lokal dapat mengubah nilai bawaan.

### Laptop berbeda

Alamat IP laptop backend diikuti port 5001 tidak dapat diakses langsung karena listener hanya loopback. CORS tidak mengubah jaringan. Pilih tunnel SSH lokal melalui layanan SSH yang dikelola dan disetujui tim. Host backend harus memiliki SSH server aktif, akses jaringan ke layanan itu, akun terbatas yang mengizinkan forwarding ke 127.0.0.1:5001, dan kunci host yang sudah diverifikasi. Pada pemeriksaan awal, layanan sshd di laptop backend belum terdeteksi. Tidak ada perubahan firewall atau SSH oleh implementasi ini.

1. Operator backend menyalakan server QA dan menguji health. Tetapkan FRONTEND_URL ke origin browser di laptop frontend, misalnya http://localhost:5173.
2. Sesudah akses SSH disediakan, di laptop frontend ganti USER_SSH dan HOST_BACKEND lalu jalankan perintah di bawah. Jangan gunakan akun PostgreSQL atau menyerahkan login administrator laptop.
3. Biarkan terminal tunnel terbuka. Di laptop frontend kunjungi http://127.0.0.1:5001/api/health. Jika port lokal terpakai, ganti angka 5001 pertama dengan 5501 dan gunakan port itu di URL klien. Hentikan dengan Ctrl+C.
4. Bila tidak ada SSH resmi, gunakan satu laptop atau minta tim infrastruktur menyiapkan reverse proxy HTTPS internal yang dilindungi. Jangan mengekspos PostgreSQL, mematikan firewall, atau memakai tunnel publik tanpa persetujuan.

```text
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:5001:127.0.0.1:5001 USER_SSH@HOST_BACKEND
```

### Verifikasi browser

Jalankan dari konsol halaman frontend saat server sudah aktif.

```javascript
fetch("http://127.0.0.1:5001/api/health")
  .then(r => r.json())
  .then(({success}) => console.log(success));
```

Periksa Network untuk request internal dengan Authorization. OPTIONS harus mengizinkan origin browser, metode dan header yang digunakan. HTTP 204 saja belum membuktikan akses, cocokkan Access-Control-Allow-Origin. Jika health dapat dibuka di tab baru atau Postman tetapi fetch gagal, lihat origin, preflight dan HTTPS. Jangan memakai no-cors untuk menyembunyikan error.

## 2. Impor Postman dan login

1. Gunakan Postman Desktop. Klik Import lalu pilih SIMUTU.postman_collection.json. Buka koleksi SIMUTU UIS | Local. Jangan jalankan seluruh koleksi otomatis.
2. Buat environment lokal untuk setiap identitas, misalnya QA Admin, QA Unit dan QA Auditor. Pilih environment aktif sebelum login. Isi base_url tanpa /api, email dan password. Biarkan token kosong. Jangan sinkronkan rahasia ke workspace bersama.
3. Jalankan GET /health dari folder health. Harapkan 200 dan success=true. Path di tabel berikut relatif terhadap /api.
4. Operator melakukan login Super Admin simulasi dengan POST /auth/login. Gunakan akun yang dibuat saat bootstrap QA. Frontend menggunakan akun simulasi yang diberikan sesuai tugas. Login menggunakan body bawaan dari environment, tanpa Authorization. Skrip setelah respons menyimpan sesi saat 200. Jangan menyalin respons login ke laporan.
5. GET /auth/me harus mengembalikan data.id dan data.roles yang tepat. GET /my-terms mengembalikan penugasan, dapat kosong untuk admin. Pakai Authorization tipe Bearer untuk request internal. Login ulang setelah perubahan sesi atau pejabat. Sepuluh percobaan login per 15 menit per IP berlaku juga untuk pengguna yang berbagi tunnel.
6. Admin menguji GET /roles, /users, /faculties, /study-programs, /units dan /positions. Harapkan 200 dengan data array. Tidak perlu mengasumsikan jumlah data karena regresi menambah simulasi. Pengguna unit mendapat 403 pada layanan administrasi.
7. GET /periods/active memberi data.id untuk period_id dan academic_year. Pilih 2026/2027 selama sesuai kalender. GET /periods untuk riwayat. GET /standards untuk admin. GET /dashboard dan /reports mengikuti cakupan. Nilai null berarti bagian tidak dibuka. Nol berarti tidak ada hasil sesuai filter.

## 3. Satu putaran PPEPP dengan data simulasi

Setiap POST berikut mengharapkan 201, PUT dan PATCH 200. Gunakan kode simulasi unik pada setiap percobaan. Postman hanya menyimpan token otomatis. Salin ID bisnis yang diperlukan secara manual antar-environment, jangan salin sesi. Ganti placeholder yang belum diisi atau hilangkan field opsional. Gunakan tanda kutip untuk ID dan angka JSON untuk nilai ukur.

| Tahap | Identitas dan urutan request | Pemeriksaan |
|---|---|---|
| Organisasi | Admin POST /faculties, /units, /study-programs. PUT /study-programs/:id/unit untuk prodi. Buat unit auditor lain | Simpan faculty_id, program_id dan masing-masing unit_id. Pemetaan harus sefakultas dan satu banding satu |
| Jabatan | Admin POST /users untuk kepala_unit dan auditor dengan new_email, new_password lokal. POST /positions dengan role dan unit yang sesuai. POST /positions/:id/terms dengan user_id, previous_term_id null untuk pertama kali | Simpan position_id dan data.id penugasan sebagai term_id. Isi evaluator_term_id dan auditor_term_id dengan ID penugasan auditor, bukan ID akun. Login pejabat sesudah ditugaskan |
| Penetapan | Admin POST `/document-imports`, tinjau pratinjau, koreksi field dan pilih satu/lebih `unit_ids`, lalu POST `/document-imports/:id/confirm` | `can_confirm` hanya petunjuk; backend mengulang validasi. Hasil tampak pada GET `/standard-assignments` dan `/targets`. Tautan Drive tetap memakai POST `/documents` dan tidak diekstrak. |
| Pelaksanaan | Kepala unit GET /targets lalu POST /implementations. Isi setiap indikator. POST /evidence, PUT /realizations/:id bila perlu, PATCH /implementations/:id/submit dengan {} | Simpan implementation_id dan data.indicators[].id sebagai realization_id. Hanya draft dapat diubah. Gunakan URL Drive simulasi. Sesudah submit, tambahan bukti harus 409 |
| Evaluasi | Admin POST /evaluations dengan implementation_id dan evaluator_term_id. Evaluator GET /evaluations/:id lalu POST /evaluations/:id/ai-suggestions bila perlu. PATCH /evaluations/:id dengan catatan per realization_id | Gunakan request_id unik. Provider mock tidak membaca dokumen. Hasil formal tidak mengubah nilai unit. Simpan evaluation_detail_id dari GET detail sesudah pencatatan |
| AMI | Admin POST /ami. Auditor GET /ami/:id, GET /ami/:id/reports/:report dan POST /ami/:id/findings | Gunakan tanggal dalam tahun ajaran, schedule_id dan instrument_id dari jadwal tersebut. Gunakan implementation_id untuk :report |
| Pengendalian | Admin POST /corrective-actions memakai evaluation_detail_id dengan temuan atau finding_id AMI. POST /corrective-actions/:id/evidence dan /verification-drafts pada ID yang sama | Pilih tepat satu sumber. responsible_user_id harus aktif di unit terkait. Catatan verifikasi masih draf |
| Peningkatan | Admin POST /improvements, lalu GET /improvements. Hilangkan next_version_id jika belum membuat versi berikutnya melalui POST /standards/:id/versions | Jika dikirim, versi berikutnya harus berasal dari standar yang sama. Tidak ada pengesahan otomatis |
| Rekap | GET /dashboard dan /reports memakai period_id dan bila perlu unit_id | Bandingkan dengan laporan yang dikirim. Jangan mengasumsikan rasio universal. Ulangi akses detail dengan pejabat unit lain, target 403 atau 404 |

Periksa GET /public/news tanpa token. Hanya ringkasan yang disetujui boleh tampil. Jangan mengubah confirmed menjadi true tanpa persetujuan publikasi. Untuk pelaporan bug, kirim method, path tanpa rahasia, status, role simulasi, waktu dan pesan error yang disanitasi. Jangan kirim screenshot yang memuat kredensial atau sesi.

Rujukan [impor Postman](https://learning.postman.com/docs/getting-started/importing-and-exporting/importing-data/), [environment](https://learning.postman.com/docs/sending-requests/variables/environment-variables/), [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) dan [SSH local forwarding](https://man.openbsd.org/ssh.1).

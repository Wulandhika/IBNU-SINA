# Integrasi SIMUTU UIS

Mulai dengan [langkah login, CORS dan pengujian alur](INTEGRASI-FRONTEND.md).

Untuk upload dan ekstraksi dokumen Penetapan, lihat [document processing](DOCUMENT-PROCESSING.md).

Gunakan [daftar route](ENDPOINTS.md) dan [koleksi Postman](SIMUTU.postman_collection.json). Jalankan `node integration/collection.js` setelah perubahan route. Generator memeriksa kecocokan method dan path dengan Express. Contoh adalah data simulasi. Jangan menjalankan seluruh koleksi otomatis karena ada operasi penulisan, perubahan sesi dan publikasi.

## Server dan autentikasi

Setup mandiri laptop tim memakai http://localhost:5000/api. Variabel Postman `base_url` hanya memuat origin tanpa /api karena koleksi sudah menambahkannya. GET / adalah pemeriksaan server di luar prefix. Origin frontend lokal bawaan http://localhost:5173. Ikuti [setup backend tim](SETUP-BACKEND-TIM.md) untuk database dan akun lokal; [panduan QA pengembang](DATABASE.md) memakai proses/port terpisah dan bukan syarat integrasi frontend. Jangan arahkan tes ke database utama.

1. Impor koleksi dan aktifkan environment Postman privat. Isi email dan password simulasi secara lokal. Login lewat POST /auth/login. Skrip menyimpan token di environment aktif. Jangan ekspor environment atau mencetak token. Gunakan environment berbeda per identitas agar sesi tidak tertukar.
2. Untuk endpoint internal gunakan header Authorization dengan tipe Bearer dan variabel token. Gunakan Content-Type application/json pada request dengan body. Kirim ID BIGINT sebagai string desimal positif. Nilai numeric PostgreSQL biasanya diterima sebagai string. Gunakan tanggal YYYY-MM-DD dan zona Asia/Jakarta.
3. Login menerima email dan password, mengembalikan data.token dan data.user. GET /auth/me mengembalikan profil, roles, unit_id dan program_id. GET /my-terms memberi array id penugasan, position_id, unit_id dan role_name. Peran login yang tersedia ialah super_admin, rektor, kepala_lpmi, auditor, dekan, kaprodi, kepala_unit. Tidak ada pendaftaran mandiri.
4. JWT berlaku sampai delapan jam. Login ulang setelah perubahan akun atau serah terima jabatan. Cek /my-terms sebelum membuka data internal. Backend memvalidasi ulang kewenangan pada setiap permintaan. Batas login 10 request per 15 menit per alamat IP pada satu proses.

## Kontrak respons

Sukses tunggal menggunakan objek data. Daftar menggunakan data array dan biasanya total, kecuali API publik yang mengembalikan page serta limit. GET / dan /health hanya mengembalikan success dan message. Respons kegagalan selalu ditangani berdasarkan HTTP status. Jangan membuat percabangan berdasarkan teks message.

```json
{"success":true,"message":"Daftar organisasi berhasil diambil","total":1,"page":1,"limit":20,"data":[{"id":"12","faculty_code":"SIM","faculty_name":"Simulasi","created_at":"2026-12-17T00:00:00.000Z"}]}
```

```json
{"success":false,"message":"Di luar kewenangan"}
```

| HTTP | Tindakan klien |
|---|---|
| 200, 201 | Gunakan data. Simpan ID hasil pembuatan untuk permintaan terkait |
| 400 | Periksa tipe, field, URL, tanggal, ID atau relasi |
| 401 | Bersihkan sesi lokal lalu login ulang |
| 403 | Akses ditolak, akun nonaktif atau penugasan tidak berlaku |
| 404 | Objek tidak ditemukan dalam lingkup, termasuk periode atau kondisi yang tidak cocok |
| 409 | Muat ulang data karena konflik, duplikasi atau perubahan status |
| 413, 429 | Body melebihi 100 KB atau terlalu banyak percobaan login |
| 500, 503 | Tunda operasi. Periksa kesiapan migration dan provider melalui administrator |

## Parameter dan bentuk hasil

| Kelompok | Permintaan dan hasil |
|---|---|
| users, faculties, study-programs, units | GET daftar menerima page=1, limit=50 (maksimum 100) dan search sepanjang 200 karakter. Prodi dan unit menerima faculty_id. GET detail, POST dan PUT mengembalikan objek dengan id dan field tabel yang diizinkan. PUT adalah penggantian lengkap. Total daftar terpaginasikan menunjukkan jumlah seluruh hasil sesuai filter, sementara total daftar PPEPP menunjukkan panjang array hasil. Nama dan email maksimal 200 karakter. Reset memerlukan 12 karakter dan maksimum 72 byte. Gunakan boolean untuk is_active. Hanya satu role pada pembuatan dan edit. PUT pengguna mengharuskan unit_id serta program_id, gunakan null jika tidak relevan |
| study-programs/:id/unit | GET atau PUT memberi program_id, program_code, program_name, faculty_id dan unit_id. PUT menerima unit_id saja. Pasangan harus sefakultas dan unik. Tidak dapat ditimpa |
| positions | POST memberi id jabatan. POST terms memberi id penugasan, position_id, user_id, started_at, ends_on, revoked_at, appointed_by. Tanggal akhir inklusif dan opsional. Mulai saat pencatatan. Kirim previous_term_id null untuk pejabat pertama, ID terakhir untuk mengganti. GET terms berisi riwayat dan status. PATCH revoke memerlukan term_id |
| periods | GET daftar, active dan detail memberi id, annual_start, academic_year, start_date, end_date, status, odd_end, even_start dan semesters.ganjil serta semesters.genap berupa pasangan tanggal. POST menerima tahun mulai integer. PATCH activate dengan {} hanya untuk draft yang sesuai kalender, periode sebelumnya ditutup saat pergantian |
| standards, indicators | POST standar mengembalikan baris versi. Gunakan data.id sebagai version_id dan data.standard_id untuk membuat versi berikutnya. GET indikator memerlukan version_id dalam query. Kode indikator unik global sesuai schema lama, gunakan kode baru untuk versi baru |
| standard-assignments, targets | GET matriks, detail dan target mengembalikan array baris per indikator. id adalah assignment_id. Baris berisi unit_id, standard_id, version_id, indicator_id, target_value, metode, satuan, implementation_id, report_status dan realization_value. POST batch mengembalikan array penugasan, maksimal 200 unit/standar dan 200 target per entri. Indikator yang sudah ditugaskan tidak dapat ditambah ke versi itu |
| documents | POST metadata berdasarkan version_id dan periode, GET daftar mengembalikan riwayat termasuk document_title, document_category, file_path dan uploaded_at. Hanya versi yang ditugaskan dapat dibaca unit. Gunakan tautan Drive terbatas |
| implementations | POST mengirim semua realisasi dalam satu draft per penugasan. Respons dan GET detail berisi laporan, indicators dan evidence. indicators[].id adalah realization_id. PUT realizations/:id memperbarui nilai dan notes. POST evidence menerima realization_id. Submit dengan PATCH {} mengunci laporan. GET daftar memberikan satu baris per laporan |
| evaluations | POST memberi id evaluasi berstatus assigned. evaluator_term_id adalah ID penugasan jabatan aktif evaluator di unit berbeda. GET detail menyertakan report serta details. PATCH menyimpan catatan per realization_id sekali dan menghasilkan status recorded. Hasil evaluasi tidak mengubah nilai laporan |
| ai-suggestions | POST hanya untuk evaluator terkait sebelum hasil dicatat. request_id harus baru. Tambahkan confirm_regeneration=true untuk membuat ulang. GET riwayat berisi id, provider, suggestion_text, generated_at, generated_by dan request_id. Provider mock hanya di QA. Tidak membaca file Drive |
| ami | POST jadwal memakai auditor_term_id dan questions berupa array teks. GET detail memberi instruments, findings dan reports. Gunakan ID instrumen dalam findings dan ID laporan dalam reports/:report. Akses auditor hanya berdasarkan penugasan. Tidak ada kategori, bobot atau pengesahan otomatis |
| corrective-actions | Draf admin menggunakan tepat satu dari evaluation_detail_id dengan temuan atau finding_id AMI. Penanggung jawab harus aktif di unit terkait. GET menyertakan links dan verification_drafts. Catatan verifikasi belum berarti persetujuan |
| improvements | POST draf memerlukan evaluation_id yang tercatat, proposal_title, improvement_reason dan proposed_improvement. action_id, proposed_indicator, proposed_target dan next_version_id opsional. GET berisi jejak sumber hingga versi berikutnya |
| dashboard, reports | GET dashboard memberi jumlah standar, indikator, penugasan, target, pelaporan, evaluasi, temuan, pengendalian dan usulan. units_with_activity menghitung unit unik yang terlihat di matriks, evaluasi dan audit. achievements berisi target dan realisasi yang dikirim. GET reports memberi period_id, matrix, evaluations, audits, actions dan proposals. null menandakan bagian tidak diizinkan. Belum ada persentase universal atau ekspor |
| publications, public | POST admin hanya untuk ringkasan teks dengan bukti persetujuan approval_reference dan confirmed=true. Contoh Postman sengaja false. PATCH withdraw dengan {} menarik publikasi. GET public tanpa login menerima page dan limit maksimal 100, hanya id, title, content dan published_at. Render sebagai teks. Jangan menyalin informasi internal ke publikasi |

Filter period_id opsional di query GET matriks, targets, documents, daftar implementations, evaluations, ami, corrective-actions, improvements, reports dan dashboard. Jika parameter dihilangkan, gunakan periode aktif yang mencakup tanggal lokal saat ini. unit_id opsional di query GET matriks, targets, daftar/detail implementations, documents, dashboard dan reports. Detail objek lain memakai ID dan lingkup penugasan. Daftar PPEPP saat ini tidak dipaginasi, gunakan filter periode dan unit.

## Alur verifikasi dari Postman

### Document Processing Penetapan

Endpoint draft baru tersedia khusus Super Admin: `POST /document-imports` memakai multipart dengan `file`, `period_id`, `document_title`, `document_category`, dan `source_url` opsional. Gunakan `GET /document-imports` dan `GET /document-imports/:id` untuk daftar/pratinjau. Koreksi atau tambahkan baris dengan `PATCH /document-imports/:id/rows`, hapus baris draft yang duplikat dengan `DELETE /document-imports/:id/rows/:rowId`, lalu `POST /document-imports/:id/confirm` atau `/cancel`. Detail form-data, response, status, batas file, contoh koreksi beberapa unit, dan keterbatasan target dijelaskan di [DOCUMENT-PROCESSING.md](DOCUMENT-PROCESSING.md).

Hasil konfirmasi menjadi data sumber Penetapan. Gunakan `GET /standard-assignments` atau `GET /targets` yang sudah ada untuk tabel per indikator dan unit. Dokumen dukungan berupa tautan Google Drive tetap memakai `POST /documents`; URL tidak dibaca/diunduh.

### Alur PPEPP yang ada

1. Login admin QA. Buat fakultas, unit dengan faculty_id yang sama, prodi, lalu PUT pemetaan. Isi variabel ID dari respons, jangan mengasumsikan angka urut. Untuk jenis unit gunakan data simulasi sampai tersedia daftar resmi.
2. Buat pengguna dan jabatan dengan role dan unit yang cocok, kemudian buat terms. Kaprodi membutuhkan program_id terpetakan. Dekan membutuhkan unit berfakultas. Lakukan hal serupa untuk auditor pada unit berbeda. Login ulang di environment masing-masing.
3. Ambil periods/active. Isi period_id, buat standar dan indikator sebagai admin. Simpan dokumen dan matriks. Buka GET standard-assignments sebagai pejabat unit.
4. Buat laporan sebagai pejabat unit, simpan bukti dan submit. Buat penugasan evaluasi dan jadwal AMI sebagai admin. Masuk sebagai evaluator untuk memeriksa bukti, meminta saran simulasi dan mengisi penilaian. Catat temuan AMI secara terpisah.
5. Periksa dashboard dan reports sesuai role. Ulangi akses detail laporan dengan pejabat unit lain, harapkan 403 atau 404. Uji perubahan pejabat, sesi lama harus 401 dan laporan tetap terlihat oleh pejabat baru. Jangan mengekspor sesi.

Contoh batch satu unit, semua ID simulasi.

```json
{"period_id":"1","assignments":[{"unit_id":"10","version_id":"15","targets":[{"indicator_id":"21","target_value":3}]}]}
```

Contoh baris laporan unit sebelum submit.

```json
{"assignment_id":"22","description":"Simulasi layanan","realizations":[{"indicator_id":"21","realization_value":2,"notes":"Hari kerja"}]}
```

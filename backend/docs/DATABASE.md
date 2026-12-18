# Operasi database SIMUTU

Untuk setup mandiri anggota tim pada database lokal kosong, gunakan [SETUP-BACKEND-TIM.md](SETUP-BACKEND-TIM.md), bukan QA konfigurasi operator.

## QA lokal

Gunakan direktori backend di PowerShell. Kredensial uji dibuat secara acak sekali dalam folder privat di luar repository. Jangan menyalin qa.json ke repository atau membagikannya dengan frontend. Perintah berikut memilih server simulasi. Pengguna administrator QA lokal hanya dibuat saat pertama dijalankan. Gunakan kata sandi khusus simulasi dan simpan secara lokal. Nilai awal berikutnya tidak mereset akun yang sudah ada.

```powershell
$env:SIMUTU_QA_FILE = Read-Host 'Path absolut konfigurasi QA privat dari operator'
$env:FRONTEND_URL = 'http://localhost:5173'
$env:SIMUTU_QA_INITIAL = [System.Net.NetworkCredential]::new('', (Read-Host 'Kata sandi awal QA' -AsSecureString)).Password
try { node integration/serve.js } finally { Remove-Item Env:SIMUTU_QA_INITIAL -ErrorAction SilentlyContinue }
```

Pada start berikutnya cukup tetapkan SIMUTU_QA_FILE dan FRONTEND_URL lalu jalankan `node integration/serve.js`. Jangan menetapkan ulang SIMUTU_QA_INITIAL untuk akun yang sudah ada. Pastikan port 5001 kosong sebelum start karena bootstrap terjadi sebelum listener dibuka. Hentikan dengan Ctrl+C. Baca [panduan integrasi](INTEGRASI-FRONTEND.md).

Server mendengarkan 127.0.0.1 port 5001. Login simulasi qa.admin@example.invalid. Hindari port 5000 untuk pengujian karena dapat terhubung ke database utama. Untuk menguji UI dari origin berbeda, tentukan FRONTEND_URL pada proses QA sebelum start. Jangan ubah .env utama. Jangan memasukkan rahasia dalam command history.

## Tes

- `npm test` menjalankan tes simulasi. Node 26 telah dipakai untuk verifikasi.
- Setelah SIMUTU_QA_FILE ditetapkan, `node integration/security.js` dan `node integration/009.js` menjalankan skenario tambahan dengan data simulasi baru. `node integration/base.js` menguji akun dan konkurensi pemetaan. Kasus administrator terakhir di base hanya berlaku saat jumlah admin satu. Jalankan pertama pada skema QA kosong setelah migration. Jangan menjalankan suite secara paralel.
- Pengujian bertahap 003 sampai 009 dilakukan dengan `node integration/stages.js 003 004 005 006 007 008 009` hanya pada salinan QA bersih yang sudah menerima 001 dan 002. Setiap tahap menjalankan up, down, up dan tes HTTP. Jangan menjalankannya kembali pada salinan yang sudah termigrasi. File SQL tidak idempoten. Gunakan `node integration/003.js` dan seterusnya untuk tes saja. Tes awal memakai kalender simulasi 2026/2027, revisi tanggal fixture saat periode berganti. Tidak ada penghapusan otomatis data QA.
- `integration/qa.js` menolak database selain simutu_test, akun yang tidak sesuai, host nonlokal dan hak superuser. Koneksi tes memakai konfigurasi khusus. Kunci QA harus berbeda dari sistem utama. Restart dengan kunci QA baru saat menguji rollback 001 setelah ada sesi aktif.
- Document processing memakai `node integration/010.js` hanya setelah backup QA dibuat dan `pg_restore --list` memverifikasinya. Tes HTTP `node integration/document-processing.js` hanya menulis fixture simulasi ke simutu_test dan tidak menghapus data uji. Lihat [arsitektur dan kontrak ekstraksi](DOCUMENT-PROCESSING.md).
- Setelah perubahan dependency jalankan audit npm, verifikasi kompatibilitas runtime dan ulangi suite. Jangan memakai audit fix --force.

## Schema dan urutan deployment

File di migrations berpasangan dengan akhiran .down.sql. Gunakan nomor naik untuk penerapan dan urutan terbalik untuk rollback. Setiap file memiliki transaksi sendiri. Jangan menjalankan seluruh file dengan wildcard.

| Nomor | Perubahan | Perlindungan |
|---|---|---|
| 000 | Baseline schema-only 36 tabel dan ledger `schema_migrations`; tanpa baris data | Hanya untuk database lokal kosong; tidak memasukkan data QA/utama |
| 001 | users.token_version dan unique lower(btrim(email)) | Login ulang wajib. Sebelum rollback hentikan API dan rotasi kunci JWT agar versi -1 atau 0 lama tidak berlaku kembali |
| 002 | study_programs.unit_id dan pasangan FK dengan faculty_id | Satu unit per prodi, satu prodi per unit, fakultas sama. Rollback menolak pemetaan terisi |
| 003 | positions dan office_terms | Penugasan individual, satu term terbuka per posisi. Penugasan yang kedaluwarsa harus ditutup saat pergantian. Tidak memindahkan laporan ketika pejabat berubah |
| 004 | periods.annual_start dan satu siklus aktif, seed 2026/2027 | Entri semester lama dipertahankan dengan annual_start null. Query PPEPP wajib memeriksa annual_start. Rollback hanya menghapus baris bawaan baru yang aman menurut pemeriksaan file dan FK. Jangan gunakan jika sudah ada aktivitas |
| 005 | standard_assignments, versi indikator, scope target dan dokumen | Constraint versi dan indikator. Setiap penugasan ke unit unik per standar dan tahun. Tidak mengubah versi lama |
| 006 | implementations.assignment_id dan term_id, indikator terikat target, metadata bukti | Satu laporan tahunan per penugasan. Bukti Drive tidak diunduh |
| 007 | penugasan evaluasi, relasi realisasi, instrumen AMI dan evaluation_ai_suggestions | Saran terpisah, request_id unik per evaluasi. Tidak ada provider eksternal |
| 008 | asal tindakan dari satu temuan AMI atau detail evaluasi, hubungan usulan dan versi | finding_id dapat kosong hanya ketika evaluation_detail_id terisi. Verifikasi dan usulan masih draf |
| 009 | publications khusus teks publik terotorisasi | Terpisah dari dokumen internal. Tidak ada publikasi otomatis |
| 010 | document_imports, document_import_rows, document_import_row_units, document_import_events untuk draft ekstraksi, relasi unit, dan audit | Empat tabel baru dengan FK/unique/check; tidak mengubah tabel lama. Backup QA dibuat dan migration diterapkan pada simutu_test saja |

## Backup dan pemulihan

Simpan backup di lokasi privat di luar repository. Skrip QA backup-qa.js dan 010.js membatasi lokasi backup ke direktori Windows tertentu. Keduanya khusus lingkungan QA dan tidak diperlukan untuk instalasi tim.

Sebelum maintenance ulangi backup ke nama unik di luar repository. Verifikasi nama server dan database melalui SELECT current_database(), current_user serta versi. Gunakan pg_dump -Fc -W -d simutu -f FILE_BARU dan pg_restore --list FILE_BARU. Gunakan host, port dan akun berwenang secara eksplisit. Pulihkan ke database verifikasi kosong yang baru diizinkan lewat pg_restore -1 -W -d TARGET_KOSONG FILE_BARU. Jangan gunakan --clean atau --create. Periksa jumlah tabel, constraint, sequence, ringkasan isi tiap tabel dan hak akses. Role PostgreSQL global perlu dikelola tersendiri. Jangan menimpa simutu_restore_check yang sudah berisi salinan.

## Gerbang database utama

Belum ada persetujuan penerapan pada simutu. Jangan menjalankan migration, rollback, seed atau tes tulis padanya. Sebelum meminta izin pastikan definisi organisasi, kalender dan kebijakan akses disepakati. Nonaktifkan penulisan, ulangi backup dan restore, verifikasi target setiap file. Gunakan sesi psql -X -v ON_ERROR_STOP=1 yang terhubung ke target yang sudah diverifikasi. Periksa current_database(), current_schema(), duplikasi email, nama constraint dan lock. Terapkan satu file per tahap setelah izin. Periksa hasil COMMIT setiap tahap. Hentikan bila terjadi kesalahan. Jangan membatalkan migration dengan menghapus data operasional. Jika rollback ditolak, gunakan koreksi maju atau pulihkan ke salinan baru yang telah disetujui. Jangan pernah mengganti database utama secara otomatis.

Sebelum produksi gunakan akun runtime berhak minimum, pisahkan pemilik skema, rotasi rahasia yang pernah terekspos, batasi akses ke salinan restore dan siapkan HTTPS. Verifikasi log, retensi dan pemantauan. Perlindungan administrator terakhir bergantung pada seluruh penulis mengikuti transaksi service dan lock yang sama. SQL manual bisa melewati pengamanan aplikasi.

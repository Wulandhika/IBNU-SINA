# Setup backend SIMUTU untuk laptop tim

Panduan ini memasang backend dan PostgreSQL secara lokal pada laptop anggota tim. Prosedur ini tidak memakai `.env`, akun, backup, database QA, atau data dari laptop pengembang. Untuk pengembangan frontend pada laptop yang sama, gunakan base URL `http://localhost:5000/api`.

## Kebutuhan

- Windows 10/11 64-bit dengan PowerShell 7.2 atau lebih baru (pwsh).
- Node.js 24 atau lebih baru. Verifikasi paket: `pdfjs-dist` mengharuskan Node `>=22.13.0` atau `>=24`; proyek menetapkan Node `>=24`. Pengujian akhir dijalankan pada Node 26.13.0 dan npm 11.20.0.
- PostgreSQL 17 dan `psql` di PATH.
- Port lokal 5432 untuk PostgreSQL, 5000 untuk API, dan 5173 untuk development server frontend.

## Instalasi bersih

1. Dari direktori utama IBNU-SINA pada branch `wulan`, jalankan `cd backend`. Jangan menyalin `.env`, `node_modules`, file `*.backup`, file konfigurasi QA, atau environment Postman dari laptop lain. Pastikan `.env` tidak ada.
2. Buka PowerShell di folder backend dan jalankan `npm ci`. Perintah ini memasang versi persis dari `package-lock.json` dan membangun modul native `bcrypt` sesuai skrip paket.
3. Pastikan PostgreSQL 17 berjalan. Buka `psql -U postgres -d postgres` dari terminal lokal. Buat role aplikasi dengan hak non-superuser, setel password lewat prompt tersembunyi, lalu buat database milik role tersebut:

   ```sql
   CREATE ROLE simutu_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
   \password simutu_app
   CREATE DATABASE simutu_local OWNER simutu_app;
   ```

   `CREATE DATABASE` harus dijalankan sebagai perintah tersendiri, bukan dalam transaksi. Jika nama role/database sudah ada, gunakan nama lokal lain dan samakan dengan `.env`.

4. Salin template lalu buka file lokal untuk mengisi kredensial database yang baru dibuat:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Pertahankan `NODE_ENV=development`, `PORT=5000`, `DB_HOST=localhost`, `DB_PORT=5432`, `DB_NAME=simutu_local`, `DB_USER=simutu_app`, dan `FRONTEND_URL=http://localhost:5173`. Isi `DB_PASSWORD` dengan password lokal role. Buat JWT secret lokal baru berupa 64 byte acak (128 karakter hex), jangan memakai secret dari laptop lain:

   ```powershell
   $jwtBytes = [byte[]]::new(64)
   [Security.Cryptography.RandomNumberGenerator]::Fill($jwtBytes)
   $jwtSecret = [Convert]::ToHexString($jwtBytes)
   $envText = Get-Content .env -Raw
   $envText = [regex]::Replace($envText, '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$jwtSecret")
   Set-Content -Encoding utf8NoBOM -Path .env -Value $envText -NoNewline
   Remove-Variable jwtBytes, jwtSecret, envText
   ```

   `.env` diabaikan Git. Jangan mengirimkannya ke frontend atau menyinkronkannya ke repository.

5. Muat schema dasar tanpa data, lalu jalankan migration 001 sampai 010 berurutan:

   ```powershell
   psql -X -v ON_ERROR_STOP=1 -U simutu_app -d simutu_local -f migrations/000_base.sql
   npm run db:migrate
   ```

   `000_base.sql` berisi struktur dasar 36 tabel tanpa baris data; file ini diturunkan dari struktur baseline SIMUTU dan tidak berisi data QA. Runner hanya menerima PostgreSQL lokal non-superuser, menolak nama database `simutu`, `simutu_test`, dan `simutu_restore_check`, memeriksa checksum, mengambil advisory lock, menerapkan file 001–010, lalu mencatatnya di `schema_migrations`. Jangan menjalankan `integration/stages.js` pada database yang telah termigrasi.

6. Buat satu akun Super Admin awal. Nama, email, dan password diminta untuk sesi lokal; password tidak dicetak dan hanya hash bcrypt yang disimpan. Gunakan akun unik milik operator lokal:

   ```powershell
   $env:INITIAL_ADMIN_NAME = Read-Host 'Nama Super Admin lokal'
   $env:INITIAL_ADMIN_EMAIL = Read-Host 'Email Super Admin lokal'
   $securePassword = Read-Host 'Password awal (minimal 12 karakter)' -AsSecureString
   $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
   try {
     $env:INITIAL_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
     npm run admin:create
   } finally {
     [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
     Remove-Item Env:INITIAL_ADMIN_NAME, Env:INITIAL_ADMIN_EMAIL, Env:INITIAL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
     Remove-Variable securePassword, passwordPointer
   }
   ```

   Script menolak database yang dilindungi dan tidak mengubah password akun yang sudah ada. Jangan memakai akun atau password contoh dari QA.

7. Opsional: siapkan master data demo yang seluruh namanya berawalan `SIMULASI`. Perintah ini meminta email Super Admin lokal dan membuat fakultas/unit/standar/target dummy tanpa membuat akun atau password:

   ```powershell
   $env:DEMO_ADMIN_EMAIL = Read-Host 'Email Super Admin lokal untuk pencatatan data demo'
   try { npm run demo:seed } finally { Remove-Item Env:DEMO_ADMIN_EMAIL -ErrorAction SilentlyContinue }
   ```

   Seed idempoten, transaksional, menolak database production/nama terlindungi dan tidak menimpa kode yang sudah dipakai oleh data lain. Data demo bukan data resmi universitas.

8. Mulai backend dan cek koneksi database:

   ```powershell
   npm run dev
   ```

   Buka `http://localhost:5000/api/health`; respons sukses berarti API dan PostgreSQL lokal terhubung. Untuk proses biasa gunakan `npm start`.

## Integrasi frontend

- Atur base URL klien menjadi `http://localhost:5000/api` jika frontend dan backend berjalan pada laptop yang sama. Jangan menambahkan kredensial PostgreSQL ke frontend.
- Atur origin CORS melalui `FRONTEND_URL` di `.env`, contoh `http://localhost:5173`, tanpa path `/api` dan tanpa slash akhir. Restart backend setelah perubahan.
- CORS bukan autentikasi dan bukan firewall. Untuk browser di laptop lain, jangan membuka PostgreSQL atau mematikan firewall. Gunakan jaringan pengembangan tepercaya dengan aturan firewall dan proxy HTTPS/tunnel yang disetujui tim; origin browser harus dimasukkan tepat ke `FRONTEND_URL`.
- Postman menggunakan `http://localhost:5000` sebagai `base_url`; koleksi menambahkan `/api`. Isi kredensial hanya di environment lokal yang tidak dibagikan.

## Keterbatasan dan pemulihan

- OCR belum tersedia. PDF hasil scan tanpa text layer akan ditandai `needs_ocr`; nilai tidak ditebak.
- Target teks, rentang, atau kondisi tidak diubah otomatis menjadi angka. Target operasional lama `NUMERIC`; baris tersebut harus dikoreksi secara eksplisit atau dihapus dari draft.
- File asli tidak disimpan oleh backend document processing; ekstrak teks dan metadata disimpan untuk draft/audit.
- Migration awal hanya untuk database kosong. Jangan gunakan prosedur ini pada database utama atau salinan kerja berisi data. Sebelum migration QA berisi data, buat backup custom-format dan verifikasi dengan `pg_restore --list`.
- Jika ada migration gagal, hentikan proses, simpan pesan error yang sudah disanitasi, dan jangan menjalankan down migration otomatis. Migration dicatat berdasarkan checksum; perubahan pada file yang sudah diterapkan memerlukan review manual.

## Berkas untuk tim

Bagikan source backend, `package.json`, `package-lock.json`, migrations 000–010, `.env.example`, dan panduan ini. Jangan bagikan `.env`, konfigurasi privat, backup PostgreSQL, token, password, atau data internal.

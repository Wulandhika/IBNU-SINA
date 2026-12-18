# Document Processing Penetapan

Document processing membaca file yang diunggah di memori, membuat pratinjau terstruktur, lalu menunggu pemeriksaan admin. File asli tidak ditulis ke disk atau PostgreSQL. Isi, metadata, sumber baris, hasil koreksi, hash, dan riwayat proses disimpan di PostgreSQL QA melalui migration 010.

## Arsitektur

`POST /document-imports` → autentikasi Super Admin → multipart memory upload → validasi nama/MIME/signature/ZIP → parser terisolasi → mapping header dan baris → pencocokan unit exact → simpan draft dan audit → frontend menampilkan pratinjau → admin mengoreksi → konfirmasi transaksional → standar, indikator, target, dan assignment PPEPP.

- `services/documentProcessing/validate.js`: whitelist, signature, batas ZIP, ekstensi dan nama aman.
- `services/documentProcessing/extract.js`: pengarah parser, pembaca tabel DOCX/XLSX, dan wrapper PDF.
- `services/documentProcessing/parserWorker.js` dan `pdfWorker.js`: kerja parser dalam worker dengan batas memori dan waktu.
- `services/documentProcessing/mapping.js`: alias header, pembentukan baris, duplikasi, sumber asal, dan pencocokan unit.
- `services/documentImports.js`: draft, koreksi, audit, pemeriksaan unit, idempotensi, dan konfirmasi transaksi.
- `controllers/documentImportController.js` dan `routes/documentImportRoutes.js`: respons HTTP, role, multipart, dan rate limit.

Dependensi produksi yang ditambahkan dan dikunci versinya: `mammoth@1.13.1` untuk DOCX, `exceljs@4.4.0` untuk XLSX, `pdfjs-dist@6.5.438` untuk PDF, dan `multer@2.5.0` untuk multipart. Node 26 yang tersedia memenuhi kebutuhan runtime PDF.js. Hasil `npm audit` saat verifikasi: tidak ada advisori.

## Format, batas, dan perlindungan

| Item | Batas/perilaku |
|---|---|
| Format | `.docx`, `.pdf`, `.xlsx`; `.doc`, `.xls`, `.docm`, `.xlsm`, executable dan ekstensi lain ditolak |
| Upload | Satu file, maksimum 10 MB, memory storage, lima upload per 15 menit per IP |
| ZIP DOCX/XLSX | Central directory divalidasi; maksimum 4.000 entry, 50 MB hasil dekompresi, rasio maksimum 100:1; ZIP terenkripsi dan ZIP64 ditolak |
| XLSX | Maksimum 5.000 baris, 200 kolom, 100.000 cell per sheet; formula tidak dijalankan dan hasil formula tidak dipercaya |
| PDF | Maksimum 100 halaman dan 2 MB teks; tabel direkonstruksi memakai jarak posisi, sehingga perlu diperiksa |
| DOCX/PDF/XLSX parser | Worker maksimum 128 MB heap dan 15 detik; file rusak menghasilkan error, tidak dianggap berhasil |
| Teks database | Maksimum 2 MB; file asli tidak disimpan |
| OCR | Belum ada OCR lokal. PDF tanpa text layer mendapat status `needs_ocr` dan tidak bisa dikonfirmasi sebagai Penetapan |
| URL sumber | Google Drive/Docs opsional divalidasi dan disimpan sebagai referensi saja. Backend tidak mengunduh URL atau membaca file privat |

Mammoth mengubah struktur DOCX menjadi HTML internal agar tabel dan paragraf bisa dibaca. HTML tidak dikirim atau dirender; hanya cell/paragraf yang diambil sebagai teks. Akses file eksternal dinonaktifkan, gambar tidak di-inline, dan hasil DOCX tidak disisipkan sebagai HTML. XLSX tidak membuka macro, formula, atau tautan. Backend tidak mengikuti URL dari isi file.

Frontend harus menampilkan `raw_text`, nama/judul, dan cell hasil ekstraksi sebagai teks biasa; jangan masukkan ke `innerHTML` atau renderer HTML tanpa sanitasi.

## Mapping

Header dikenali tanpa mengunci posisi kolom:

| Field | Variasi header |
|---|---|
| Standar | Standar, Nama Standar, Standard |
| Kode standar | Kode, Kode Standar, Code |
| Pernyataan | Pernyataan, Pernyataan Standar, Isi Standar |
| Kode indikator | Kode Indikator, Kode Ind, Indicator Code |
| Indikator | Indikator, Indikator Kinerja, Nama Indikator |
| Target | Target, Target Capaian, Target Mutu, Sasaran |
| Penanggung jawab | Penanggung Jawab, Unit Penanggung Jawab, Unit, Unit Pelaksana |

Nama unit hanya otomatis cocok jika normalisasi nama menghasilkan tepat satu unit master. Nama yang tidak cocok atau cocok ke beberapa unit tetap unresolved untuk dipilih admin; unit baru tidak pernah dibuat otomatis. Beberapa unit pada satu cell dapat dipisahkan dengan titik koma, koma, baris baru, atau `|`, lalu admin dapat memilih daftar ID master.

Nilai target selalu disimpan sebagai teks pada draft. Saat konfirmasi, angka eksplisit (misalnya `100`) boleh disimpan sebagai NUMERIC. Angka dengan satuan tunggal yang eksplisit (misalnya `100%` atau `30 hari`) dipetakan ke angka dan satuan indikator, sambil mempertahankan teks sumber di `target_notes`. Rentang, kondisi, angka berformat ambigu, dan target seperti `minimal 80%` tidak diubah; konfirmasi ditolak sampai admin memperbaikinya. Schema lama mensyaratkan `standard_targets.target_value NUMERIC NOT NULL`, sehingga target kualitatif belum dapat masuk ke alur Pelaksanaan tanpa perubahan model lebih lanjut.

Baris berulang ditandai untuk pemeriksaan. Target, kode, indikator, atau unit yang tidak ada tidak ditebak. Dokumen pendukung yang tidak memiliki tabel standar tetap dapat disimpan sebagai arsip ekstraksi setelah admin memeriksa teksnya, tanpa dibuat menjadi standar/indikator palsu.

## Schema migration 010

Migration hanya menambah empat tabel; tidak ada kolom/tabel lama yang dihapus atau diubah.

| Tabel | Fungsi dan relasi |
|---|---|
| `document_imports` | Metadata, periode, pengunggah, SHA-256, status, URL referensi, teks mentah, ringkasan hasil, konfirmasi; FK ke `periods` dan `users` |
| `document_import_rows` | Field Penetapan dan target teks per baris, status verifikasi, isu, lokasi halaman/sheet/baris; FK ke import |
| `document_import_row_units` | Unit sumber dan mapping ke `organizational_units`; FK ke baris dan unit, banyak unit per baris |
| `document_import_events` | Audit upload, koreksi, konfirmasi, pembatalan; FK ke import dan actor |

Data master hasil konfirmasi memakai tabel yang sudah ada: `quality_standards`, `standard_versions`, `standard_indicators`, `standard_assignments`, `standard_targets`. Relasi `standard_assignments` sudah satu assignment per unit/standar/tahun. Import membuat assignment per unit dan target indikator yang terkait. Konfirmasi dan pembuatan PPEPP berada dalam satu transaksi; hash/periode unik dan status `confirmed` mencegah penggandaan. Koreksi atau upload draft tidak mengubah data master.

Konfirmasi import bukan pengesahan formal universitas. Status persetujuan standar tetap mengikuti SOP yang disepakati. File yang sama pada tahun akademik yang sama menolak upload ulang kecuali draft sebelumnya dibatalkan.

## Kontrak API

Semua endpoint ini memerlukan bearer JWT role `super_admin`. Tidak ada akses untuk publik atau unit pada draft dokumen. Setelah konfirmasi, unit melihat tanggung jawab lewat `GET /standard-assignments` atau `GET /targets` yang sudah menerapkan scope penugasan.

### Upload/pratinjau

`POST /api/document-imports` — `multipart/form-data`:

| Field | Tipe | Wajib | Catatan |
|---|---|---:|---|
| `file` | file | Ya | DOCX, PDF, XLSX |
| `period_id` | ID string | Ya | Periode aktif tahun akademik |
| `document_title` | teks | Ya | Maksimum 255 karakter |
| `document_category` | teks | Ya | Maksimum 100 karakter |
| `source_url` | URL string | Tidak | Hanya tautan Google Drive/Docs HTTPS yang divalidasi; tidak diunduh |

> Jangan set `Content-Type` sendiri pada browser/Postman; biarkan klien mengisi boundary multipart.

Contoh response ringkas:

```json
{
  "success": true,
  "data": {
    "id": "31",
    "period_id": "4",
    "file_format": "xlsx",
    "extraction_status": "needs_review",
    "valid_count": 1,
    "review_count": 1,
    "can_confirm": false,
    "rows": [{
      "id": "88",
      "standard_code": "SIM-STD-01",
      "standard_name": "Standar Pendidikan",
      "standard_statement": "Seluruh mata kuliah memiliki RPS",
      "indicator_name": "Mata kuliah memiliki RPS",
      "target_value": "100%",
      "units": [{ "name": "Fakultas Teknik", "status": "unmatched", "unit_id": null }],
      "source": { "type": "worksheet", "name": "Penetapan", "row": 2 },
      "status": "needs_review"
    }],
    "warnings": []
  }
}
```

`source.type` bernilai `table`, `paragraph`, `worksheet`, atau `page`. PDF menyertakan nomor halaman; XLSX menyertakan nama sheet dan baris. `can_confirm` adalah petunjuk UI, backend tetap memvalidasi ulang semua data.

### Daftar, detail, koreksi

- `GET /api/document-imports?period_id={id}` — daftar maksimal 100 draft terbaru milik admin.
- `GET /api/document-imports/{id}` — metadata, teks mentah, baris, sumber, warning, dan histori audit.
- `PATCH /api/document-imports/{id}/rows` — koreksi atau menambahkan maksimal 20 baris per request. Boleh mengubah `standard_code`, `standard_name`, `standard_statement`, `indicator_code`, `indicator_name`, `target_value_text`, dan `unit_ids`.
- `DELETE /api/document-imports/{id}/rows/{rowId}` — menghapus baris duplikat/salah dari draft yang belum dikonfirmasi; tindakan dan sumber baris dicatat di audit.

Contoh koreksi dan pemilihan multi-unit:

```json
{
  "rows": [{
    "id": "88",
    "standard_code": "SIM-STD-01",
    "target_value_text": "100%",
    "unit_ids": ["12", "15"]
  }]
}
```

Untuk menambah baris manual/OCR, hilangkan `id` dan kirim field yang sama beserta `unit_ids`. Setiap ID unit harus sudah ada di master. ID di body adalah string desimal.

### Konfirmasi dan pembatalan

- `POST /api/document-imports/{id}/confirm` — validasi ulang, buat standard/version/indicator/assignment/target dalam satu transaksi, catat audit, dan kunci draft. Konfirmasi kedua mengembalikan `already_confirmed: true` tanpa insert ulang.
- `POST /api/document-imports/{id}/cancel` — menutup draft. Draft yang dibatalkan tidak dapat diedit atau dikonfirmasi.

Contoh konfirmasi sukses:

```json
{
  "success": true,
  "data": {
    "id": "31",
    "status": "confirmed",
    "already_confirmed": false,
    "result": [
      { "assignment_id": "91", "standard_id": "41", "version_id": "42", "unit_id": "12" },
      { "assignment_id": "92", "standard_id": "41", "version_id": "42", "unit_id": "15" }
    ]
  }
}
```

Error umum: `400` isi belum lengkap/target ambigu, `401` sesi tidak ada, `403` role bukan Super Admin, `404` draft di luar kepemilikan, `409` periode tertutup/duplikasi/kode bertentangan, `413` ukuran/hasil ekstraksi di atas batas, `422` parser gagal atau timeout, `429` batas upload, `503` migration 010 belum tersedia.

### Google Drive dan PPEPP

Input link alternatif tetap tersedia melalui `POST /api/documents` yang sudah ada. Endpoint itu hanya mencatat metadata dan URL Drive; tidak mengekstrak dokumen. Upload file lokal terpisah memakai `/document-imports`.

Setelah konfirmasi, halaman Penetapan memakai `GET /api/standard-assignments?period_id={id}` atau `GET /api/targets?period_id={id}`. Pelaksana unit memakai `GET /api/targets` sesuai jabatan, lalu membuat laporan lewat `POST /api/implementations` menggunakan `assignment_id`, `indicator_id`, target dan realisasi. Tidak ada duplikasi data master untuk setiap tahap PPEPP.

## Template simulasi dan tes

Fixture programatis ada di `tests/fixtures/documentFixtures.js`: DOCX dengan tabel dan paragraf, PDF text layer dan PDF scan, serta XLSX dengan header bervariasi, baris kosong, target teks dan formula. Data fixture seluruhnya simulasi dan tidak mewakili standar resmi universitas.

Tes parser: `node --test tests/documentProcessing.test.js`. Tes HTTP dan transaksi QA: setelah konfigurasi `SIMUTU_QA_FILE` ditetapkan, jalankan `node integration/document-processing.js`. Runner hanya menerima `simutu_test` dengan role non-superuser. Tes menambah data simulasi dan tidak menghapusnya.

## Batas hasil

- OCR belum dipasang; PDF scan memerlukan input manual atau keputusan integrasi OCR lokal.
- Rekonstruksi tabel PDF berbasis posisi; tabel multi-halaman, kolom bergeser, header berulang, dan teks terpotong selalu perlu verifikasi.
- Tabel Word dipertahankan sebagai kolom; layout kompleks tidak menjamin susunan visual identik.
- Mapping header mengandalkan variasi yang tercantum dan nama unit master. Template resmi UIS belum tersedia.
- Target kualitatif/rentang dan satuan yang ambigu tetap di draft sampai admin mengoreksi; model numeric lama belum menyimpan target kualitatif untuk Pelaksanaan.
- Tidak ada provider AI, OAuth/Google Drive API, pengunduhan URL atau pengesahan formal otomatis.

# Server Primajana Stats: akun, Premium, riwayat, dan statistik

Server ini berjalan di Google Apps Script, dan semua datanya tersimpan di satu Google Spreadsheet milik Anda. Isinya:

| Lembar | Isi |
|---|---|
| `dashboard` | Ringkasan untuk admin: pengguna, Premium aktif, pendapatan per bulan, aktivitas, kunjungan |
| `pengguna` | Satu baris per akun Google: email, nama, tanggal daftar, jumlah login, paket, `premium_sampai` |
| `aktivitas` | Riwayat setiap pengguna: masuk, unggah data, analisis, unduh laporan, pembayaran |
| `pembayaran` | Setiap webhook dari Mayar.id beserta status penerapannya |
| `paket` | Daftar paket Premium: harga, harga coret, tautan pembayaran Mayar, ID produk Mayar |
| `events`, `totals`, `visitors` | Statistik publik: kunjungan, dibagikan, dikutip |

Server tidak menerima data penelitian. Dataset dan hasil analisis tersimpan di Google Drive milik masing-masing pengguna.

## A. Pasang server (sekitar 15 menit)

1. Buat Google Spreadsheet baru di [sheets.new](https://sheets.new), misalnya bernama **Primajana Stats: Server**. Bila sudah punya spreadsheet statistik dari versi 4.0/4.1, pakai yang lama saja; datanya tetap aman.
2. Di spreadsheet itu, buka **Ekstensi > Apps Script**.
3. Ganti isi `Code.gs` dengan isi **Kode.gs** dari folder ini.
4. Di baris paling atas Kode.gs, isi `CLIENT_ID` dengan OAuth Client ID yang **sama** dengan `googleClientId` di `config.js` website:
   ```js
   var CLIENT_ID = '1234567890-abcdefg.apps.googleusercontent.com';
   ```
5. Buka **Setelan proyek** (ikon roda gigi), centang **Tampilkan file manifes "appsscript.json"**, lalu ganti isinya dengan **appsscript.json** dari folder ini. Simpan.
6. Pilih fungsi **setup** lalu klik **Jalankan**, dan izinkan akses. Buka **Log eksekusi** dan catat **kunci webhook** yang tercetak di sana.
7. Klik **Terapkan > Deployment baru > Aplikasi web**, dengan pengaturan:
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**

   Lalu salin URL yang berakhiran `/exec`.
8. Di GitHub, buka `stats/config.js` dan isi:
   ```js
   googleClientId: '1234567890-abcdefg.apps.googleusercontent.com',
   serverUrl: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
   Lalu klik Commit.
9. Di **Google Cloud Console > APIs & Services > Credentials**, buka OAuth Client ID Anda. Pastikan **Authorized JavaScript origins** berisi `https://primajana.com`.

Uji cepat: buka `URL/exec?a=plans` di browser. Hasilnya harus berisi 4 paket.

Bila Kode.gs diperbarui kemudian, pakai **Terapkan > Kelola deployment > Edit (ikon pensil) > Versi: Versi baru > Terapkan** supaya URL `/exec` tidak berubah.

## B. Hubungkan Mayar.id (pembayaran Premium)

1. Masuk ke [Mayar](https://mayar.id). Untuk uji coba, pakai mode sandbox di web.mayar.io.
2. Buat **4 produk Payment Link**, satu per paket, sesuai harga di lembar `paket`:

   | kode | Nama produk di Mayar | Harga | Masa aktif |
   |---|---|---|---|
   | m1 | Primajana Stats Premium 1 bulan | Rp30.000 | 1 bulan |
   | m3 | Primajana Stats Premium 3 bulan | Rp79.000 | 3 bulan |
   | m6 | Primajana Stats Premium 6 bulan | Rp149.000 | 6 bulan |
   | m12 | Primajana Stats Premium 12 bulan | Rp249.000 | 12 bulan |

3. Salin tautan setiap produk ke kolom `tautan_mayar` di lembar `paket`. Isi juga kolom `id_produk_mayar` bila ID produk terlihat di dasbor Mayar.
4. Di Mayar, buka **Integration > Webhook**, lalu isi URL webhook:
   ```
   https://script.google.com/macros/s/XXXXXXXX/exec?a=mayar&key=KUNCI_WEBHOOK
   ```
   `KUNCI_WEBHOOK` adalah kunci yang tercatat di langkah A.6. Simpan, lalu klik tombol uji webhook. Uji ini memang tercatat sebagai "perlu dicek" karena paketnya tidak dikenali; itu normal.
5. Disarankan: di Apps Script, buka **Setelan proyek > Properti skrip** dan tambahkan `MAYAR_API_KEY` berisi API key dari Mayar (**Integration > API Key**). Dengan kunci ini, setiap pembayaran dicek ulang langsung ke Mayar sebelum Premium diaktifkan. Untuk sandbox, tambahkan juga `MAYAR_API_BASE` = `https://api.mayar.io/hl/v2`.

Cara kerja:
- Pengguna menekan **Pilih paket** di aplikasi lalu membayar di Mayar dengan email akun Google-nya.
- Mayar mengirim webhook ke server, dan server mencocokkan paket. Urutan pencocokan: `id_produk_mayar`, lalu nama produk, lalu harga.
- Server memperpanjang `premium_sampai`. Pembelian saat Premium masih aktif menambah masa aktif, bukan menggantinya.
- Di aplikasi, pengguna menekan **Periksa status pembayaran**, atau cukup kembali ke tab aplikasi; status juga diperbarui otomatis.

Bila email pembayaran berbeda dari email akun, baris di lembar `pembayaran` tetap terlihat. Aktifkan Premium secara manual dengan salah satu cara berikut:
- Ubah kolom `paket` menjadi `premium` dan isi `premium_sampai` di lembar `pengguna`.
- Atau jalankan fungsi bantu di editor Apps Script: `beriPremium('email@gmail.com', 1)`.

## C. Mengubah harga atau paket

Ubah langsung di lembar `paket`. Perubahan tampil di aplikasi dalam 5 menit.

| Kolom | Arti |
|---|---|
| `harga` | Harga saat ini (angka tanpa titik, misalnya 30000) |
| `harga_coret` | Harga sebelum diskon (boleh kosong) |
| `bulan` | Masa aktif dalam bulan |
| `aktif` | Isi `tidak` untuk menyembunyikan paket |
| `unggulan` | Isi `ya` untuk memberi label "Paling diminati" |

Batas baris gratis (bawaan 30) diatur di `config.js` (`freeRows`).

## Catatan keamanan

- Masuk hanya lewat Google. Server memeriksa token ke Google, dan tidak ada kata sandi yang disimpan.
- Sesi berlaku 30 hari dan ditandatangani dengan kunci rahasia (`SESSION_SECRET` di Properti skrip). Menghapus kunci itu lalu menjalankan `setup()` ulang akan mengeluarkan semua pengguna.
- Webhook hanya diterima bila URL-nya memuat kunci webhook yang benar. Simpan URL webhook secara rahasia.
- Batas baris paket gratis dijalankan di browser pengguna. Ini cukup untuk penggunaan umum, tetapi pengguna yang sangat paham teknis secara teori dapat mengakalinya. Aplikasi statistik berbasis browser memang tidak dapat mencegah hal ini sepenuhnya tanpa memindahkan perhitungan ke server.

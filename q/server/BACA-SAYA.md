# Server Primajana Q: akun, Premium, riwayat, dan statistik

Server ini **terpisah** dari server Primajana Stats. Ia berjalan di Google Apps Script, dan semua datanya tersimpan di satu Google Spreadsheet milik Anda. Isinya:

| Lembar | Isi |
|---|---|
| `dashboard` | Ringkasan admin: pengguna, Premium aktif, pendapatan per bulan, aktivitas, kunjungan |
| `pengguna` | Satu baris per akun Google: email, nama, tanggal daftar, jumlah login, paket, `premium_sampai` |
| `aktivitas` | Riwayat pengguna: masuk, impor, analisis, ekspor, pembayaran |
| `pembayaran` | Setiap webhook dari Mayar.id beserta statusnya (`diterapkan`, `perlu dicek`, `diteruskan`) |
| `paket` | Paket Premium Primajana Q: harga, harga coret, tautan Mayar, ID produk Mayar |
| `events`, `totals`, `visitors` | Statistik publik: kunjungan, dibagikan, dikutip |

Server tidak menerima data penelitian. Proyek, dokumen, dan rekaman tersimpan di browser atau Google Drive pengguna.

## A. Pasang server (sekitar 15 menit)

1. Buat Google Spreadsheet baru di [sheets.new](https://sheets.new), beri nama **Primajana Q: Server**. Jangan memakai spreadsheet server Primajana Stats.
2. Di spreadsheet itu, buka **Ekstensi > Apps Script**.
3. Ganti isi `Code.gs` dengan isi **Kode.gs** dari folder ini.
4. Di baris atas Kode.gs, isi `CLIENT_ID` dengan OAuth Client ID yang **sama** dengan `googleClientId` di `q/config.js`. Bila Primajana Stats dan Primajana Q sama-sama di `https://primajana.com`, Client ID yang sama boleh dipakai keduanya.
   ```js
   var CLIENT_ID = '1234567890-abcdefg.apps.googleusercontent.com';
   ```
5. **Setelan proyek** (ikon roda gigi) → centang **Tampilkan file manifes "appsscript.json"** → ganti isinya dengan **appsscript.json** dari folder ini → Simpan.
6. Pilih fungsi **setup** → **Jalankan** → izinkan akses. Buka **Log eksekusi** dan catat **kunci webhook** yang tercetak.
7. **Terapkan > Deployment baru > Aplikasi web**:
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**

   Salin URL yang berakhiran `/exec`.
8. Di GitHub, buka `q/config.js` dan isi:
   ```js
   googleClientId: '1234567890-abcdefg.apps.googleusercontent.com',
   serverUrl: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
   lalu Commit.
9. Di **Google Cloud Console > APIs & Services > Credentials**, pastikan **Authorized JavaScript origins** pada Client ID berisi `https://primajana.com`.

Uji cepat: buka `URL/exec?a=plans` di browser. Hasilnya harus berisi 4 paket berkode `q1`, `q3`, `q6`, `q12`.

Bila Kode.gs diperbarui kemudian, pakai **Terapkan > Kelola deployment > Edit (ikon pensil) > Versi: Versi baru > Terapkan** supaya URL `/exec` tidak berubah.

## B. Hubungkan Mayar.id

### B1. Buat produk

Buat **4 produk Payment Link**. Nama produk **wajib diawali "Primajana Q"** supaya server dapat membedakannya dari produk Primajana Stats.

| kode | Nama produk di Mayar | Harga | Harga coret | Masa aktif |
|---|---|---|---|---|
| q1 | Primajana Q Premium 1 bulan | Rp39.000 | – | 1 bulan |
| q3 | Primajana Q Premium 3 bulan | Rp99.000 | Rp117.000 | 3 bulan |
| q6 | Primajana Q Premium 6 bulan | Rp189.000 | Rp234.000 | 6 bulan |
| q12 | Primajana Q Premium 12 bulan | Rp319.000 | Rp468.000 | 12 bulan |

Salin tautan setiap produk ke kolom `tautan_mayar` di lembar `paket`, dan isi `id_produk_mayar` bila ID produk terlihat di dasbor Mayar. Pencocokan paket memakai urutan: `id_produk_mayar`, lalu nama produk (harus memuat "Primajana Q"), lalu harga.

### B2. Webhook: pilih salah satu cara

Mayar biasanya hanya menyimpan **satu URL webhook per akun**, padahal Primajana Stats dan Primajana Q berjualan dari akun Mayar yang sama. Ada dua cara:

**Cara 1 (disarankan): webhook ke server Primajana Q, yang meneruskan pembayaran Stats.** Server Primajana Stats tidak perlu diubah.

1. Di Mayar, **Integration > Webhook**, isi URL webhook dengan server Primajana Q:
   ```
   https://script.google.com/macros/s/URL-SERVER-Q/exec?a=mayar&key=KUNCI_WEBHOOK_Q
   ```
2. Di Apps Script server **Primajana Q**: **Setelan proyek > Properti skrip > Tambahkan properti**:
   - Nama: `FORWARD_URL`
   - Nilai: URL webhook server **Primajana Stats** yang lama, lengkap dengan kuncinya:
     `https://script.google.com/macros/s/URL-SERVER-STATS/exec?a=mayar&key=KUNCI_WEBHOOK_STATS`
3. Hasilnya: pembayaran produk "Primajana Q …" diproses di server Q; pembayaran produk lain (mis. "Primajana Stats Premium 1 bulan") diteruskan apa adanya ke server Stats dan dicatat sebagai `diteruskan` di lembar `pembayaran` server Q. Server Stats memprosesnya seperti biasa.

**Cara 2: Mayar mendukung lebih dari satu webhook.** Daftarkan URL kedua server. Server Q mengabaikan produk yang bukan miliknya (status `perlu dicek` tanpa mengubah Premium), jadi tidak ada aktivasi ganda. Pada cara ini jangan isi `FORWARD_URL`.

Setelah menyimpan webhook, klik tombol uji webhook Mayar. Uji ini memang tercatat sebagai "perlu dicek" atau "diteruskan"; itu normal.

### B3. Verifikasi ke API Mayar (disarankan)

Tambahkan Properti skrip `MAYAR_API_KEY` berisi API key Mayar (**Integration > API Key**). Setiap pembayaran akan dicek ulang langsung ke Mayar sebelum Premium diaktifkan. Untuk sandbox, tambahkan juga `MAYAR_API_BASE` = `https://api.mayar.io/hl/v2`.

### Cara kerja
- Pengguna memilih paket di **Akun > Paket**, lalu membayar di Mayar dengan email akun Google-nya (email diteruskan otomatis di tautan).
- Mayar mengirim webhook; server mencocokkan paket dan memperpanjang `premium_sampai`. Pembelian saat Premium masih aktif menambah masa aktif.
- Di aplikasi, pengguna menekan **Periksa status pembayaran** atau membuka ulang aplikasi.
- Premium Primajana Q dan Premium Primajana Stats terpisah: membeli salah satu tidak mengaktifkan yang lain.

Bila email pembayaran berbeda dari email akun, aktifkan manual: ubah kolom `paket` menjadi `premium` dan isi `premium_sampai` di lembar `pengguna`, atau jalankan `beriPremium('email@gmail.com', 1)` di editor Apps Script.

## C. Mengubah harga atau paket

Ubah langsung di lembar `paket`; perubahan tampil di aplikasi dalam 5 menit.

| Kolom | Arti |
|---|---|
| `harga` | Harga saat ini (angka tanpa titik, mis. 39000) |
| `harga_coret` | Harga sebelum diskon (boleh kosong) |
| `bulan` | Masa aktif dalam bulan |
| `aktif` | Isi `tidak` untuk menyembunyikan paket |
| `unggulan` | Isi `ya` untuk label "Paling diminati" |

Batas paket Gratis diatur di `q/config.js` (`freeLimits`: proyek, dokumen, kata, menit media).

## Catatan keamanan

- Masuk hanya lewat Google; server memeriksa token ke Google dan tidak menyimpan kata sandi.
- Sesi berlaku 30 hari dan ditandatangani dengan kunci rahasia (`SESSION_SECRET` di Properti skrip). Menghapus kunci itu lalu menjalankan `setup()` ulang akan mengeluarkan semua pengguna.
- Webhook hanya diterima bila URL-nya memuat kunci webhook yang benar. Simpan URL webhook (termasuk `FORWARD_URL`) secara rahasia.
- Batas paket Gratis dijalankan di browser pengguna. Ini cukup untuk penggunaan umum; pengguna yang sangat paham teknis secara teori dapat mengakalinya, karena analisis berjalan di browser.

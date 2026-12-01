# Server statistik Primajana Stats (kunjungan, bagikan, kutip)

Server kecil ini mencatat berapa kali aplikasi dikunjungi, dibagikan, dan dikutip. Datanya tersimpan di Google Spreadsheet milik Anda. Tidak ada nama, email, alamat IP, atau data penelitian yang disimpan; setiap browser hanya diberi ID acak.

## Pemasangan (sekali saja, sekitar 10 menit)

1. Buka [sheets.new](https://sheets.new) untuk membuat Google Spreadsheet baru. Beri nama, misalnya **Primajana Stats: Statistik penggunaan**.
2. Di spreadsheet itu, klik **Ekstensi > Apps Script**.
3. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi **Kode.gs** dari folder ini. Klik ikon simpan.
4. Klik ikon roda gigi **Setelan proyek**, centang **Tampilkan file manifes "appsscript.json" di editor**. Kembali ke **Editor**, buka `appsscript.json`, ganti isinya dengan isi **appsscript.json** dari folder ini. Simpan.
5. Di bagian atas editor, pilih fungsi **setup**, lalu klik **Jalankan**. Izinkan akses ketika diminta (pilih akun Anda, **Lanjutan**, **Buka proyek**, **Izinkan**). Setelah selesai, spreadsheet berisi lembar `events`, `totals`, `visitors`, dan `dashboard`.
6. Klik **Terapkan > Deployment baru**. Pada **Pilih jenis**, pilih **Aplikasi web**.
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
   Klik **Terapkan**, lalu salin **URL aplikasi web** yang berakhiran `/exec`.
7. Di repo GitHub, buka `stats/config.js`, klik ikon pensil, lalu isi:
   ```js
   statsUrl: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
   Klik **Commit changes**. Dalam 1 sampai 2 menit, angka kunjungan, pengunjung, dibagikan, dan dikutip muncul di halaman awal dan menu **Tentang**.

Uji cepat: buka URL `/exec` Anda ditambah `?a=stats` di browser. Hasilnya harus seperti `{"ok":true,"visits":0,...}`.

## Membaca dasbor

Lembar **dashboard** menampilkan total, kunjungan per hari, jumlah dibagikan per saluran (WhatsApp, Telegram, dan lainnya), jumlah dikutip per format (APA, Vancouver, BibTeX, dan lainnya), serta bahasa dan sumber (website atau Apps Script). Anda bisa menambahkan grafik dari menu **Sisipkan > Diagram** di Google Sheets.

## Catatan

- Satu browser dihitung satu kunjungan per hari. **Pengunjung** adalah jumlah browser unik.
- **Dikutip** dihitung setiap kali pengguna menyalin atau mengunduh sitasi dari menu **Kutip**.
- Bila kode server diperbarui, gunakan **Terapkan > Kelola deployment > Edit > Versi baru** supaya URL `/exec` tetap sama.

// Primajana Stats: pengaturan website / website settings.
// Ubah berkas ini langsung di GitHub (ikon pensil), lalu Commit.
window.PRIMAJANA_CONFIG = {
  // 1) OAuth Client ID dari Google Cloud untuk "Masuk dengan Google" (wajib untuk mengunggah dataset sendiri).
  //    Contoh: '1234567890-abcdefg.apps.googleusercontent.com'. Panduan: docs/WEBSITE.md
  //    Bila kosong: login dan batas paket gratis tidak aktif (cocok untuk uji coba lokal).
  googleClientId: '25874103193-s0585438t2fsmqoh01euqhr25f9257lm.apps.googleusercontent.com',

  // 2) URL server Primajana (akun, langganan Premium, riwayat, statistik kunjungan) dari server/BACA-SAYA.md.
  //    Contoh: 'https://script.google.com/macros/s/XXXXXXXX/exec'
  //    Bila kosong: tanpa Area Member, tanpa Premium, tanpa statistik kunjungan.
  serverUrl: 'https://script.google.com/macros/s/AKfycbwEWeYcqLvliA3KAtuE7kEz2tmFsxR5LbZ6BDGo8mwVx6LyNIfwJNujA1BAy8PbGR8U/exec',

  // 3) Batas baris paket gratis. Dataset sampai sekian baris (dan semua data contoh) gratis untuk semua uji dan peta.
  freeRows: 30,

  // DOI Zenodo (https://zenodo.org/records/24717471). Dipakai di semua format sitasi.
  doi: '10.5281/zenodo.24717471',

  // Alamat resmi aplikasi yang dipakai pada tombol Bagikan dan sitasi.
  publicUrl: 'https://primajana.com/stats/'

  // Harga dan tautan pembayaran Mayar diatur di lembar "paket" pada spreadsheet server (bukan di sini).
};

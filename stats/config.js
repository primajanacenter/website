// Primajana Stats: pengaturan website / website settings.
// Ubah berkas ini langsung di GitHub (ikon pensil), lalu Commit.
window.PRIMAJANA_CONFIG = {
  // OAuth Client ID dari Google Cloud untuk tombol "Masuk dengan Google".
  // Contoh: '1234567890-abcdefg.apps.googleusercontent.com'
  // Biarkan '' (kosong) bila belum ada: website tetap jalan, data disimpan di browser.
  // Panduan: docs/WEBSITE.md
  googleClientId: '',

  // URL server statistik (kunjungan, bagikan, kutip) dari server-statistik/BACA-SAYA.md.
  // Contoh: 'https://script.google.com/macros/s/XXXXXXXX/exec'. Kosong = statistik tidak ditampilkan.
  statsUrl: 'https://script.google.com/macros/s/AKfycbybn7klGwpGC0gXnJDoxmmcX8hvko1BmNF0jJXcfgYuzHyWCNTgFo28R5GpCLGVceJF/exec',

  // DOI Zenodo (https://zenodo.org/records/24717471). Dipakai di semua format sitasi.
  doi: '10.5281/zenodo.24717471',

  // Alamat resmi aplikasi yang dipakai pada tombol Bagikan dan sitasi.
  publicUrl: 'https://primajana.com/stats/'
};

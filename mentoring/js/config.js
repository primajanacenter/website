/*
 * KONFIGURASI PRIMAJANA MENTOR — WAJIB DIISI setelah setup (lihat README).
 * File ini juga dibaca oleh service worker (sw.js), jadi jangan pakai kode yang butuh DOM di sini.
 * Semua nilai di sini aman untuk repo publik (tidak ada kunci rahasia).
 */
var PM_CONFIG = {
  // URL Web App dari Apps Script (Deploy → Manage deployments → Web app URL), berakhiran /exec
  API_URL: 'https://script.google.com/macros/s/AKfycbyOHCBkz7iEFgWlYUOxwjwhjp9uY1-PiPjFn98Vj_PiUEvmsQ8Ls29xYCyDgBkQSGNp/exec',

  // Alamat situs utama (untuk tombol "Kembali ke Primajana")
  MAIN_SITE: 'https://primajana.com/',

  // Push notification (Firebase Cloud Messaging, gratis). Kosongkan apiKey jika belum dipakai.
  FIREBASE: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    messagingSenderId: '',
    appId: '',
  },
  // Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Key pair
  FIREBASE_VAPID_KEY: '',

  // Server STUN/TURN untuk video call. STUN Google gratis sudah cukup untuk sebagian besar jaringan.
  // Jika banyak pengguna gagal tersambung (jaringan kantor/kampus ketat), tambahkan server TURN di sini.
  ICE_SERVERS: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ],

  // Cadangan video jika koneksi langsung gagal: ruang Jitsi Meet (gratis, open source)
  JITSI_DOMAIN: 'meet.jit.si',
};

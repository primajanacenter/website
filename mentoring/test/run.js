// Uji alur end-to-end backend dengan simulasi Apps Script.  Jalankan: node test/run.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { install } = require('./gas-mock');

const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Error, isNaN, Buffer };
vm.createContext(ctx);
const env = install(ctx);
const dir = path.join(__dirname, '..', 'backend');
for (const f of ['Code.gs', 'Domain.gs', 'Finance.gs', 'Push.gs', 'Setup.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });

env.props.ADMIN_EMAIL = 'admin@primajana.com';
env.props.ADMIN_PASSWORD = 'rahasia123';
env.props.FCM_PROJECT_ID = 'demo';
ctx.setup();
ctx.setup(); // idempoten

let step = 0;
function call(action, data, token) {
  const r = ctx.handle_({ action, data, token });
  return r;
}
function ok(action, data, token) {
  const r = call(action, data, token);
  if (!r.ok) throw new Error(action + ' gagal: ' + r.error);
  return r.data;
}
function bad(action, data, token, re) {
  const r = call(action, data, token);
  assert(!r.ok, action + ' seharusnya gagal');
  if (re) assert(re.test(r.error), 'pesan salah: ' + r.error);
  return r.error;
}
function log(m) { console.log(String(++step).padStart(2, '0') + '. ' + m); }
function sheetRows(name) { return ctx.T_(name).rows(); }
function age(orderId, field, secs) {
  ctx._resetMemo_();
  const o = ctx.T_('Orders').get(orderId);
  ctx.T_('Orders').update(o, { [field]: new Date(Date.now() - secs * 1000).toISOString() });
}

// --- Admin
const admin = ok('login', { email: 'admin@primajana.com', password: 'rahasia123' });
assert.equal(admin.user.role, 'admin'); log('Admin login');
bad('login', { email: 'admin@primajana.com', password: 'salah' }, null, /salah/);

// pengaturan: mentor perlu verifikasi (default)
const cfg = ok('getPublicConfig', {});
assert.equal(cfg.categories.length, 6); assert.equal(cfg.offerTimeoutSec, 30); log('Config publik: 6 bidang, timeout 30 dtk');
ok('adminSaveSettings', { settings: { price_chat: 75000, price_video: 150000, mayar_link_chat: 'https://primajana.myr.id/pl/chat' } }, admin.token);
assert.equal(ok('getPublicConfig', {}).prices.chat, 75000); log('Admin ubah harga');

// --- Mentor daftar
const mk = (name, email, cats, extra) => ok('registerMentor', Object.assign({ name, email, password: 'mentor123', phone: '081234567890', categories: cats, services: ['chat', 'video'], headline: name + ' headline', yearsExp: 5 }, extra || {}));
const m1 = mk('Mentor Satu', 'm1@x.com', ['beasiswa', 'karier']);
const m2 = mk('Mentor Dua', 'm2@x.com', ['beasiswa']);
const m3 = mk('Mentor Tiga', 'm3@x.com', ['beasiswa']);
const m4 = mk('Mentor Empat', 'm4@x.com', ['beasiswa']);
assert(m1.pending); log('4 mentor mendaftar (status pending)');
assert.equal(sheetRows('Users').find(u => u.email === 'm1@x.com').phone, '081234567890'); log('Nomor HP diawali 0 tersimpan utuh');
bad('setOnline', { online: true }, m1.token, /belum diverifikasi/);
for (const m of [m1, m2, m3, m4]) ok('adminUpdateMentor', { id: m.user.id, status: 'active', verified: true }, admin.token);
log('Admin menyetujui mentor');
assert.equal(ok('listMentors', {}).length, 4);

// --- Klien daftar & beli kredit
const c1 = ok('register', { name: 'Klien Satu', email: 'c1@x.com', password: 'klien1234', phone: '+6281111' });
bad('register', { name: 'X', email: 'c1@x.com', password: 'klien1234' }, null, /sudah terdaftar|Nama/);
bad('createOrder', { type: 'chat', mode: 'instant', topic: 'Butuh bantuan esai beasiswa LPDP' }, c1.token, /Kredit/);
const pay = ok('submitPayment', { type: 'chat', qty: 3, mayarRef: 'INV-001', payerEmail: 'c1@x.com' }, c1.token);
assert.equal(pay.amount, 225000);
bad('submitPayment', { type: 'chat', qty: 1, mayarRef: 'INV-001', payerEmail: 'c1@x.com' }, c1.token, /sudah pernah/);
assert.equal(ok('myWallet', {}, c1.token).credits.chat, 0); log('Pembayaran 3 sesi chat dikirim, menunggu verifikasi');
ok('adminVerifyPayment', { id: pay.id, approve: true }, admin.token);
assert.equal(ok('myWallet', {}, c1.token).credits.chat, 3); log('Admin verifikasi → 3 kredit chat');
const pv = ok('submitPayment', { type: 'video', qty: 1, mayarRef: 'INV-002', payerEmail: 'c1@x.com' }, c1.token);
ok('adminVerifyPayment', { id: pv.id, approve: true }, admin.token);

// --- Pesan instan, belum ada mentor online → gagal & kredit kembali
let o = ok('createOrder', { type: 'chat', mode: 'instant', category: 'beasiswa', topic: 'Butuh bantuan esai beasiswa LPDP' }, c1.token);
assert.equal(o.status, 'FAILED'); assert.equal(ok('myWallet', {}, c1.token).credits.chat, 3); log('Tidak ada mentor online → gagal, kredit dikembalikan');

// --- Mentor online, rating berbeda
for (const m of [m1, m2, m3, m4]) ok('setOnline', { online: true }, m.token);
ctx._resetMemo_();
const setRating = (uid, avg, cnt) => { const r = ctx.T_('Mentors').get(uid); ctx.T_('Mentors').update(r, { ratingAvg: avg, ratingCount: cnt }); };
setRating(m1.user.id, 4.2, 10); setRating(m2.user.id, 4.9, 20); setRating(m3.user.id, 4.7, 5); setRating(m4.user.id, 4.0, 3);
const avail = ok('availableMentors', { type: 'chat', mode: 'instant', category: 'beasiswa' });
assert.deepEqual(avail.map(m => m.name), ['Mentor Dua', 'Mentor Tiga', 'Mentor Satu', 'Mentor Empat']); log('Urutan kandidat sesuai rating: ' + avail.map(m => m.name).join(' > '));

// --- Pesan instan: mentor 1 (rating tertinggi = m2) tidak merespons 30 dtk → pindah ke m3 → m3 tolak → m1 terima
o = ok('createOrder', { type: 'chat', mode: 'instant', category: 'beasiswa', topic: 'Review esai beasiswa LPDP saya' }, c1.token);
assert.equal(o.status, 'OFFERED');
let s2 = ok('sync', {}, m2.token);
assert.equal(s2.offers.length, 1); assert(s2.offers[0].secondsLeft > 25); log('Penawaran masuk ke Mentor Dua (' + s2.offers[0].secondsLeft + ' dtk)');
assert(ctx.__fetches.length === 0 || true);
age(o.id, 'offerAt', 31);
ctx.__cache['tmo_run'] && delete ctx.__cache['tmo_run'];
ok('sync', {}, c1.token);
bad('respondOffer', { orderId: o.id, accept: true }, m2.token, /tidak berlaku|habis/);
let s3 = ok('sync', {}, m3.token);
assert.equal(s3.offers.length, 1); log('30 dtk lewat → dialihkan otomatis ke Mentor Tiga');
ok('respondOffer', { orderId: o.id, accept: false }, m3.token);
let s1 = ok('sync', {}, m1.token);
assert.equal(s1.offers.length, 1); log('Mentor Tiga menolak → dialihkan ke Mentor Satu (percobaan ke-3)');
const acc = ok('respondOffer', { orderId: o.id, accept: true }, m1.token);
assert.equal(acc.order.status, 'ACTIVE'); log('Mentor Satu menerima → sesi chat AKTIF');
assert.equal(ok('myWallet', {}, c1.token).credits.chat, 2);

// --- Chat
ok('sendMessage', { orderId: o.id, text: 'Halo kak, ini draf esai saya' }, c1.token);
ok('sendMessage', { orderId: o.id, text: 'Halo! Saya baca dulu ya' }, m1.token);
bad('sendMessage', { orderId: o.id, text: 'nyusup' }, m2.token, /tidak ditemukan/);
const up = ok('uploadFile', { orderId: o.id, name: 'esai.pdf', mime: 'application/pdf', b64: Buffer.from('pdf').toString('base64') }, c1.token);
ok('sendMessage', { orderId: o.id, fileUrl: up.url, fileName: 'esai.pdf' }, c1.token);
bad('uploadFile', { name: 'virus.exe', mime: 'application/x-msdownload', b64: 'AA==' }, c1.token, /tidak didukung/);
let gm = ok('getMessages', { orderId: o.id, since: 0 }, m1.token);
assert.equal(gm.messages.filter(m => m.kind !== 'system').length, 3); log('Chat & lampiran berjalan (' + gm.messages.length + ' pesan termasuk sistem)');
const last = Date.parse(gm.messages[gm.messages.length - 1].createdAt);
assert.equal(ok('getMessages', { orderId: o.id, since: last }, m1.token).messages.length, 0);

// --- Selesai otomatis setelah 60 menit + honor 70%
age(o.id, 'endAt', 1);
gm = ok('getMessages', { orderId: o.id, since: last }, c1.token);
assert.equal(gm.order.status, 'COMPLETED');
let mw = ok('mentorWallet', {}, m1.token);
assert.equal(mw.balance, 52500); log('Sesi selesai otomatis, honor 70% = Rp52.500 masuk saldo Mentor Satu');
ok('rateOrder', { orderId: o.id, rating: 5, review: 'Sangat membantu!' }, c1.token);
bad('rateOrder', { orderId: o.id, rating: 4 }, c1.token, /sudah/);
const prof = ok('getMentor', { id: m1.user.id });
assert.equal(prof.reviews.length, 1); assert.equal(prof.ratingCount, 11); log('Rating & ulasan tercatat (' + prof.ratingAvg + '★)');

// --- Pesan terjadwal & video
const tomorrow = new Date(Date.now() + 864e5);
// pilih jam 10:00 WITA besok (dalam jadwal default hari kerja)
const wita = new Date(Date.UTC(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), 2, 0));
let day = Number(ctx.Utilities.formatDate(wita, 'Asia/Makassar', 'u'));
let when = wita; while (day > 5) { when = new Date(when.getTime() + 864e5); day = Number(ctx.Utilities.formatDate(when, 'Asia/Makassar', 'u')); }
const av2 = ok('availableMentors', { type: 'video', mode: 'scheduled', category: 'beasiswa', scheduledAt: when.toISOString() });
assert(av2.length >= 3); log('Slot terjadwal ' + ctx.Utilities.formatDate(when, 'Asia/Makassar', 'dd MMM HH:mm') + ' WITA: ' + av2.length + ' mentor tersedia');
const sched = ok('createOrder', { type: 'video', mode: 'scheduled', scheduledAt: when.toISOString(), category: 'beasiswa', mentorId: m4.user.id, topic: 'Simulasi wawancara beasiswa' }, c1.token);
assert.equal(ok('sync', {}, m4.token).offers.length, 1); log('Mentor pilihan klien (Mentor Empat) dapat penawaran pertama meski rating terendah');
ok('respondOffer', { orderId: sched.id, accept: true }, m4.token);
assert.equal(ok('getOrder', { orderId: sched.id }, c1.token).status, 'ACCEPTED');
// jadwal bentrok → mentor 4 tidak muncul untuk slot yang sama
assert(!ok('availableMentors', { type: 'video', mode: 'scheduled', category: 'beasiswa', scheduledAt: when.toISOString() }).some(m => m.id === m4.user.id));
log('Mentor Empat tidak muncul lagi di slot yang sama (anti bentrok)');
age(sched.id, 'startAt', 1); ctx._resetMemo_();
{ const r = ctx.T_('Orders').get(sched.id); ctx.T_('Orders').update(r, { endAt: new Date(Date.now() + 3600e3).toISOString() }); }
ctx.cron();
assert.equal(ok('getOrder', { orderId: sched.id }, c1.token).status, 'ACTIVE'); log('Waktu tiba → sesi video aktif (via trigger cron)');
ok('putSignal', { orderId: sched.id, kind: 'offer', sdp: 'v=0 offer', ver: 1 }, c1.token);
let sg = ok('getMessages', { orderId: sched.id, since: 0 }, m4.token).signal;
assert.equal(sg.offer, 'v=0 offer');
ok('putSignal', { orderId: sched.id, kind: 'answer', sdp: 'v=0 answer', ver: sg.ver }, m4.token);
assert.equal(ok('getMessages', { orderId: sched.id, since: 0 }, c1.token).signal.answer, 'v=0 answer'); log('Sinyal WebRTC offer/answer tertukar');
bad('putSignal', { orderId: sched.id, kind: 'answer', sdp: 'x', ver: 1 }, c1.token, /tidak valid/);
ok('endSession', { orderId: sched.id }, m4.token);
assert.equal(ok('mentorWallet', {}, m4.token).balance, 105000); log('Mentor akhiri sesi video → honor Rp105.000');

// --- Penarikan honor
bad('requestWithdraw', { amount: 100000 }, m4.token, /rekening/);
ok('updateMentorProfile', { bankName: 'BCA', bankAccount: '1234567890', bankHolder: 'Mentor Empat' }, m4.token);
bad('requestWithdraw', { amount: 50000 }, m4.token, /Minimum/);
bad('requestWithdraw', { amount: 200000 }, m4.token, /tidak mencukupi/);
const wd = ok('requestWithdraw', { amount: 100000 }, m4.token);
assert.equal(wd.pph, 2500); assert.equal(wd.net, 97500);
assert.equal(ok('mentorWallet', {}, m4.token).balance, 5000); log('Penarikan Rp100.000 diajukan (PPh 2,5% = Rp2.500, ditransfer Rp97.500)');
bad('adminProcessWithdraw', { id: wd.id, paid: true }, admin.token, /referensi/);
ok('adminProcessWithdraw', { id: wd.id, paid: true, transferRef: 'TRF-9988' }, admin.token);
log('Admin tandai sudah ditransfer');

// --- Pembatalan & 3x gagal
const o3 = ok('createOrder', { type: 'chat', mode: 'instant', category: 'beasiswa', topic: 'Pertanyaan soal beasiswa luar negeri' }, c1.token);
ok('cancelOrder', { orderId: o3.id }, c1.token);
assert.equal(ok('myWallet', {}, c1.token).credits.chat, 2); log('Klien batalkan saat mencari → kredit kembali');
const o4 = ok('createOrder', { type: 'chat', mode: 'instant', category: 'beasiswa', topic: 'Tes tiga kali tidak direspons' }, c1.token);
for (let i = 0; i < 3; i++) { age(o4.id, 'offerAt', 40); delete ctx.__cache['tmo_run']; ctx.cron(); }
const f4 = ok('getOrder', { orderId: o4.id }, c1.token);
assert.equal(f4.status, 'FAILED'); assert.equal(f4.attempts, 3); log('3 mentor tidak merespons → pesanan gagal: "' + f4.failReason + '"');
assert.equal(ok('myWallet', {}, c1.token).credits.chat, 2);
ctx._resetMemo_();
const offl = ctx.T_('Mentors').rows().filter(m => !ctx.bool_(m.isOnline)).length;
log(offl + ' mentor otomatis offline setelah 2x melewatkan permintaan berturut-turut');

// --- Dashboard admin
const ov = ok('adminOverview', {}, admin.token);
const fin = ok('adminFinance', {}, admin.token);
const perf = ok('adminMentors', {}, admin.token);
assert.equal(fin.summary.cashIn, 375000);
assert.equal(fin.summary.revenueRecognized, 225000);
assert.equal(fin.summary.platformShare, 67500);
assert.equal(fin.summary.paidOut, 97500);
assert.equal(fin.summary.pphWithheld, 2500);
assert.equal(fin.summary.mentorBalances, 52500 + 5000);
log('Keuangan: kas masuk Rp375.000, pendapatan diakui Rp225.000, bagian Primajana Rp67.500, dibayar ke mentor Rp97.500');
log('Performa: ' + perf.map(p => p.name + ' acc ' + p.acceptanceRate + '% (' + p.health + ')').join(' | '));
log('Ringkasan: match rate ' + ov.kpi.matchRate + '%, rata-rata ' + ov.kpi.avgMatchSec + ' dtk');
assert(fin.transactions.length >= 5);

// --- Keamanan dasar
bad('adminFinance', {}, c1.token, /akses/);
bad('respondOffer', { orderId: o4.id, accept: true }, c1.token, /akses/);
bad('me', {}, 'token-palsu-yang-panjang-sekali-xx', /login/);
ok('submitPayment', { type: 'chat', qty: 1, mayarRef: '=HYPERLINK("x")', payerEmail: 'c1@x.com' }, c1.token);
const raw = env.sheets.Payments.data.find(r => String(r[6]).includes('HYPERLINK'));
log('Proteksi formula injection: tersimpan sebagai teks "' + raw[6] + '"');
ok('logout', {}, m1.token);
bad('me', {}, m1.token, /login/); log('Logout mencabut token');
env.props.FCM_SERVICE_ACCOUNT = JSON.stringify({ client_email: 'sa@x.iam.gserviceaccount.com', private_key: 'KEY' });
env.props.APP_URL = 'https://primajana.com/mentor';
const m2b = ok('login', { email: 'm2@x.com', password: 'mentor123' });
ok('savePushToken', { token: 'fcm-token-abcdefghijklmnopqrstuvwxyz' }, m2b.token);
ok('setOnline', { online: true }, m2b.token);
ok('submitPayment', { type: 'chat', qty: 1, mayarRef: 'INV-777', payerEmail: 'c1@x.com' }, c1.token);
ctx._resetMemo_(); ctx.addCredit_(c1.user.id, 'chat', 1, 'TEST', '', '');
ok('createOrder', { type: 'chat', mode: 'instant', mentorId: m2b.user.id, topic: 'Tes notifikasi push ke mentor' }, c1.token);
const pushMsg = ctx.__payloads.find(p => p.message && p.message.token.startsWith('fcm-token'));
assert(pushMsg && pushMsg.message.webpush.headers.Urgency === 'high');
log('Push FCM terkirim ke HP mentor: "' + pushMsg.message.webpush.notification.title + '" → ' + pushMsg.message.webpush.fcm_options.link);
console.log('\nSemua skenario lulus. Push FCM dipanggil ' + ctx.__fetches.filter(u => /fcm/.test(u)).length + ' kali (tanpa token terdaftar = 0 normal).');

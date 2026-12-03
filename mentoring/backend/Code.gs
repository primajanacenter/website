/**
 * PRIMAJANA MENTOR — Backend (Google Apps Script)
 * File: Code.gs — router API, utilitas, lapisan database (Google Sheets), autentikasi, pengaturan.
 *
 * Semua permintaan dari aplikasi (PWA) masuk lewat doPost() dalam format:
 *   { action: "namaAksi", token: "tokenLogin", data: {...} }
 * dan dijawab:  { ok: true, data: ... }  atau  { ok: false, error: "pesan", code: "KODE" }
 */

/* ===================== ROUTER ===================== */

// auth: false = publik, 'any' = semua yang login, atau daftar peran ['client','mentor','admin']
// write: true = memakai kunci (LockService) agar data tidak bentrok
// Dibuat lewat fungsi agar fungsi dari file lain (Domain.gs, Finance.gs) sudah terdefinisi saat dipakai.
let _routes = null;
function routes_() {
  if (_routes) return _routes;
  _routes = {
  // publik
  ping:              { auth: false, fn: () => ({ time: nowIso_() }) },
  getPublicConfig:   { auth: false, fn: api_getPublicConfig },
  register:          { auth: false, write: true, fn: api_register },
  registerMentor:    { auth: false, write: true, fn: api_registerMentor },
  login:             { auth: false, write: true, fn: api_login },
  listMentors:       { auth: false, fn: api_listMentors },
  getMentor:         { auth: false, fn: api_getMentor },
  availableMentors:  { auth: false, fn: api_availableMentors },

  // semua pengguna login
  me:                { auth: 'any', fn: api_me },
  logout:            { auth: 'any', write: true, fn: api_logout },
  sync:              { auth: 'any', write: true, fn: api_sync },
  updateAccount:     { auth: 'any', write: true, fn: api_updateAccount },
  uploadFile:        { auth: 'any', fn: api_uploadFile },
  savePushToken:     { auth: 'any', write: true, fn: api_savePushToken },
  getNotifications:  { auth: 'any', fn: api_getNotifications },
  markNotifsRead:    { auth: 'any', write: true, fn: api_markNotifsRead },

  // pesanan / sesi (klien & mentor yang terlibat, atau admin)
  getOrder:          { auth: 'any', fn: api_getOrder },
  getMessages:       { auth: 'any', fn: api_getMessages },
  sendMessage:       { auth: 'any', write: true, fn: api_sendMessage },
  endSession:        { auth: 'any', write: true, fn: api_endSession },
  putSignal:         { auth: 'any', write: true, fn: api_putSignal },

  // klien
  createOrder:       { auth: ['client'], write: true, fn: api_createOrder },
  cancelOrder:       { auth: ['client', 'mentor'], write: true, fn: api_cancelOrder },
  rateOrder:         { auth: ['client'], write: true, fn: api_rateOrder },
  myOrders:          { auth: ['client', 'mentor'], fn: api_myOrders },
  myWallet:          { auth: ['client'], fn: api_myWallet },
  submitPayment:     { auth: ['client'], write: true, fn: api_submitPayment },

  // mentor
  setOnline:         { auth: ['mentor'], write: true, fn: api_setOnline },
  respondOffer:      { auth: ['mentor'], write: true, fn: api_respondOffer },
  getMyMentorProfile:{ auth: ['mentor'], fn: api_getMyMentorProfile },
  updateMentorProfile:{ auth: ['mentor'], write: true, fn: api_updateMentorProfile },
  setAvailability:   { auth: ['mentor'], write: true, fn: api_setAvailability },
  mentorWallet:      { auth: ['mentor'], fn: api_mentorWallet },
  requestWithdraw:   { auth: ['mentor'], write: true, fn: api_requestWithdraw },

  // admin
  adminOverview:     { auth: ['admin'], fn: api_adminOverview },
  adminMentors:      { auth: ['admin'], fn: api_adminMentors },
  adminUpdateMentor: { auth: ['admin'], write: true, fn: api_adminUpdateMentor },
  adminOrders:       { auth: ['admin'], fn: api_adminOrders },
  adminRefundOrder:  { auth: ['admin'], write: true, fn: api_adminRefundOrder },
  adminPayments:     { auth: ['admin'], fn: api_adminPayments },
  adminVerifyPayment:{ auth: ['admin'], write: true, fn: api_adminVerifyPayment },
  adminWithdrawals:  { auth: ['admin'], fn: api_adminWithdrawals },
  adminProcessWithdraw:{ auth: ['admin'], write: true, fn: api_adminProcessWithdraw },
  adminFinance:      { auth: ['admin'], fn: api_adminFinance },
  adminUsers:        { auth: ['admin'], fn: api_adminUsers },
  adminSetUserStatus:{ auth: ['admin'], write: true, fn: api_adminSetUserStatus },
  adminAdjustCredit: { auth: ['admin'], write: true, fn: api_adminAdjustCredit },
  adminSaveSettings: { auth: ['admin'], write: true, fn: api_adminSaveSettings },
  adminSaveCategory: { auth: ['admin'], write: true, fn: api_adminSaveCategory },
  adminCreateAdmin:  { auth: ['admin'], write: true, fn: api_adminCreateAdmin },
  adminArchive:      { auth: ['admin'], write: true, fn: api_adminArchive },
  };
  return _routes;
}

function doGet() {
  return json_({ ok: true, app: 'Primajana Mentor API', time: nowIso_() });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Format permintaan tidak valid', code: 'BAD_REQUEST' });
  }
  return json_(handle_(req));
}

/** Dipisah dari doPost agar mudah diuji. */
function handle_(req) {
  const def = Object.prototype.hasOwnProperty.call(routes_(), req.action) ? routes_()[req.action] : null;
  if (!def) return { ok: false, error: 'Aksi tidak dikenal', code: 'BAD_REQUEST' };
  let lock = null;
  _resetMemo_();
  try {
    let user = null;
    if (def.auth) user = requireUser_(req.token, def.auth);
    else if (req.token) user = userByToken_(req.token);
    if (def.write) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(20000)) throw new AppError('Server sedang sibuk, coba lagi sebentar.', 'BUSY');
      _resetMemo_(); // baca ulang data terbaru setelah mendapat kunci
      if (user) user = T_('Users').get(user.id) || user;
    }
    const data = def.fn(req.data || {}, user, req);
    if (def.write) SpreadsheetApp.flush();
    return { ok: true, data: data === undefined ? null : data };
  } catch (err) {
    const known = err && err.isApp;
    if (!known) console.error('ERR ' + req.action + ': ' + (err && err.stack || err));
    return { ok: false, error: known ? err.message : 'Terjadi kesalahan di server. Coba lagi.', code: known ? err.code : 'SERVER' };
  } finally {
    if (lock) try { lock.releaseLock(); } catch (e) {}
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== UTILITAS ===================== */

function AppError(message, code) {
  const e = new Error(message);
  e.isApp = true;
  e.code = code || 'ERROR';
  return e;
}
function fail_(msg, code) { throw AppError(msg, code); }
function nowIso_() { return new Date().toISOString(); }
function ms_(iso) { const t = Date.parse(iso); return isNaN(t) ? 0 : t; }
function num_(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
function bool_(v) { return v === true || v === 'true' || v === 'TRUE' || v === 1 || v === '1'; }
function str_(v, max) { v = v == null ? '' : String(v).trim(); return max ? v.slice(0, max) : v; }
function id_(prefix) {
  return prefix + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}
function parseJson_(s, def) { if (!s) return def; if (typeof s === 'object') return s; try { return JSON.parse(s); } catch (e) { return def; } }
function emailOk_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }
function list_(s) { return String(s || '').split(',').map(x => x.trim()).filter(Boolean); }
function pick_(o, keys) { const r = {}; keys.forEach(k => { if (o[k] !== undefined) r[k] = o[k]; }); return r; }

/* ===================== DATABASE (Google Sheets) ===================== */

const SCHEMA = {
  Settings:     ['key', 'value', 'note'],
  Users:        ['id', 'role', 'name', 'email', 'phone', 'passHash', 'salt', 'status', 'photoUrl', 'createdAt', 'lastLoginAt'],
  Tokens:       ['token', 'userId', 'expiresAt', 'createdAt'],
  Mentors:      ['userId', 'headline', 'bio', 'categories', 'services', 'education', 'experience', 'achievements',
                 'skills', 'languages', 'city', 'yearsExp', 'linkedin', 'docUrl', 'verified',
                 'bankName', 'bankAccount', 'bankHolder', 'npwp',
                 'isOnline', 'lastSeen', 'availability',
                 'ratingAvg', 'ratingCount', 'sessionsDone', 'offered', 'accepted', 'rejected', 'missed',
                 'consecutiveMissed', 'totalResponseMs', 'approvedAt', 'updatedAt'],
  Categories:   ['id', 'name', 'icon', 'description', 'active', 'sort'],
  Orders:       ['id', 'clientId', 'type', 'categoryId', 'mode', 'scheduledAt', 'topic', 'preferredMentorId',
                 'status', 'currentMentorId', 'offerAt', 'attempts', 'tried', 'mentorId',
                 'acceptedAt', 'startAt', 'endAt', 'completedAt', 'endedBy',
                 'price', 'mentorShare', 'platformShare', 'rating', 'review', 'ratedAt',
                 'failReason', 'reminded', 'createdAt', 'updatedAt'],
  Messages:     ['id', 'orderId', 'senderId', 'kind', 'text', 'fileUrl', 'fileName', 'createdAt'],
  Payments:     ['id', 'userId', 'type', 'qty', 'unitPrice', 'amount', 'mayarRef', 'payerEmail', 'proofUrl',
                 'status', 'creditGranted', 'note', 'createdAt', 'verifiedAt', 'verifiedBy'],
  CreditLedger: ['id', 'userId', 'type', 'delta', 'reason', 'refId', 'note', 'createdAt'],
  MentorLedger: ['id', 'mentorId', 'kind', 'amount', 'refId', 'note', 'createdAt'],
  Withdrawals:  ['id', 'mentorId', 'amount', 'pph', 'net', 'bankInfo', 'status', 'transferRef', 'note',
                 'createdAt', 'processedAt', 'processedBy'],
  Notifications:['id', 'userId', 'title', 'body', 'link', 'read', 'createdAt'],
  PushTokens:   ['token', 'userId', 'userAgent', 'updatedAt'],
};

let _ss = null;
let _tables = {};
let _settings = null;
function _resetMemo_() { _tables = {}; _settings = null; }

function ss_() {
  if (_ss) return _ss;
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) fail_('Database belum disiapkan. Jalankan fungsi setup() di Apps Script.', 'SETUP');
  _ss = SpreadsheetApp.openById(id);
  return _ss;
}

function T_(name) {
  if (!_tables[name]) _tables[name] = new Table_(name);
  return _tables[name];
}

function Table_(name) {
  this.name = name;
  this.cols = SCHEMA[name];
  this.sh = ss_().getSheetByName(name);
  if (!this.sh) fail_('Sheet "' + name + '" tidak ditemukan. Jalankan setup().', 'SETUP');
  this._rows = null;
}
Table_.prototype._obj = function (vals, rowNum) {
  const o = { _row: rowNum };
  for (let i = 0; i < this.cols.length; i++) {
    let v = vals[i];
    if (v instanceof Date) v = v.toISOString();
    o[this.cols[i]] = v;
  }
  return o;
};
Table_.prototype.rows = function () {
  if (this._rows) return this._rows;
  const n = this.sh.getLastRow();
  if (n < 2) { this._rows = []; return this._rows; }
  const vals = this.sh.getRange(2, 1, n - 1, this.cols.length).getValues();
  this._rows = vals.map((r, i) => this._obj(r, i + 2)).filter(o => o[this.cols[0]] !== '');
  return this._rows;
};
Table_.prototype.filter = function (fn) { return this.rows().filter(fn); };
Table_.prototype.find = function (fn) { return this.rows().find(fn) || null; };
Table_.prototype.get = function (id) {
  if (id === '' || id == null) return null;
  if (this._rows) return this.find(r => String(r[this.cols[0]]) === String(id));
  const hits = this.findBy(this.cols[0], id);
  return hits[0] || null;
};
/** Cari baris berdasarkan nilai satu kolom memakai TextFinder (cepat untuk sheet besar). */
Table_.prototype.findBy = function (col, value) {
  if (this._rows) return this.filter(r => String(r[col]) === String(value));
  const ci = this.cols.indexOf(col) + 1;
  const n = this.sh.getLastRow();
  if (n < 2 || ci < 1) return [];
  const cells = this.sh.getRange(2, ci, n - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findAll();
  return cells.map(c => {
    const r = c.getRow();
    return this._obj(this.sh.getRange(r, 1, 1, this.cols.length).getValues()[0], r);
  });
};
Table_.prototype.insert = function (obj) {
  const row = this.cols.map(c => cell_(obj[c]));
  this.sh.appendRow(row);
  const rec = { _row: this.sh.getLastRow() };
  this.cols.forEach(c => { rec[c] = obj[c] === undefined || obj[c] === null ? '' : obj[c]; });
  if (this._rows) this._rows.push(rec);
  return rec;
};
Table_.prototype.update = function (rec, patch) {
  Object.assign(rec, patch || {});
  const row = this.cols.map(c => cell_(rec[c]));
  this.sh.getRange(rec._row, 1, 1, this.cols.length).setValues([row]);
  return rec;
};

/** Mengamankan nilai sebelum ditulis ke Sheets (mencegah formula injection & konversi otomatis). */
function cell_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean' || typeof v === 'number') return v;
  if (typeof v === 'object') v = JSON.stringify(v);
  v = String(v);
  if (/^[=+\-@\d]/.test(v)) return "'" + v;
  return v;
}

/* ===================== PENGATURAN ===================== */

const DEFAULT_SETTINGS = {
  app_name: ['Primajana Mentor', 'Nama aplikasi'],
  price_chat: [50000, 'Harga 1 sesi konsultasi chat (Rp) — samakan dengan produk Mayar'],
  price_video: [100000, 'Harga 1 sesi konsultasi video (Rp) — samakan dengan produk Mayar'],
  mayar_link_chat: ['https://primajana.myr.id/', 'Link produk Mayar untuk konsultasi chat'],
  mayar_link_video: ['https://primajana.myr.id/', 'Link produk Mayar untuk konsultasi video'],
  mentor_share_pct: [70, 'Persentase bagian mentor (sisanya untuk Primajana)'],
  offer_timeout_sec: [30, 'Batas waktu mentor merespons permintaan (detik)'],
  max_attempts: [3, 'Berapa mentor dicoba sebelum pesanan gagal'],
  session_minutes: [60, 'Durasi satu sesi (menit)'],
  min_withdraw: [100000, 'Minimum penarikan saldo mentor (Rp)'],
  pph_rate_pct: [2.5, 'Tarif potongan PPh 21 atas honor (%) — konfirmasi ke konsultan pajak'],
  mentor_auto_approve: [false, 'true = mentor baru langsung aktif, false = perlu verifikasi admin'],
  trust_pending_payment: [false, 'true = kredit langsung diberikan sebelum admin verifikasi pembayaran'],
  cancel_hours_before: [2, 'Pesanan terjadwal bisa dibatalkan paling lambat X jam sebelum mulai'],
  timezone: ['Asia/Makassar', 'Zona waktu jadwal mentor'],
  support_whatsapp: ['', 'Nomor WhatsApp bantuan (format 628xxx)'],
};

function settings_() {
  if (_settings) return _settings;
  const cache = CacheService.getScriptCache();
  const c = cache.get('settings');
  if (c) { _settings = JSON.parse(c); return _settings; }
  const s = {};
  Object.keys(DEFAULT_SETTINGS).forEach(k => { s[k] = DEFAULT_SETTINGS[k][0]; });
  T_('Settings').rows().forEach(r => {
    if (!r.key) return;
    let v = r.value;
    const def = DEFAULT_SETTINGS[r.key] ? DEFAULT_SETTINGS[r.key][0] : undefined;
    if (typeof def === 'number') v = num_(v);
    else if (typeof def === 'boolean') v = bool_(v);
    else v = v === '' || v == null ? '' : String(v);
    s[r.key] = v;
  });
  cache.put('settings', JSON.stringify(s), 120);
  _settings = s;
  return s;
}

function price_(type) { const s = settings_(); return type === 'video' ? num_(s.price_video) : num_(s.price_chat); }

/* ===================== AUTENTIKASI ===================== */

function hash_(password, salt) {
  let h = salt + '|' + password;
  for (let i = 0; i < 200; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}

function userByToken_(token) {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const cache = CacheService.getScriptCache();
  let uid = cache.get('tok_' + token);
  if (!uid) {
    const t = T_('Tokens').get(token);
    if (!t || ms_(t.expiresAt) < Date.now()) return null;
    uid = t.userId;
    cache.put('tok_' + token, uid, 21600);
  }
  const u = T_('Users').get(uid);
  if (!u || u.status === 'suspended' || u.status === 'deleted') return null;
  return u;
}

function requireUser_(token, auth) {
  const u = userByToken_(token);
  if (!u) fail_('Sesi login berakhir. Silakan masuk lagi.', 'AUTH');
  if (Array.isArray(auth) && auth.indexOf(u.role) < 0) fail_('Anda tidak punya akses untuk fitur ini.', 'FORBIDDEN');
  return u;
}

function publicUser_(u) {
  return u ? { id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone, status: u.status, photoUrl: u.photoUrl } : null;
}

function issueToken_(u) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  T_('Tokens').insert({ token: token, userId: u.id, expiresAt: new Date(Date.now() + 30 * 864e5).toISOString(), createdAt: nowIso_() });
  CacheService.getScriptCache().put('tok_' + token, u.id, 21600);
  T_('Users').update(u, { lastLoginAt: nowIso_() });
  return token;
}

function createUser_(d, role, status) {
  const name = str_(d.name, 80), email = str_(d.email, 120).toLowerCase(), phone = str_(d.phone, 20);
  const password = String(d.password || '');
  if (name.length < 2) fail_('Nama wajib diisi.');
  if (!emailOk_(email)) fail_('Format email tidak valid.');
  if (password.length < 8) fail_('Kata sandi minimal 8 karakter.');
  if (phone && !/^[0-9+ ]{8,20}$/.test(phone)) fail_('Nomor HP tidak valid.');
  if (T_('Users').findBy('email', email).length) fail_('Email sudah terdaftar. Silakan masuk.');
  const salt = Utilities.getUuid();
  return T_('Users').insert({
    id: id_(role === 'mentor' ? 'M' : role === 'admin' ? 'A' : 'U'), role: role, name: name, email: email, phone: phone,
    passHash: hash_(password, salt), salt: salt, status: status, photoUrl: str_(d.photoUrl, 500), createdAt: nowIso_(),
  });
}

function api_register(d) {
  const u = createUser_(d, 'client', 'active');
  return { token: issueToken_(u), user: publicUser_(u) };
}

function api_login(d) {
  const email = str_(d.email, 120).toLowerCase();
  const cache = CacheService.getScriptCache();
  const key = 'lf_' + email;
  const fails = num_(cache.get(key));
  if (fails >= 6) fail_('Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  const u = T_('Users').findBy('email', email)[0];
  if (!u || u.passHash !== hash_(String(d.password || ''), u.salt)) {
    cache.put(key, String(fails + 1), 900);
    fail_('Email atau kata sandi salah.');
  }
  if (u.status === 'suspended') fail_('Akun Anda dinonaktifkan. Hubungi admin.');
  cache.remove(key);
  return { token: issueToken_(u), user: publicUser_(u) };
}

function api_logout(d, user, req) {
  const t = T_('Tokens').get(req.token);
  if (t) T_('Tokens').update(t, { expiresAt: new Date(Date.now() - 1000).toISOString() });
  CacheService.getScriptCache().remove('tok_' + req.token);
  if (user.role === 'mentor') {
    const m = T_('Mentors').get(user.id);
    if (m) T_('Mentors').update(m, { isOnline: false, updatedAt: nowIso_() });
  }
  return true;
}

function api_me(d, user) {
  const r = { user: publicUser_(user) };
  if (user.role === 'client') r.credits = creditBalance_(user.id);
  if (user.role === 'mentor') r.mentor = mentorPublic_(T_('Mentors').get(user.id), user, true);
  return r;
}

function api_updateAccount(d, user) {
  const patch = {};
  if (d.name !== undefined) { const n = str_(d.name, 80); if (n.length < 2) fail_('Nama terlalu pendek.'); patch.name = n; }
  if (d.phone !== undefined) { const p = str_(d.phone, 20); if (p && !/^[0-9+ ]{8,20}$/.test(p)) fail_('Nomor HP tidak valid.'); patch.phone = p; }
  if (d.photoUrl !== undefined) patch.photoUrl = str_(d.photoUrl, 500);
  if (d.newPassword) {
    if (user.passHash !== hash_(String(d.oldPassword || ''), user.salt)) fail_('Kata sandi lama salah.');
    if (String(d.newPassword).length < 8) fail_('Kata sandi baru minimal 8 karakter.');
    patch.salt = Utilities.getUuid();
    patch.passHash = hash_(String(d.newPassword), patch.salt);
  }
  T_('Users').update(user, patch);
  return publicUser_(user);
}

/* ===================== KONFIGURASI PUBLIK ===================== */

function api_getPublicConfig(d, user) {
  const s = settings_();
  const r = {
    appName: s.app_name,
    prices: { chat: num_(s.price_chat), video: num_(s.price_video) },
    mayarLinks: { chat: s.mayar_link_chat, video: s.mayar_link_video },
    offerTimeoutSec: num_(s.offer_timeout_sec),
    maxAttempts: num_(s.max_attempts),
    sessionMinutes: num_(s.session_minutes),
    minWithdraw: num_(s.min_withdraw),
    mentorSharePct: num_(s.mentor_share_pct),
    pphRatePct: num_(s.pph_rate_pct),
    cancelHoursBefore: num_(s.cancel_hours_before),
    timezone: s.timezone,
    supportWhatsapp: s.support_whatsapp,
    trustPendingPayment: bool_(s.trust_pending_payment),
    mentorAutoApprove: bool_(s.mentor_auto_approve),
    categories: categories_(true),
  };
  if (user && user.role === 'admin') r.allCategories = categories_(false);
  return r;
}

function categories_(activeOnly) {
  return T_('Categories').rows()
    .filter(c => !activeOnly || bool_(c.active))
    .sort((a, b) => num_(a.sort) - num_(b.sort))
    .map(c => ({ id: c.id, name: c.name, icon: c.icon, description: c.description, active: bool_(c.active), sort: num_(c.sort) }));
}

/* ===================== UNGGAH FILE (Google Drive) ===================== */

const ALLOWED_MIME = /^(image\/(png|jpe?g|webp|gif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation|spreadsheetml\.sheet)|application\/vnd\.ms-(excel|powerpoint)|text\/plain)$/;

function api_uploadFile(d, user) {
  const mime = str_(d.mime, 100), name = str_(d.name, 120).replace(/[^\w.\- ()]/g, '_') || 'file';
  if (!ALLOWED_MIME.test(mime)) fail_('Jenis file tidak didukung. Gunakan gambar, PDF, Word, Excel, atau PowerPoint.');
  const b64 = String(d.b64 || '');
  if (b64.length > 7 * 1024 * 1024) fail_('Ukuran file maksimal 5 MB.');
  if (d.orderId) orderForUser_(d.orderId, user); // pastikan berhak
  const folderId = PropertiesService.getScriptProperties().getProperty('UPLOAD_FOLDER_ID');
  if (!folderId) fail_('Folder unggahan belum disiapkan. Jalankan setup().', 'SETUP');
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, Date.now() + '_' + name);
  const file = DriveApp.getFolderById(folderId).createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fid = file.getId();
  return {
    id: fid, name: name, mime: mime,
    url: 'https://drive.google.com/file/d/' + fid + '/view',
    imgUrl: /^image\//.test(mime) ? 'https://lh3.googleusercontent.com/d/' + fid + '=w800' : '',
  };
}

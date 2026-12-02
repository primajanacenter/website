/**
 * Primajana Q: server akun, langganan, dan statistik penggunaan (Google Apps Script + Google Spreadsheet).
 * Primajana Q: accounts, subscriptions and usage statistics server. Terpisah dari server Primajana Stats.
 *
 * Fungsi:
 *   - Masuk dengan Google: memeriksa token Google lalu memberi sesi bertanda tangan (30 hari). Tanpa kata sandi.
 *   - Akun dan riwayat: lembar "pengguna" dan "aktivitas".
 *   - Langganan premium: lembar "paket" (harga, tautan Mayar) dan "pembayaran" (webhook Mayar.id).
 *   - Statistik publik: kunjungan, dibagikan, dikutip (lembar events, totals, visitors).
 *   - Penerusan webhook: Mayar biasanya hanya menyimpan satu URL webhook per akun. Pembayaran yang bukan produk
 *     Primajana Q dapat diteruskan ke server lain (mis. server Primajana Stats) lewat Properti skrip FORWARD_URL.
 *
 * Pemasangan: lihat BACA-SAYA.md. Ringkasnya: tempel berkas ini dan appsscript.json, isi CLIENT_ID di bawah,
 * jalankan setup() sekali, lalu Terapkan > Aplikasi web (Jalankan sebagai: Saya, Akses: Siapa saja).
 *
 * Data penelitian TIDAK dikirim ke server ini; proyek, dokumen, dan rekaman tersimpan di browser atau Google Drive pengguna.
 */

// ====== PENGATURAN: isi dengan OAuth Client ID yang sama dengan config.js website ======
var CLIENT_ID = '';
// =========================================================================================

var SESSION_DAYS = 30;
var TYPES = { visit: 1, share: 1, cite: 1 };
var LOG_TYPES = { upload: 1, analysis: 1, export: 1, sample: 1, project: 1, rexport: 1, upgrade_click: 1 };
var APP_NAME = 'Primajana Q';
var OWN_PRODUCT = /primajana\s*q\b/i;   // nama produk Mayar milik aplikasi ini
var SH = { events: 'events', totals: 'totals', visitors: 'visitors', dash: 'dashboard', users: 'pengguna', act: 'aktivitas', pay: 'pembayaran', plans: 'paket' };
var USER_COLS = ['email', 'google_id', 'nama', 'foto', 'terdaftar', 'terakhir_masuk', 'jumlah_masuk', 'paket', 'premium_sampai', 'catatan'];
var PAY_COLS = ['waktu', 'id_transaksi', 'email', 'nama', 'jumlah', 'id_produk', 'nama_produk', 'kode_paket', 'bulan', 'status', 'diperiksa_api', 'premium_sampai', 'catatan'];
var PLAN_COLS = ['kode', 'nama_id', 'nama_en', 'bulan', 'harga', 'harga_coret', 'tautan_mayar', 'id_produk_mayar', 'aktif', 'unggulan'];

// ------------------------------------------------------------------ setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
  function sheet(name, header) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (header && sh.getLastRow() === 0) { sh.appendRow(header); sh.setFrozenRows(1); sh.getRange(1, 1, 1, header.length).setFontWeight('bold').setBackground('#e8eef4'); }
    return sh;
  }
  sheet(SH.events, ['waktu', 'jenis', 'saluran', 'bahasa', 'versi', 'id_browser', 'sumber']);
  var tot = sheet(SH.totals, ['kunci', 'nilai']);
  if (tot.getLastRow() < 2) tot.getRange(2, 1, 5, 2).setValues([['visits', 0], ['visitors', 0], ['shares', 0], ['cites', 0], ['since', new Date()]]);
  sheet(SH.visitors, ['id_browser', 'pertama_kali']);
  var us = sheet(SH.users, USER_COLS); us.getRange('I:I').setNumberFormat('yyyy-mm-dd hh:mm');
  sheet(SH.act, ['waktu', 'email', 'jenis', 'keterangan']);
  sheet(SH.pay, PAY_COLS);
  var pl = sheet(SH.plans, PLAN_COLS);
  if (pl.getLastRow() < 2) pl.getRange(2, 1, 4, PLAN_COLS.length).setValues([
    ['q1', 'Premium 1 bulan', 'Premium 1 month', 1, 39000, '', '', '', 'ya', ''],
    ['q3', 'Premium 3 bulan', 'Premium 3 months', 3, 99000, 117000, '', '', 'ya', ''],
    ['q6', 'Premium 6 bulan', 'Premium 6 months', 6, 189000, 234000, '', '', 'ya', 'ya'],
    ['q12', 'Premium 12 bulan', 'Premium 12 months', 12, 319000, 468000, '', '', 'ya', '']]);
  if (!props.getProperty('SESSION_SECRET')) props.setProperty('SESSION_SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('WEBHOOK_KEY')) props.setProperty('WEBHOOK_KEY', Utilities.getUuid().replace(/-/g, ''));
  buildDashboard(ss);
  var url = ScriptApp.getService().getUrl();
  Logger.log('Kunci webhook Mayar: ' + props.getProperty('WEBHOOK_KEY'));
  Logger.log('URL webhook untuk Mayar (setelah deploy): ' + (url || '<URL /exec>') + '?a=mayar&key=' + props.getProperty('WEBHOOK_KEY'));
  return 'OK';
}

function buildDashboard(ss) {
  var d = ss.getSheetByName(SH.dash) || ss.insertSheet(SH.dash);
  d.clear();
  d.getRange('A1').setValue(APP_NAME + ': dasbor admin').setFontWeight('bold').setFontSize(14);
  d.getRange('A3').setValue('Ringkasan').setFontWeight('bold');
  d.getRange('A4:B12').setFormulas([
    ['="Kunjungan"', '=totals!B2'], ['="Pengunjung unik"', '=totals!B3'], ['="Dibagikan"', '=totals!B4'], ['="Dikutip"', '=totals!B5'],
    ['="Pengguna terdaftar"', '=MAX(0,COUNTA(pengguna!A:A)-1)'],
    ['="Premium aktif"', '=COUNTIFS(pengguna!H:H,"premium",pengguna!I:I,">"&NOW())'],
    ['="Pembayaran berhasil"', '=COUNTIF(pembayaran!J:J,"diterapkan")'],
    ['="Pendapatan total (Rp)"', '=SUMIF(pembayaran!J:J,"diterapkan",pembayaran!E:E)'],
    ['="Pembayaran perlu dicek"', '=COUNTIF(pembayaran!J:J,"perlu dicek")']]);
  d.getRange('D3').setValue('Pendapatan per bulan').setFontWeight('bold');
  d.getRange('D4').setFormula('=IFERROR(QUERY(pembayaran!A:J,"select year(A), month(A)+1, sum(E), count(E) where J = \'diterapkan\' group by year(A), month(A)+1 order by year(A) desc, month(A)+1 desc label year(A) \'Tahun\', month(A)+1 \'Bulan\', sum(E) \'Rp\', count(E) \'Transaksi\'",1),"Belum ada data")');
  d.getRange('I3').setValue('Pengguna baru per hari').setFontWeight('bold');
  d.getRange('I4').setFormula('=IFERROR(QUERY(pengguna!A:E,"select toDate(E), count(A) where A is not null group by toDate(E) order by toDate(E) desc label toDate(E) \'Tanggal\', count(A) \'Pengguna\'",1),"Belum ada data")');
  d.getRange('L3').setValue('Aktivitas menurut jenis').setFontWeight('bold');
  d.getRange('L4').setFormula('=IFERROR(QUERY(aktivitas!A:C,"select C, count(C) where C is not null group by C order by count(C) desc label C \'Jenis\', count(C) \'Jumlah\'",1),"Belum ada data")');
  d.getRange('O3').setValue('Kunjungan per hari').setFontWeight('bold');
  d.getRange('O4').setFormula('=IFERROR(QUERY(events!A:B,"select toDate(A), count(A) where B = \'visit\' group by toDate(A) order by toDate(A) desc label toDate(A) \'Tanggal\', count(A) \'Kunjungan\'",1),"Belum ada data")');
  d.getRange('R3').setValue('Dibagikan per saluran').setFontWeight('bold');
  d.getRange('R4').setFormula('=IFERROR(QUERY(events!B:C,"select C, count(C) where B = \'share\' group by C order by count(C) desc label C \'Saluran\', count(C) \'Jumlah\'",1),"Belum ada data")');
  d.setColumnWidths(1, 20, 115);
  ss.setActiveSheet(d);
}

// ------------------------------------------------------------------ routing
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.a === 'hit') return out(record(p), p.callback);
    if (p.a === 'stats') return out(stats(), p.callback);
    if (p.a === 'plans') return out(plans(), p.callback);
    return out({ ok: true, app: APP_NAME + ' server' }, p.callback);
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) }, p.callback);
  }
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.a === 'mayar') return out(mayarWebhook(p, e));
    if (p.a === 'hit' || p.a === 'stats') return doGet(e);
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out({ ok: false, error: 'BAD_JSON' }); }
    if (body.a === 'login') return out(login(body));
    if (body.a === 'me') return out(me(body));
    if (body.a === 'history') return out(history(body));
    if (body.a === 'log') return out(logActivity(body));
    if (body.a === 'plans') return out(plans());
    return out({ ok: false, error: 'UNKNOWN' });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function out(obj, callback) {
  var s = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w$]{0,60}$/.test(callback)) return ContentService.createTextOutput(callback + '(' + s + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
function clean(v, re, max) { v = String(v || '').slice(0, max); return re.test(v) ? v : ''; }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function withLock(fn) { var lock = LockService.getScriptLock(); lock.waitLock(15000); try { return fn(); } finally { lock.releaseLock(); } }

// ------------------------------------------------------------------ sessions (HMAC-SHA256)
function b64(s) { return Utilities.base64EncodeWebSafe(s).replace(/=+$/, ''); }
function unb64(s) { return Utilities.newBlob(Utilities.base64DecodeWebSafe(s + '==='.slice((s.length + 3) % 4))).getDataAsString(); }
function sign(payload) {
  var secret = PropertiesService.getScriptProperties().getProperty('SESSION_SECRET');
  if (!secret) throw new Error('SETUP_NEEDED');
  return b64(Utilities.computeHmacSha256Signature(payload, secret));
}
function makeSession(email, sub) {
  var payload = b64(JSON.stringify({ e: email, s: sub, x: Date.now() + SESSION_DAYS * 864e5 }));
  return payload + '.' + sign(payload);
}
function readSession(tok) {
  var parts = String(tok || '').split('.');
  if (parts.length !== 2 || sign(parts[0]) !== parts[1]) throw new Error('SESSION_INVALID');
  var p = JSON.parse(unb64(parts[0]));
  if (!p.x || p.x < Date.now()) throw new Error('SESSION_EXPIRED');
  return p;
}

// ------------------------------------------------------------------ users
function findUser(email) {
  var sh = ss_().getSheetByName(SH.users), f = sh.getRange('A:A').createTextFinder(email).matchEntireCell(true).matchCase(false).findNext();
  if (!f) return null;
  var row = f.getRow(), v = sh.getRange(row, 1, 1, USER_COLS.length).getValues()[0];
  return { row: row, v: v };
}
function userOut(v) {
  var until = v[8] instanceof Date ? v[8] : (v[8] ? new Date(v[8]) : null);
  var premium = String(v[7]) === 'premium' && until && until.getTime() > Date.now();
  return { email: v[0], name: v[2], picture: v[3], created: v[4] instanceof Date ? v[4].toISOString() : String(v[4] || ''),
    plan: premium ? 'premium' : 'free', premiumUntil: until && !isNaN(until.getTime()) ? until.toISOString() : '' };
}
function act(email, type, detail) { ss_().getSheetByName(SH.act).appendRow([new Date(), email, type, String(detail || '').slice(0, 200)]); }

// Verify the Google access token with Google, then create or update the user
function login(body) {
  var tok = String(body.accessToken || '');
  if (!tok) throw new Error('AUTH_MISSING');
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('AUTH_INVALID');
  var info = JSON.parse(r.getContentText());
  if (CLIENT_ID && info.aud !== CLIENT_ID && info.azp !== CLIENT_ID) throw new Error('AUTH_CLIENT');
  if (!info.email || String(info.email_verified) !== 'true') throw new Error('AUTH_EMAIL');
  var email = String(info.email).toLowerCase(), sub = String(info.sub || '');
  var prof = {};
  try { var pr = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true }); if (pr.getResponseCode() === 200) prof = JSON.parse(pr.getContentText()); } catch (x) { /* optional */ }
  var user = withLock(function () {
    var sh = ss_().getSheetByName(SH.users), u = findUser(email), now = new Date();
    if (!u) {
      sh.appendRow([email, sub, prof.name || '', prof.picture || '', now, now, 1, 'free', '', '']);
      u = findUser(email);
    } else {
      sh.getRange(u.row, 2, 1, 6).setValues([[sub || u.v[1], prof.name || u.v[2], prof.picture || u.v[3], u.v[4] || now, now, Number(u.v[6] || 0) + 1]]);
      u = findUser(email);
    }
    act(email, 'login', (body.lang || '') + ' ' + (body.v || ''));
    return userOut(u.v);
  });
  return { ok: true, session: makeSession(email, sub), user: user };
}
function me(body) {
  var s = readSession(body.session), u = findUser(s.e);
  if (!u) throw new Error('SESSION_INVALID');
  return { ok: true, user: userOut(u.v) };
}
function history(body) {
  var s = readSession(body.session), sh = ss_().getSheetByName(SH.act), last = sh.getLastRow(), items = [];
  if (last > 1) {
    var start = Math.max(2, last - 3000), vals = sh.getRange(start, 1, last - start + 1, 4).getValues();
    for (var i = vals.length - 1; i >= 0 && items.length < 100; i--) if (String(vals[i][1]).toLowerCase() === s.e) items.push({ time: vals[i][0] instanceof Date ? vals[i][0].toISOString() : String(vals[i][0]), type: vals[i][2], detail: vals[i][3] });
  }
  var ps = ss_().getSheetByName(SH.pay), pl = ps.getLastRow(), pays = [];
  if (pl > 1) ps.getRange(2, 1, pl - 1, PAY_COLS.length).getValues().forEach(function (r) {
    if (String(r[2]).toLowerCase() === s.e) pays.push({ time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), id: r[1], amount: r[4], plan: r[7], months: r[8], status: r[9] });
  });
  return { ok: true, items: items, payments: pays.reverse() };
}
function logActivity(body) {
  var s = readSession(body.session), type = String(body.type || '');
  if (!LOG_TYPES[type]) return { ok: false, error: 'type' };
  var cache = CacheService.getScriptCache(), ck = 'l_' + s.e, n = Number(cache.get(ck) || 0);
  if (n >= 120) return { ok: false, error: 'rate' };
  cache.put(ck, String(n + 1), 600);
  withLock(function () { act(s.e, type, body.detail); });
  return { ok: true };
}

// ------------------------------------------------------------------ plans
function plans() {
  var cache = CacheService.getScriptCache(), hit = cache.get('plans');
  if (hit) return JSON.parse(hit);
  var sh = ss_().getSheetByName(SH.plans), last = sh.getLastRow(), list = [];
  if (last > 1) sh.getRange(2, 1, last - 1, PLAN_COLS.length).getValues().forEach(function (r) {
    if (!r[0] || String(r[8]).toLowerCase() === 'tidak') return;
    list.push({ code: String(r[0]), name: { id: String(r[1]), en: String(r[2] || r[1]) }, months: Number(r[3]) || 1, price: Number(r[4]) || 0, was: Number(r[5]) || 0,
      link: String(r[6] || ''), best: /^(ya|yes|1|true)$/i.test(String(r[9])) });
  });
  var res = { ok: true, plans: list };
  cache.put('plans', JSON.stringify(res), 300);
  return res;
}
function planFor(productId, productName, amount) {
  var sh = ss_().getSheetByName(SH.plans), last = sh.getLastRow(); if (last < 2) return null;
  var rows = sh.getRange(2, 1, last - 1, PLAN_COLS.length).getValues(), i;
  for (i = 0; i < rows.length; i++) if (productId && String(rows[i][7]) && String(rows[i][7]) === String(productId)) return rows[i];
  for (i = 0; i < rows.length; i++) if (String(rows[i][0]) && productName && OWN_PRODUCT.test(productName) && String(productName).toLowerCase().indexOf(String(rows[i][1]).toLowerCase()) >= 0) return rows[i];
  for (i = 0; i < rows.length; i++) if (Number(rows[i][4]) && Number(amount) === Number(rows[i][4])) return rows[i];
  return null;
}

// ------------------------------------------------------------------ Mayar.id webhook
// URL to register in Mayar (Integration > Webhook): <URL /exec>?a=mayar&key=<WEBHOOK_KEY from setup()>
// Optional: put your Mayar API key in Script Properties as MAYAR_API_KEY so each payment is double-checked with Mayar.
function mayarWebhook(p, e) {
  var props = PropertiesService.getScriptProperties();
  if (!p.key || p.key !== props.getProperty('WEBHOOK_KEY')) return { ok: false, error: 'KEY' };
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return { ok: false, error: 'BAD_JSON' }; }
  var ev = String(body.event || body['event.received'] || body.type || ''), d = body.data || {};
  if (ev && ev !== 'payment.received') { act(String(d.customerEmail || '').toLowerCase(), 'mayar_' + ev.replace(/[^a-zA-Z.]/g, ''), String(d.productName || '')); return { ok: true, ignored: ev }; }
  var id = String(d.id || d.transactionId || ''), email = String(d.customerEmail || '').trim().toLowerCase(), amount = Number(d.amount) || 0;
  if (!id || !email) return { ok: false, error: 'DATA' };
  return withLock(function () {
    var ps = ss_().getSheetByName(SH.pay);
    if (ps.getRange('B:B').createTextFinder(id).matchEntireCell(true).findNext()) return { ok: true, duplicate: true };
    var plan = planFor(d.productId, d.productName, amount), verified = 'tidak', status = 'diterapkan', note = '', until = '';
    // not a Primajana Q product: forward it to the other server (e.g. Primajana Stats) when FORWARD_URL is set
    var fwd = props.getProperty('FORWARD_URL');
    if (fwd && !plan && !OWN_PRODUCT.test(String(d.productName || ''))) {
      var code = 0, fnote = '';
      try { var fr = UrlFetchApp.fetch(fwd, { method: 'post', contentType: 'application/json', payload: (e && e.postData && e.postData.contents) || JSON.stringify(body), muteHttpExceptions: true }); code = fr.getResponseCode(); fnote = String(fr.getContentText() || '').slice(0, 120); }
      catch (x) { fnote = String(x && x.message || x).slice(0, 120); }
      ps.appendRow([new Date(), id, email, String(d.customerName || ''), amount, String(d.productId || ''), String(d.productName || ''), '', '', code >= 200 && code < 300 ? 'diteruskan' : 'gagal diteruskan', '', '', 'HTTP ' + code + ' ' + fnote]);
      return { ok: true, forwarded: code };
    }
    var apiKey = props.getProperty('MAYAR_API_KEY');
    if (apiKey) {
      try {
        var base = props.getProperty('MAYAR_API_BASE') || 'https://api.mayar.id/hl/v2';
        var r = UrlFetchApp.fetch(base + '/transactions/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + apiKey }, muteHttpExceptions: true });
        var j = JSON.parse(r.getContentText() || '{}'), td = j.data || {};
        var tEmail = String((td.customer && td.customer.email) || td.customerEmail || '').toLowerCase();
        if (r.getResponseCode() === 200 && /^(paid|success|settled)$/i.test(String(td.status)) && (!tEmail || tEmail === email)) verified = 'ya';
        else { verified = 'gagal'; status = 'perlu dicek'; note = 'Status API: ' + r.getResponseCode() + ' ' + String(td.status || j.messages || ''); }
      } catch (x) { verified = 'gagal'; status = 'perlu dicek'; note = String(x && x.message || x).slice(0, 150); }
    } else if (d.status === false || /^(unpaid|failed|expired)$/i.test(String(d.status))) { status = 'perlu dicek'; note = 'Status webhook: ' + d.status; }
    if (!plan) { status = 'perlu dicek'; note = (note ? note + '; ' : '') + 'Paket tidak dikenali (cek id_produk_mayar/harga di lembar paket)'; }
    if (status === 'diterapkan') until = extendPremium(email, d.customerName, Number(plan[3]) || 1);
    ps.appendRow([new Date(), id, email, String(d.customerName || ''), amount, String(d.productId || ''), String(d.productName || ''), plan ? plan[0] : '', plan ? plan[3] : '', status, verified, until, note]);
    act(email, 'payment', (plan ? plan[0] : '?') + ' ' + amount + ' ' + status);
    return { ok: true, status: status };
  });
}
// Add months to the user's premium period (counted from today or from the current end date, whichever is later)
function extendPremium(email, name, months) {
  var sh = ss_().getSheetByName(SH.users), u = findUser(email), now = new Date();
  if (!u) { sh.appendRow([email, '', name || '', '', now, '', 0, 'free', '', 'dibuat dari pembayaran']); u = findUser(email); }
  var cur = u.v[8] instanceof Date ? u.v[8] : (u.v[8] ? new Date(u.v[8]) : null), start = cur && cur.getTime() > now.getTime() ? new Date(cur.getTime()) : now;
  var until = new Date(start.getTime()); until.setMonth(until.getMonth() + months);
  sh.getRange(u.row, 8, 1, 2).setValues([['premium', until]]);
  return until;
}
// Admin helper: give or extend premium by hand, e.g. beriPremium('nama@gmail.com', 1)
function beriPremium(email, months) { return withLock(function () { var u = extendPremium(String(email).toLowerCase(), '', Number(months) || 1); act(String(email).toLowerCase(), 'payment', 'manual ' + months + ' bulan'); return u; }); }

// ------------------------------------------------------------------ public counters (unchanged from v4.0)
function record(p) {
  var type = String(p.type || '');
  if (!TYPES[type]) return { ok: false, error: 'type' };
  var vid = clean(p.vid, /^[a-z0-9]{8,40}$/, 40), ch = clean(p.ch, /^[A-Za-z0-9_.-]*$/, 30);
  var lang = p.lang === 'en' ? 'en' : 'id', ver = clean(p.v, /^[0-9.]+$/, 12), src = p.src === 'gas' ? 'gas' : 'web';
  var cache = CacheService.getScriptCache(), ck = 'r_' + (vid || 'anon'), n = Number(cache.get(ck) || 0);
  if (n >= 30) return { ok: false, error: 'rate' };
  cache.put(ck, String(n + 1), 600);
  withLock(function () {
    var ss = ss_();
    ss.getSheetByName(SH.events).appendRow([new Date(), type, ch, lang, ver, vid, src]);
    var tot = ss.getSheetByName(SH.totals), row = { visit: 2, share: 4, cite: 5 }[type];
    tot.getRange(row, 2).setValue(Number(tot.getRange(row, 2).getValue() || 0) + 1);
    if (type === 'visit' && vid) {
      var vs = ss.getSheetByName(SH.visitors);
      if (!vs.createTextFinder(vid).matchEntireCell(true).findNext()) {
        vs.appendRow([vid, new Date()]);
        tot.getRange(3, 2).setValue(Number(tot.getRange(3, 2).getValue() || 0) + 1);
      }
    }
  });
  cache.remove('stats');
  return { ok: true };
}
function stats() {
  var cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  var v = ss_().getSheetByName(SH.totals).getRange(2, 2, 5, 1).getValues();
  var res = { ok: true, visits: Number(v[0][0]) || 0, visitors: Number(v[1][0]) || 0, shares: Number(v[2][0]) || 0, cites: Number(v[3][0]) || 0,
    since: v[4][0] instanceof Date ? v[4][0].toISOString().slice(0, 10) : '' };
  cache.put('stats', JSON.stringify(res), 60);
  return res;
}

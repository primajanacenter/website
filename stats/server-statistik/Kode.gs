/**
 * Primajana Stats: server penghitung kunjungan, bagikan, dan kutip (Google Apps Script + Google Spreadsheet).
 * Primajana Stats: visit, share and citation counter server.
 *
 * Pemasangan singkat (lihat BACA-SAYA.md):
 *   1. Buat Google Spreadsheet baru, buka Ekstensi > Apps Script, tempel berkas ini dan appsscript.json.
 *   2. Jalankan fungsi setup() sekali (izinkan akses).
 *   3. Terapkan > Deployment baru > Aplikasi web: Jalankan sebagai "Saya", Akses "Siapa saja".
 *   4. Salin URL /exec ke config.js website: statsUrl: 'https://script.google.com/macros/s/.../exec'
 *
 * Data yang disimpan: waktu, jenis (visit/share/cite), saluran, bahasa, versi, ID acak browser, sumber (web/gas).
 * Tidak ada nama, email, alamat IP, atau data penelitian yang disimpan.
 */
var TYPES = { visit: 1, share: 1, cite: 1 };
var SHEETS = { events: 'events', totals: 'totals', visitors: 'visitors', daily: 'dashboard' };

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  function sheet(name, header) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (header && sh.getLastRow() === 0) { sh.appendRow(header); sh.setFrozenRows(1); sh.getRange(1, 1, 1, header.length).setFontWeight('bold'); }
    return sh;
  }
  sheet(SHEETS.events, ['waktu', 'jenis', 'saluran', 'bahasa', 'versi', 'id_browser', 'sumber']);
  var tot = sheet(SHEETS.totals, ['kunci', 'nilai']);
  if (tot.getLastRow() < 2) tot.getRange(2, 1, 5, 2).setValues([['visits', 0], ['visitors', 0], ['shares', 0], ['cites', 0], ['since', new Date()]]);
  sheet(SHEETS.visitors, ['id_browser', 'pertama_kali']);
  var dash = sheet(SHEETS.daily);
  dash.clear();
  dash.getRange('A1').setValue('Primajana Stats: ringkasan penggunaan').setFontWeight('bold').setFontSize(14);
  dash.getRange('A3:B3').setValues([['Ringkasan', '']]).setFontWeight('bold');
  dash.getRange('A4:B7').setFormulas([['="Kunjungan"', '=totals!B2'], ['="Pengunjung unik"', '=totals!B3'], ['="Dibagikan"', '=totals!B4'], ['="Dikutip"', '=totals!B5']]);
  dash.getRange('D3').setValue('Kunjungan per hari').setFontWeight('bold');
  dash.getRange('D4').setFormula('=IFERROR(QUERY(events!A:B,"select toDate(A), count(A) where B = \'visit\' group by toDate(A) order by toDate(A) desc label toDate(A) \'Tanggal\', count(A) \'Kunjungan\'",1),"Belum ada data")');
  dash.getRange('G3').setValue('Dibagikan per saluran').setFontWeight('bold');
  dash.getRange('G4').setFormula('=IFERROR(QUERY(events!B:C,"select C, count(C) where B = \'share\' group by C order by count(C) desc label C \'Saluran\', count(C) \'Jumlah\'",1),"Belum ada data")');
  dash.getRange('J3').setValue('Dikutip per format').setFontWeight('bold');
  dash.getRange('J4').setFormula('=IFERROR(QUERY(events!B:C,"select C, count(C) where B = \'cite\' group by C order by count(C) desc label C \'Format\', count(C) \'Jumlah\'",1),"Belum ada data")');
  dash.getRange('M3').setValue('Bahasa dan sumber').setFontWeight('bold');
  dash.getRange('M4').setFormula('=IFERROR(QUERY(events!B:G,"select D, G, count(B) where B = \'visit\' group by D, G label D \'Bahasa\', G \'Sumber\', count(B) \'Kunjungan\'",1),"Belum ada data")');
  dash.setColumnWidths(1, 16, 120);
  ss.setActiveSheet(dash);
  return 'OK';
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.a === 'hit') return out(record(p), p.callback);
    if (p.a === 'stats') return out(stats(), p.callback);
    return out({ ok: true, app: 'Primajana Stats counter' }, p.callback);
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) }, p.callback);
  }
}
function doPost(e) { return doGet({ parameter: (e && e.parameter) || {} }); }

function clean(v, re, max) { v = String(v || '').slice(0, max); return re.test(v) ? v : ''; }

function record(p) {
  var type = String(p.type || '');
  if (!TYPES[type]) return { ok: false, error: 'type' };
  var vid = clean(p.vid, /^[a-z0-9]{8,40}$/, 40), ch = clean(p.ch, /^[A-Za-z0-9_.-]*$/, 30);
  var lang = p.lang === 'en' ? 'en' : 'id', ver = clean(p.v, /^[0-9.]+$/, 12), src = p.src === 'gas' ? 'gas' : 'web';
  // simple flood protection: at most 30 events per browser per 10 minutes
  var cache = CacheService.getScriptCache(), ck = 'r_' + (vid || 'anon'), n = Number(cache.get(ck) || 0);
  if (n >= 30) return { ok: false, error: 'rate' };
  cache.put(ck, String(n + 1), 600);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ss.getSheetByName(SHEETS.events).appendRow([new Date(), type, ch, lang, ver, vid, src]);
    var tot = ss.getSheetByName(SHEETS.totals), row = { visit: 2, share: 4, cite: 5 }[type];
    tot.getRange(row, 2).setValue(Number(tot.getRange(row, 2).getValue() || 0) + 1);
    if (type === 'visit' && vid) {
      var vs = ss.getSheetByName(SHEETS.visitors);
      if (!vs.createTextFinder(vid).matchEntireCell(true).findNext()) {
        vs.appendRow([vid, new Date()]);
        tot.getRange(3, 2).setValue(Number(tot.getRange(3, 2).getValue() || 0) + 1);
      }
    }
  } finally { lock.releaseLock(); }
  cache.remove('stats');
  return { ok: true };
}

function stats() {
  var cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  var v = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.totals).getRange(2, 2, 5, 1).getValues();
  var res = { ok: true, visits: Number(v[0][0]) || 0, visitors: Number(v[1][0]) || 0, shares: Number(v[2][0]) || 0, cites: Number(v[3][0]) || 0,
    since: v[4][0] instanceof Date ? v[4][0].toISOString().slice(0, 10) : '' };
  cache.put('stats', JSON.stringify(res), 60);
  return res;
}

function out(obj, callback) {
  var s = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w$]{0,60}$/.test(callback)) return ContentService.createTextOutput(callback + '(' + s + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

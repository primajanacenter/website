// Simulasi minimal layanan Google Apps Script untuk menguji backend di Node.js
const crypto = require('crypto');

function makeSheet(name) {
  const data = []; // array of rows (arrays), row 1 = data[0]
  const sh = {
    name, data,
    getName: () => name,
    getLastRow: () => data.length,
    appendRow(row) { data.push(row.map(norm)); return sh; },
    setFrozenRows() { return sh; },
    deleteRow(r) { data.splice(r - 1, 1); },
    getRange(r, c, nr = 1, nc = 1) {
      const rng = {
        getValues() {
          const out = [];
          for (let i = 0; i < nr; i++) { const row = data[r - 1 + i] || []; const o = []; for (let j = 0; j < nc; j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); out.push(o); }
          return out;
        },
        setValues(vals) {
          for (let i = 0; i < nr; i++) { while (data.length < r + i) data.push([]); const row = data[r - 1 + i]; for (let j = 0; j < nc; j++) row[c - 1 + j] = norm(vals[i][j]); }
          return rng;
        },
        setFontWeight: () => rng, setBackground: () => rng, setFontColor: () => rng,
        createTextFinder(text) {
          const tf = { matchEntireCell: () => tf, findAll() {
            const hits = [];
            for (let i = 0; i < nr; i++) { const v = (data[r - 1 + i] || [])[c - 1]; if (String(v === undefined ? '' : v).toLowerCase() === String(text).toLowerCase()) hits.push({ getRow: () => r + i }); }
            return hits;
          } };
          return tf;
        },
      };
      return rng;
    },
  };
  return sh;
}
function norm(v) { if (typeof v === 'string' && v.startsWith("'")) return v.slice(1); return v; }

function install(g) {
  const sheets = {};
  const ss = {
    getId: () => 'SS1', getUrl: () => 'https://docs.google.com/ss1',
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = makeSheet(n)),
    getSheets: () => Object.values(sheets),
    deleteSheet: s => { delete sheets[s.name]; },
  };
  const props = {};
  const cache = {};
  g.__sheets = sheets;
  g.__cache = cache;
  g.SpreadsheetApp = { create: () => ss, openById: () => ss, getActiveSpreadsheet: () => ss, flush() {} };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({
    get: k => (cache[k] && cache[k].exp > Date.now() ? cache[k].v : null),
    put: (k, v, s) => { cache[k] = { v: String(v), exp: Date.now() + (s || 600) * 1000 }; },
    remove: k => { delete cache[k]; },
  }) };
  g.LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) };
  g.Utilities = {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
    base64Encode: b => Buffer.from(typeof b === 'string' ? b : b.map(x => x & 255)).toString('base64'),
    base64EncodeWebSafe: b => Buffer.from(typeof b === 'string' ? b : b.map(x => x & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: s => Array.from(Buffer.from(s, 'base64')),
    newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
    getUuid: () => crypto.randomUUID(),
    computeRsaSha256Signature: () => [1, 2, 3],
    formatDate(d, tz, fmt) {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
      const wd = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday];
      const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p.month - 1];
      return fmt.replace('yyyy', p.year).replace('MMM', mon).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace(/\bu\b/, wd);
    },
  };
  const files = [];
  g.__files = files;
  g.DriveApp = {
    Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 },
    createFolder: () => ({ getId: () => 'F1', getUrl: () => 'u' }),
    getFolderById: () => ({ createFile: b => { const f = { getId: () => 'FILE' + files.length, setSharing() {} }; files.push(b); return f; } }),
  };
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => t }) };
  const triggers = [];
  g.ScriptApp = { getProjectTriggers: () => triggers, newTrigger: h => { const b = { timeBased: () => b, everyMinutes: () => b, onMonthDay: () => b, atHour: () => b, create: () => triggers.push({ getHandlerFunction: () => h }) }; return b; } };
  g.__fetches = [];
  g.__payloads = [];
  g.UrlFetchApp = { fetch: (u, o) => { g.__fetches.push(u); return { getContentText: () => (/oauth2/.test(u) ? '{"access_token":"AT"}' : '{}'), getResponseCode: () => 200 }; }, fetchAll: rs => rs.map(r => { g.__fetches.push(r.url); g.__payloads.push(JSON.parse(r.payload)); return { getResponseCode: () => 200, getContentText: () => '{}' }; }) };
  g.Logger = { log: () => {} };
  g.Session = { getScriptTimeZone: () => 'Asia/Makassar' };
  return { props, sheets };
}
module.exports = { install };

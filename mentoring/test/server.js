// Server uji lokal: menyajikan folder mentor/ dan meneruskan POST /api ke backend Apps Script (simulasi).
// Jalankan: node test/server.js  → buka http://localhost:8787/mentor/
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { install } = require('./gas-mock');

const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Error, isNaN, Buffer };
vm.createContext(ctx);
const env = install(ctx);
const dir = path.join(__dirname, '..', 'backend');
for (const f of ['Code.gs', 'Domain.gs', 'Finance.gs', 'Push.gs', 'Setup.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
env.props.ADMIN_EMAIL = 'admin@primajana.com';
env.props.ADMIN_PASSWORD = 'admin12345';
ctx.setup();
ctx.seedDemo();
ctx._resetMemo_();
// data contoh tambahan
const call = (action, data, token) => ctx.handle_({ action, data, token });
const c = call('register', { name: 'Ayu Lestari', email: 'ayu@contoh.com', password: 'klien1234', phone: '081234567890' }).data;
ctx._resetMemo_(); ctx.addCredit_(c.user.id, 'chat', 2, 'PURCHASE', 'P-DEMO', ''); ctx.addCredit_(c.user.id, 'video', 1, 'PURCHASE', 'P-DEMO', '');
call('submitPayment', { type: 'video', qty: 2, mayarRef: 'MYR-INV-88231', payerEmail: 'ayu@contoh.com' }, c.token);
const r1 = call('login', { email: 'rina.demo@primajana.com', password: 'demo12345' }).data;
call('setOnline', { online: true }, r1.token);
ctx._resetMemo_();
const mr = ctx.T_('Mentors').get(r1.user.id); ctx.T_('Mentors').update(mr, { ratingAvg: 4.9, ratingCount: 37, sessionsDone: 112, offered: 120, accepted: 114, totalResponseMs: 114 * 9000,
  education: 'S2 University of Melbourne — Master of Public Policy (LPDP 2019)\nS1 Universitas Udayana — Ilmu Ekonomi', experience: 'Konsultan kebijakan publik (2019–sekarang)\nMentor beasiswa sejak 2018, 300+ peserta lolos',
  achievements: 'Awardee LPDP 2019\nTop 10 Young Leaders Bali 2021', skills: 'Esai beasiswa, Wawancara, Study plan', bio: 'Saya membantu calon awardee menyusun esai yang jujur dan kuat, serta melatih wawancara dengan simulasi realistis.' });
module.exports = { ctx, call };

const port = Number(process.env.PORT || 8787);
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      let out;
      try { out = ctx.handle_(JSON.parse(body)); } catch (e) { out = { ok: false, error: String(e) }; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(out));
    });
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end('404'); return; }
  let data = fs.readFileSync(file);
  if (p.endsWith('/js/config.js')) data = Buffer.from(String(data).replace(/API_URL: '[^']*'/, "API_URL: '/api'"));
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(data);
}).listen(port, () => console.log('Server uji: http://localhost:' + port + '/mentor/'));

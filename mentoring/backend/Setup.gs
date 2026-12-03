/**
 * File: Setup.gs — jalankan setup() SEKALI dari editor Apps Script.
 * Aman dijalankan ulang: hanya menambah yang belum ada.
 *
 * Sebelum menjalankan, isi Script Properties (Project Settings → Script properties):
 *   ADMIN_EMAIL     = email admin pertama
 *   ADMIN_PASSWORD  = kata sandi admin pertama (min 8 karakter; boleh dihapus setelah setup)
 *   APP_URL         = alamat aplikasi, mis. https://primajana.com/mentor
 */

const DEFAULT_CATEGORIES = [
  ['lomba', 'Lomba dan kompetisi', 'trophy', 'Persiapan lomba karya tulis, debat, bisnis, dan kompetisi lainnya'],
  ['beasiswa', 'Beasiswa', 'graduation', 'Strategi beasiswa dalam dan luar negeri, esai, wawancara'],
  ['pendanaan', 'Pendanaan dan hibah', 'coins', 'Proposal hibah, pendanaan riset, dan program pemerintah'],
  ['karier', 'Karier', 'briefcase', 'CV, LinkedIn, wawancara kerja, dan pengembangan karier'],
  ['studi-lanjut', 'Studi lanjut', 'book', 'Pemilihan kampus, LoA, dan persiapan S2/S3'],
  ['bisnis', 'Bisnis dan startup', 'bulb', 'Model bisnis, pitching, dan pengembangan usaha'],
];

function setup() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SPREADSHEET_ID');
  let ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('Primajana Mentor — Database');
    props.setProperty('SPREADSHEET_ID', ss.getId());
    Logger.log('Spreadsheet database dibuat: ' + ss.getUrl());
  }
  _ss = ss;

  Object.keys(SCHEMA).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const cols = SCHEMA[name];
    const head = sh.getRange(1, 1, 1, cols.length);
    head.setValues([cols]).setFontWeight('bold').setBackground('#001a66').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  _resetMemo_();

  // Pengaturan bawaan
  const st = T_('Settings');
  Object.keys(DEFAULT_SETTINGS).forEach(k => {
    if (!st.find(r => r.key === k)) st.insert({ key: k, value: DEFAULT_SETTINGS[k][0], note: DEFAULT_SETTINGS[k][1] });
  });
  CacheService.getScriptCache().remove('settings');

  // Bidang mentoring bawaan
  const cat = T_('Categories');
  if (!cat.rows().length) DEFAULT_CATEGORIES.forEach((c, i) => cat.insert({ id: c[0], name: c[1], icon: c[2], description: c[3], active: true, sort: i + 1 }));

  // Folder unggahan di Google Drive
  if (!props.getProperty('UPLOAD_FOLDER_ID')) {
    const f = DriveApp.createFolder('Primajana Mentor — Unggahan');
    props.setProperty('UPLOAD_FOLDER_ID', f.getId());
    Logger.log('Folder unggahan dibuat: ' + f.getUrl());
  }

  // Admin pertama
  const adminEmail = (props.getProperty('ADMIN_EMAIL') || '').toLowerCase();
  const adminPass = props.getProperty('ADMIN_PASSWORD') || '';
  if (!T_('Users').find(u => u.role === 'admin')) {
    if (!adminEmail || adminPass.length < 8) {
      Logger.log('PERHATIAN: ADMIN_EMAIL / ADMIN_PASSWORD belum diisi di Script Properties. Isi lalu jalankan setup() lagi.');
    } else {
      createUser_({ name: 'Admin Primajana', email: adminEmail, password: adminPass }, 'admin', 'active');
      Logger.log('Akun admin dibuat: ' + adminEmail);
    }
  }

  // Trigger tiap menit untuk batas waktu 30 detik, pengingat, dan penutupan sesi
  const has = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'cron');
  if (!has) ScriptApp.newTrigger('cron').timeBased().everyMinutes(1).create();

  // Arsip bulanan chat lama
  const hasArc = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'monthlyArchive');
  if (!hasArc) ScriptApp.newTrigger('monthlyArchive').timeBased().onMonthDay(1).atHour(2).create();

  SpreadsheetApp.flush();
  Logger.log('Setup selesai. Database: ' + ss.getUrl());
  Logger.log('Langkah berikut: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).');
}

function monthlyArchive() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) return;
  try { _resetMemo_(); Logger.log(JSON.stringify(archiveOld_(90))); } finally { lock.releaseLock(); }
}

/** Opsional: isi data contoh (3 mentor demo) untuk uji coba. Hapus barisnya di Sheets setelah selesai. */
function seedDemo() {
  _resetMemo_();
  const demo = [
    ['Dr. Rina Astuti', 'rina.demo@primajana.com', 'Mentor beasiswa LPDP & Chevening', 'beasiswa,studi-lanjut', 8],
    ['Bagus Pratama', 'bagus.demo@primajana.com', 'Juara nasional lomba bisnis, coach pitching', 'lomba,bisnis', 5],
    ['Sari Dewi', 'sari.demo@primajana.com', 'HR Manager, spesialis CV & interview', 'karier', 10],
  ];
  demo.forEach(d => {
    if (T_('Users').findBy('email', d[1]).length) return;
    const u = createUser_({ name: d[0], email: d[1], password: 'demo12345' }, 'mentor', 'active');
    T_('Mentors').insert({ userId: u.id, headline: d[2], bio: 'Mentor demo untuk uji coba aplikasi.', categories: d[3], services: 'chat,video',
      yearsExp: d[4], languages: 'Indonesia, Inggris', city: 'Denpasar', isOnline: false, availability: defaultAvailability_(), verified: true,
      ratingAvg: 0, ratingCount: 0, sessionsDone: 0, offered: 0, accepted: 0, rejected: 0, missed: 0, consecutiveMissed: 0, totalResponseMs: 0,
      approvedAt: nowIso_(), updatedAt: nowIso_() });
  });
  Logger.log('Mentor demo dibuat. Kata sandi semua: demo12345');
}

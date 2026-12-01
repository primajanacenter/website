// Tests: translations complete, CSV import, and every analysis runs on the sample dataset (ID & EN).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadHtmlScripts } = require('./load');

const ctx = loadHtmlScripts(['StatsCore.html', 'Analyses.html', 'I18n.html', 'Charts.html', 'Import.html']);
const P = ctx.PJS;
const plain = x => JSON.parse(JSON.stringify(x)); // objects from the vm context have a different prototype
const SRC = path.join(__dirname, '..', 'src');

function usedKeys() {
  const keys = new Set();
  const src = ['App.html', 'Analyses.html', 'Charts.html', 'Index.html', 'Import.html'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) keys.add(m[1]);
  for (const m of src.matchAll(/data-i18n(?:-title)?="([^"]+)"/g)) keys.add(m[1]);
  for (const m of src.matchAll(/'((?:lbl|err|note|warn|opt|col|tbl|chart|cat|an|welcome|msg|btn|set|imp|var|rb|empty|about|help|type|filter|acct|ip|w|mag|str|auc|dir|lr|q|ed|tour|out)\.[a-zA-Z0-9_.]*[a-zA-Z0-9])'/g)) keys.add(m[1]);
  P.analyses.forEach(a => {
    keys.add(a.title); keys.add('help.' + a.id);
    a.fields.forEach(f => { keys.add(f.label); (f.options || []).forEach(o => { if (/^lbl\./.test(o[1])) keys.add(o[1]); }); });
  });
  P.categories.forEach(c => keys.add(c.label));
  ['continuous', 'factor', 'any'].forEach(f => keys.add('filter.' + f));
  ['continuous', 'nominal', 'ordinal'].forEach(f => keys.add('type.' + f));
  ['cohort', 'casecontrol', 'cross'].forEach(d => keys.add('note.design.' + d));
  // tour steps reference a base key; the texts live in <key>.t and <key>.d
  [...keys].filter(k => /^tour\.[mr]\.[a-zA-Z]+$/.test(k)).forEach(k => { keys.delete(k); keys.add(k + '.t'); keys.add(k + '.d'); });
  return [...keys].filter(k => !k.endsWith('.'));
}

test('every translation key exists in Indonesian and English', () => {
  const { id, en } = P.i18n.dict;
  const missing = usedKeys().filter(k => !(k in id) || !(k in en));
  assert.deepStrictEqual(missing, [], 'missing keys: ' + missing.join(', '));
  const onlyId = Object.keys(id).filter(k => !(k in en)), onlyEn = Object.keys(en).filter(k => !(k in id));
  assert.deepStrictEqual(onlyId.concat(onlyEn), [], 'keys not in both languages');
});

test('CSV parser: quotes, semicolons, decimal commas, BOM', () => {
  const text = '﻿nama;umur;berat\n"Siti; A";34;55,5\nBudi;41;"70,25"\n';
  const p = P.importer.parseCSV(text);
  assert.strictEqual(p.delimiter, ';');
  assert.deepStrictEqual(plain(p.rows[1]), ['Siti; A', '34', '55,5']);
  const ds = P.importer.fromMatrix(p.rows, true);
  assert.deepStrictEqual(plain(ds.vars.map(v => v.name)), ['nama', 'umur', 'berat']);
  assert.strictEqual(ds.vars[2].type, 'continuous');
  assert.strictEqual(ds.rows[0][2], '55.5');
  assert.strictEqual(ds.rows[1][2], '70.25');
  const q = P.importer.parseCSV('a,b\n"x ""quoted""",2\r\n"multi\nline",3');
  assert.deepStrictEqual(plain(q.rows[1]), ['x "quoted"', '2']);
  assert.deepStrictEqual(plain(q.rows[2]), ['multi\nline', '3']);
});

function sampleDataset() {
  const text = fs.readFileSync(path.join(__dirname, '..', 'contoh-data', 'contoh_hipertensi_dm.csv'), 'utf8');
  const ds = P.importer.fromMatrix(P.importer.parseCSV(text).rows, true);
  ds.vars.forEach(v => { if (v.name === 'id') v.type = 'nominal'; });
  return ds;
}

const SCENARIOS = {
  descriptives: { vars: ['usia', 'imt', 'gula_darah'], group: 'kelompok', quartiles: true, shape: true, normality: true, hist: true, box: true },
  frequencies: { vars: ['pendidikan', 'diabetes'], bar: true },
  ttestInd: { vars: ['sistolik_akhir', 'usia'], group: 'kelompok', student: true, welch: true, mannWhitney: true, effectSize: true, desc: true, assumptions: true, box: true },
  ttestPaired: { var1: 'sistolik_awal', var2: 'sistolik_akhir', student: true, wilcoxon: true, effectSize: true, desc: true, normality: true },
  ttestOne: { vars: ['imt'], mu: '25', wilcoxon: true, effectSize: true },
  anova: { dep: 'gula_darah', group: 'pendidikan', fisher: true, welch: true, kruskal: true, posthoc: 'holm', desc: true, assumptions: true, box: true },
  chisq: { rows: 'merokok', cols: 'diabetes', yates: true, fisher: true, expected: true, rowPct: true, colPct: true, bar: true },
  epi2x2: { mode: 'vars', exposure: 'merokok', exposureLevel: 'Ya', outcome: 'diabetes', outcomeLevel: 'Ya', design: 'cohort', conf: '95' },
  epi2x2_counts: { _type: 'epi2x2', mode: 'counts', a: '0', b: '30', c: '12', d: '40', design: 'casecontrol', conf: '95' },
  diagnostic: { mode: 'vars', test: 'hasil_tes_cepat', testPos: 'Positif', ref: 'diabetes', refPos: 'Ya', prev: '10', conf: '95' },
  diagnostic_counts: { _type: 'diagnostic', mode: 'counts', tp: '90', fp: '15', fn: '10', tn: '185', prev: '', conf: '95' },
  roc: { vars: ['gula_darah', 'imt'], outcome: 'diabetes', outcomeLevel: 'Ya', direction: 'higher', coords: true, plot: true },
  correlation: { vars: ['usia', 'imt', 'gula_darah'], pearson: true, spearman: true, ci: true, scatter: true },
  linreg: { dep: 'sistolik_awal', covs: ['usia', 'imt'], facs: ['merokok', 'pendidikan'], stdBeta: true, vif: true, residPlot: true },
  logreg: { dep: 'diabetes', event: 'Ya', covs: ['usia', 'imt'], facs: ['jenis_kelamin'], hl: true, classTable: true },
  km: { time: 'waktu_bulan', event: 'meninggal', eventLevel: '1', group: 'diabetes', table: true, logrank: true, plot: true, ciPlot: true }
};

for (const lang of ['id', 'en']) {
  test('all analyses run on the sample dataset (' + lang + ')', () => {
    P.i18n.setLang(lang);
    P.fmt.dec = lang === 'id' ? ',' : '.';
    const ds = sampleDataset(), t = P.i18n.t;
    const covered = new Set();
    for (const [name, opts] of Object.entries(SCENARIOS)) {
      const type = opts._type || name, def = P.analysisById(type);
      assert.ok(def, 'unknown analysis ' + type);
      covered.add(type);
      const res = def.run(ds, Object.assign({}, opts), t);
      assert.ok(res.tables.length > 0, name + ': no tables');
      res.tables.forEach(tb => tb.rows.forEach(r => tb.cols.forEach(c => {
        const v = r[c.key];
        if (v !== undefined && v !== null) {
          const s = P.fmt.cell(v, r['_fmt_' + c.key] || c.fmt);
          assert.ok(!/undefined|NaN/.test(s), `${name}: bad cell ${c.key}=${s}`);
        }
      })));
      res.charts.forEach(ch => { const svg = P.charts.render(ch); assert.ok(svg.startsWith('<svg'), name + ': chart ' + ch.type); assert.ok(!/NaN/.test(svg), name + ': NaN in chart ' + ch.type); });
      assert.ok(Array.isArray(res.interp) && res.interp.length > 0, name + ': no interpretation');
      res.interp.forEach(it => {
        assert.ok(['text', 'apa', 'note', 'conclusion'].includes(it.kind), name + ': bad kind ' + it.kind);
        assert.ok(!/\{[a-zA-Z0-9]+\}/.test(it.text), name + ': unfilled placeholder: ' + it.text);
        assert.ok(!/\b(ip|w|mag|str|auc|dir|lr|q)\.[a-zA-Z]/.test(it.text), name + ': raw key: ' + it.text);
        assert.ok(!/undefined|NaN/.test(it.text), name + ': bad value: ' + it.text);
      });
      JSON.stringify(res);
      assert.ok(!/^(an|tbl|col|lbl|note)\./.test(res.title));
    }
    P.analyses.forEach(a => assert.ok(covered.has(a.id), 'no scenario for ' + a.id));
  });
}

test('analyses report friendly errors', () => {
  P.i18n.setLang('id');
  const ds = sampleDataset();
  assert.throws(() => P.analysisById('ttestInd').run(ds, { vars: ['usia'], group: 'pendidikan', student: true }, P.i18n.t), e => e instanceof P.UserError && e.key === 'err.need2groups');
  assert.throws(() => P.analysisById('epi2x2').run(ds, { mode: 'counts', a: '-1', b: '1', c: '1', d: '1', conf: '95' }, P.i18n.t), e => e.key === 'err.badCounts');
});

test('formatting follows decimal separator', () => {
  P.fmt.dec = ','; assert.strictEqual(P.fmt.num(0.0456), '0,046'); assert.strictEqual(P.fmt.p(0.0002), '< 0,001');
  P.fmt.dec = '.'; assert.strictEqual(P.fmt.num(-1.5, 2), '−1.50'); assert.strictEqual(P.fmt.pct(0.256), '25.6%');
});

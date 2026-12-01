import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, openSync, closeSync, readSync, readFileSync,
  realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, parse } from 'node:path';
import test from 'node:test';
import { modelReview } from '../../skills/research-statistical-tables/scripts/check-baseline-denominators-and-linked-model-tables.mjs';

// Reuse the fictional cohort and supplied notebook-result records from
// test/research-statistical-tables/baseline-denominators-and-linked-model-tables.test.mjs without importing its tests.
const cohort = {
  schemaVersion: 1, kind: 'fictional-cohort', levels: ['round', 'square', 'oval'],
  rows: [
    { id: 'A1', arm: 'A', minutes: 1, points: 2, tray: 'round' },
    { id: 'A2', arm: 'A', minutes: 2, points: 4, tray: 'round' },
    { id: 'A3', arm: 'A', minutes: null, points: 6, tray: 'square' },
    { id: 'A4', arm: 'A', minutes: 4, points: null, tray: null },
    { id: 'B1', arm: 'B', minutes: 3, points: 6, tray: 'round' },
    { id: 'B2', arm: 'B', minutes: null, points: null, tray: null },
    { id: 'B3', arm: 'B', minutes: 5, points: 10, tray: null },
  ],
};
const cohortPin = '96e86eada1681d2338e4d3dbbd16c442cefe3c5150e6d81a324fd26063132646';
const ledger = {
  schemaVersion: 1, kind: 'fictional-model-review', cohortSha256: cohortPin,
  terms: ['marker', 'offset'], comparisonGroup: 'plain-trays',
  models: [
    { id: 'main', sampleIds: ['A1', 'A2', 'A3', 'B1', 'B3'], n: 5, estimator: 'OLS',
      fixedEffects: 'none', fitR2: 0.55, uncertainty: { basis: 'robust' },
      results: [{ term: 'marker', estimate: 0.8, se: 0.2, p: 0.02 }, { term: 'offset', estimate: 0.4, se: 0.3, p: 0.24 }] },
    { id: 'sensitivity', sampleIds: ['A1', 'A3', 'B2', 'B3'], n: 4, estimator: 'IV',
      fixedEffects: 'shelf', fitR2: 0.42, uncertainty: { basis: 'clustered', clusterBy: 'rack', clusterCount: 2 },
      results: [{ term: 'marker', estimate: 0.5, se: 0.35, p: 0.31 }, { term: 'offset', estimate: -0.3, se: 0.25, p: 0.27 }] },
  ],
};
const ledgerPin = '6a4fa0a30f6e141603a33fdd295c5677c4d020e005af530da318e06f784cbbd1';

const manuscript = String.raw`\documentclass{article}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\begin{document}
\raggedright\ttfamily
Synthetic notebook review\par\medskip
\input{tables.tex}
\clearpage
\input{figure.tex}
\end{document}
`;
const fmt = x => x.toFixed(2);
const line = text => `${text}\\par\n`;
const tabular = (spec, rows) => [`\\begin{tabular}{${spec}}`,
  ...rows.map(cells => `${cells.join(' & ')} \\\\`), '\\end{tabular}\\par\\medskip', ''].join('\n');

function render(variant) {
  const { table, panels } = modelReview(ledger, ledgerPin, cohort, cohortPin);
  const [main, sensitivity] = table.columns;
  const pair = c => variant === 'wrong-pair' && c === sensitivity ? main.coefficients[0] : c.coefficients[0];
  const reportedN = c => variant === 'silent-sample' && c === sensitivity ? main.n : c.n;
  const comparison = line('Model comparison') + tabular('lrr', [
    ['Model', ...table.columns.map(c => c.id)],
    ['Marker', ...table.columns.map(c => fmt(pair(c).estimate))],
    ['Marker SE', ...table.columns.map(c => fmt(pair(c).se))],
    ['Offset', ...table.columns.map(c => fmt(c.coefficients[1].estimate))],
    ['Offset SE', ...table.columns.map(c => fmt(c.coefficients[1].se))],
    ['N', ...table.columns.map(reportedN)],
    ['Fixed effects', ...table.columns.map(c => c.fixedEffects)],
  ]) + (variant === 'silent-sample' ? '' : line(table.notes[1]));

  const tables = comparison + table.columns.map(c => '\\medskip\n' + line(`Panel ${c.panel}: ${c.id}`) + tabular('lr', [
    ['Model N', reportedN(c)],
    ['Marker', fmt(pair(c).estimate)], ['Marker SE', fmt(pair(c).se)],
    ['Offset', fmt(c.coefficients[1].estimate)], ['Offset SE', fmt(c.coefficients[1].se)],
    ['Fit R-squared', fmt(c.fitR2)],
    ['Arm A total', c.balance.A.total], ['Arm A usable minutes', c.balance.A.usableMinutes],
    ['Arm A mean minutes', fmt(c.balance.A.meanMinutes)],
    ['Arm B total', c.balance.B.total], ['Arm B usable minutes', c.balance.B.usableMinutes],
    ['Arm B mean minutes', fmt(c.balance.B.meanMinutes)],
  ]) + (c === sensitivity && variant === 'missing-estimator' ? '' : line(`Estimator: ${c.estimator}`))
    + (c === sensitivity && variant === 'missing-uncertainty' ? '' : line(`Uncertainty: ${c.basis}`))).join('');

  // A fixed-scale monochrome figure: each panel's two bars use estimate +/- one SE,
  // not confidence intervals. Text labels are emitted from the same points as marks.
  const scale = x => Math.round((x + 0.6) * 90);
  const picture = points => [String.raw`\setlength{\unitlength}{1pt}\begin{picture}(153,24)`,
    String.raw`\put(0,1){\rule{153pt}{0.3pt}}\put(54,1){\rule{0.3pt}{21pt}}`,
    ...points.map(({ estimate, se }, i) => {
      const x = scale(estimate), lo = scale(estimate - se), hi = scale(estimate + se), y = 17 - i * 9;
      return `\\put(${lo},${y}){\\rule{${hi - lo}pt}{0.6pt}}` +
        `\\put(${x - 2},${y - 1}){\\rule{4pt}{3pt}}`;
    }), String.raw`\end{picture}\par`, ''].join('\n');
  const figure = line('Figure 1: model estimates') + line('Scale: -0.60 to 1.10; bars show one SE on either side.') + panels.map(panel => {
    const mismatch = panel.id === 'sensitivity' && variant === 'figure-drift';
    const points = panel.points.map((point, i) => mismatch && i === 0 ? { ...point, estimate: 0.65, se: 0.25 } : point);
    return '\\medskip\n' + line(`Figure panel ${panel.panel}: ${panel.id}`) + line(`Figure N: ${mismatch ? 5 : panel.n}`)
      + line(`Figure uncertainty: ${mismatch ? 'robust SE' : panel.basis}`)
      + points.map(p => line(`${p.term}: ${fmt(p.estimate)}; SE ${fmt(p.se)}`)).join('') + picture(points);
  }).join('');
  return { 'review.tex': manuscript, 'tables.tex': tables, 'figure.tex': figure };
}

// Independent, ordered display expectations. These are not generated by the renderer
// or accepted in lieu of the two native tools' output.
const expected = [
  ['Synthetic notebook review', 'Model comparison', 'Model main sensitivity', 'Marker 0.80 0.50',
    'Marker SE 0.20 0.35', 'Offset 0.40 -0.30', 'Offset SE 0.30 0.25', 'N 5 4', 'Fixed effects none shelf',
    'Different samples (A N=5, B N=4; overlap N=3).',
    'Panel A: main', 'Model N 5', 'Marker 0.80', 'Marker SE 0.20', 'Offset 0.40', 'Offset SE 0.30',
    'Fit R-squared 0.55', 'Arm A total 3', 'Arm A usable minutes 2', 'Arm A mean minutes 1.50',
    'Arm B total 2', 'Arm B usable minutes 2', 'Arm B mean minutes 4.00',
    'Estimator: OLS', 'Uncertainty: robust SE',
    'Panel B: sensitivity', 'Model N 4', 'Marker 0.50', 'Marker SE 0.35', 'Offset -0.30', 'Offset SE 0.25',
    'Fit R-squared 0.42', 'Arm A total 2', 'Arm A usable minutes 1', 'Arm A mean minutes 1.00',
    'Arm B total 2', 'Arm B usable minutes 1', 'Arm B mean minutes 5.00',
    'Estimator: IV', 'Uncertainty: clustered SE by rack (2 clusters)'],
  ['Figure 1: model estimates', 'Scale: -0.60 to 1.10; bars show one SE on either side.',
    'Figure panel A: main', 'Figure N: 5', 'Figure uncertainty: robust SE', 'marker: 0.80; SE 0.20', 'offset: 0.40; SE 0.30',
    'Figure panel B: sensitivity', 'Figure N: 4', 'Figure uncertainty: clustered SE by rack (2 clusters)',
    'marker: 0.50; SE 0.35', 'offset: -0.30; SE 0.25'],
];

function reviewDisplay(pages) {
  // A multiset difference preserves duplicate rows (e.g., Model N 5 in a bad build).
  function extra(left, right) {
    const remain = [...right];
    return left.filter(row => {
      const i = remain.indexOf(row);
      if (i < 0) return true;
      remain.splice(i, 1);
      return false;
    });
  }
  return pages.flatMap((page, i) => {
    const missing = extra(expected[i], page), unexpected = extra(page, expected[i]);
    if (missing.length || unexpected.length) return [{ page: i + 1, missing, unexpected }];
    return expected[i].some((row, j) => row !== page[j]) ? [{ page: i + 1, order: 'changed' }] : [];
  });
}

function checkAlignment(bbox) {
  const firstPage = bbox.match(/<page\b[^>]*>([\s\S]*?)<\/page>/)?.[1];
  assert.ok(firstPage, 'Missing first page in native word geometry');
  const words = [...firstPage.matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">([^<]+)<\/word>/g)]
    .map(([, left, top, right, bottom, text]) => ({ left: Number(left), top: Number(top), right: Number(right), bottom: Number(bottom), text }));
  const modelHead = words.find(w => w.text === 'main');
  const panelHead = words.find(w => w.text === 'Panel');
  assert.ok(modelHead && panelHead && modelHead.top < panelHead.top);
  const colRows = [[], []];
  for (const [idx, texts] of [['0.80', '0.50'], ['0.20', '0.35'], ['0.40', '-0.30'], ['0.30', '0.25']].entries()) {
    const pair = texts.map(text => words.filter(w => w.text === text && w.top > modelHead.bottom && w.bottom < panelHead.top));
    const matched = pair[0].flatMap(a => pair[1].filter(b => Math.abs(a.top - b.top) < 0.15 && a.right < b.left).map(b => [a, b]));
    assert.equal(matched.length, 1, `Comparison row ${idx + 1} is not aligned across model columns`);
    for (let c = 0; c < 2; c++) colRows[c].push(matched[0][c]);
  }
  for (const rows of colRows) {
    const anchor = rows[0].right;
    assert.ok(rows.every((w, i) => Math.abs(w.right - anchor) < 0.15 && (!i || w.top > rows[i - 1].bottom)),
      'Estimates and SEs do not share a right edge in row order');
  }
}

const names = ['AIO_TEST_PDFLATEX', 'AIO_TEST_PDFTOTEXT', 'AIO_TEST_PDF_SCRATCH'];
const missing = names.filter(name => !process.env[name]);
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
function trustedLocal(value) {
  assert.ok(local(value), 'Select an absolute local path');
  const path = realpathSync(value);
  assert.ok(local(path), 'Selected path resolves outside local filesystem');
  return path;
}
function run(exe, argv, cwd) {
  const env = { LANG: 'C', LC_ALL: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd };
  for (const key of ['SystemRoot', 'WINDIR', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const result = spawnSync(exe, argv, { cwd, env, shell: false, windowsHide: true,
    timeout: 15_000, maxBuffer: 512 * 1024, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, `${basename(exe)}: ${result.stderr.slice(-2000)}\n${result.stdout.slice(-2000)}`);
  return result.stdout;
}
const texFlags = ['--disable-installer', '--disable-write18', '--dont-parse-first-line',
  '--interaction=nonstopmode', '--halt-on-error', '--file-line-error'];

const changes = {
  'wrong-pair': [{ page: 1, missing: ['Marker 0.80 0.50', 'Marker SE 0.20 0.35', 'Marker 0.50', 'Marker SE 0.35'],
    unexpected: ['Marker 0.80 0.80', 'Marker SE 0.20 0.20', 'Marker 0.80', 'Marker SE 0.20'] }],
  'silent-sample': [{ page: 1, missing: ['N 5 4', 'Different samples (A N=5, B N=4; overlap N=3).', 'Model N 4'],
    unexpected: ['N 5 5', 'Model N 5'] }],
  'missing-estimator': [{ page: 1, missing: ['Estimator: IV'], unexpected: [] }],
  'missing-uncertainty': [{ page: 1, missing: ['Uncertainty: clustered SE by rack (2 clusters)'], unexpected: [] }],
  'figure-drift': [{ page: 2, missing: ['Figure N: 4', 'Figure uncertainty: clustered SE by rack (2 clusters)', 'marker: 0.50; SE 0.35'],
    unexpected: ['Figure N: 5', 'Figure uncertainty: robust SE', 'marker: 0.65; SE 0.25'] }],
};

test('opt-in native PDF table and figure checks against frozen supplied results', {
  skip: missing.length ? `open: select trusted local ${missing.join(', ')}` : false,
}, t => {
  const [latex, text, scratch] = names.map(name => trustedLocal(process.env[name]));
  assert.match(basename(latex), /^pdflatex(?:\.exe)?$/i);
  assert.match(basename(text), /^pdftotext(?:\.exe)?$/i);
  assert.ok(lstatSync(latex).isFile() && lstatSync(text).isFile());
  assert.ok(scratch !== parse(scratch).root && lstatSync(scratch).isDirectory());
  const dir = mkdtempSync(join(scratch, 'native-table-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));

  const version = run(latex, [...texFlags, '--version'], dir).split(/\r?\n/)[0];
  assert.match(version, /MiKTeX.*pdfTeX/i, 'This fixture selects MiKTeX, with installer and shell escape disabled from first invocation');
  for (const variant of ['control', ...Object.keys(changes)]) {
    const cwd = join(dir, variant);
    mkdirSync(cwd);
    const inputs = render(variant);
    for (const [name, data] of Object.entries(inputs)) writeFileSync(join(cwd, name), data, { flag: 'wx' });
    const build = run(latex, [...texFlags, 'review.tex'], cwd);
    assert.match(build, /Output written on review\.pdf \(2 pages/);
    assert.doesNotMatch(build, /Overfull \\[hv]box|Missing character:/);
    for (const [name, data] of Object.entries(inputs)) {
      const path = join(cwd, name);
      assert.equal(lstatSync(path).size, Buffer.byteLength(data));
      assert.equal(readFileSync(path, 'utf8'), data, `${name} changed during native build`);
    }
    const pdf = join(cwd, 'review.pdf');
    const stat = lstatSync(pdf);
    assert.ok(stat.isFile() && stat.size > 5 && stat.size <= 512 * 1024);
    const prefix = Buffer.alloc(5), fd = openSync(pdf, 'r');
    try { assert.equal(readSync(fd, prefix, 0, prefix.length, 0), prefix.length); } finally { closeSync(fd); }
    assert.equal(prefix.toString(), '%PDF-');
    const layout = run(text, ['-layout', '-enc', 'UTF-8', 'review.pdf', '-'], cwd);
    const pages = layout.split('\f').filter(page => page.trim()).map(page =>
      page.split(/\r?\n/).map(row => row.trim().replace(/\s+/g, ' ')).filter(Boolean));
    assert.equal(pages.length, 2);
    assert.deepEqual(reviewDisplay(pages), changes[variant] ?? [], variant);
    if (variant === 'control') checkAlignment(run(text, ['-bbox', '-enc', 'UTF-8', 'review.pdf', '-'], cwd));
  }
  t.diagnostic('Open: human sight/readability, assistive technology, and figure-mark visual review were not tested.');
});

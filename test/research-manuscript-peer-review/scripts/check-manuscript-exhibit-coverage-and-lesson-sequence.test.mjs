import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { auditLessons, auditManuscript, auditThesisPdf } from '../../../skills/research-manuscript-peer-review/scripts/check-manuscript-exhibit-coverage-and-lesson-sequence.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshot = data => {
  const bytes = JSON.stringify(data);
  return { bytes, revision: sha(bytes) };
};
const draft = snapshot({
  abstract: { locator: 'Abstract ¶1', value: 42, endpoint: 'passed initial inspection' },
  table: { locator: 'Table 2, Batch row', value: 42, endpoint: 'passed final inspection', cohort: 60, cohortRevision: 2 },
  supplement: { locator: 'Supplement S1, cohort row', cohort: 58, cohortRevision: 1 },
  results: [
    { locator: 'Results ¶1 s1', figure: '1', panel: 'B', observation: 'rough finish' },
    { locator: 'Results ¶1 s2', figure: '1', panel: 'C', observation: 'striped finish' },
    { locator: 'Results ¶2 s1', figure: '2', panel: 'A', observation: 'square edge' },
  ],
  figures: [
    { id: '1', locator: 'Figure 1 legend', panels: [
      { id: 'A', locator: 'Figure 1 legend, A', observation: 'rough finish' },
      { id: 'B', locator: 'Figure 1 legend, B', observation: 'smooth finish' },
    ] },
    { id: '2', locator: 'Figure 2 legend', panels: [{ id: 'A', locator: 'Figure 2 legend, A', observation: 'square edge' }] },
    { id: 'S2', locator: 'Supplement inventory, Figure S2', supplement: true, panels: [] },
    { id: 'S3', locator: 'Supplement inventory, Figure S3', supplement: true, panels: [] },
  ],
  supplementLinks: [{ locator: 'Results ¶3 s1', target: 'S4' }, { locator: 'Results ¶3 s2', target: 'S2' }],
  mechanics: {
    abbreviation: 'FIC', expansion: 'final inspection count', requiredHeading: 'Results', lines: [
      { locator: 'Draft l. 3', text: 'We recorded FIC.' },
      { locator: 'Draft l. 7', role: 'results-heading', text: 'RESULTS' },
      { locator: 'Draft l. 8', text: 'The final inspection count (FIC) follows.' },
    ],
  },
  pages: [
    { locator: 'Draft p. 1', readable: true },
    { locator: 'Draft p. 2', readable: true },
    { locator: 'Draft p. 3', readable: false },
  ],
});
const locators = row => row.evidence.map(({ locator }) => locator);
const row = (report, id) => {
  const rows = report.filter(found => found.id === id);
  assert.equal(rows.length, 1, id);
  return rows[0];
};

function assertCountsAndEndpoints(report) {
  const sameValue = row(report.findings, 'equal-value-different-endpoint');
  const stale = row(report.findings, 'supplement-cohort-mismatch');
  assert.deepEqual(locators(sameValue), ['Abstract ¶1', 'Table 2, Batch row']);
  assert.deepEqual(locators(stale), ['Supplement S1, cohort row', 'Table 2, Batch row']);
  assert.deepEqual(sameValue.evidence.map(({ value, endpoint }) => [value, endpoint]), [
    [42, 'passed initial inspection'], [42, 'passed final inspection'],
  ]);
  assert.deepEqual(stale.evidence.map(({ cohort, cohortRevision }) => [cohort, cohortRevision]), [[58, 1], [60, 2]]);
  assert.equal(stale.disposition, 'author-refresh-stale-count');
  assert.ok([...sameValue.evidence, ...stale.evidence].every(evidence => evidence.revision === draft.revision));
}

test('equal 42s do not reconcile different endpoints; stale cohort and supplied unread page stay visible', () => {
  const report = auditManuscript(draft);
  assertCountsAndEndpoints(report);
  assert.deepEqual(report.coverage.filter(page => page.status === 'unchecked'), [
    { locator: 'Draft p. 3', revision: draft.revision, status: 'unchecked' },
  ]);
  assert.equal(report.coverageComplete, false);
  assert.equal(report.reviewComplete, false);
  const corrected = JSON.parse(draft.bytes);
  corrected.abstract.endpoint = corrected.table.endpoint;
  corrected.supplement.cohort = corrected.table.cohort;
  assert.ok(!auditManuscript(snapshot(corrected)).findings.some(({ id }) => id === 'equal-value-different-endpoint' || id === 'supplement-cohort-mismatch'));
  assert.throws(() => auditManuscript({ ...draft, bytes: `${draft.bytes}\n` }), /Snapshot revision mismatch/);
});

test('unchecked inventory alone blocks completion after all scoped findings are absent', () => {
  const corrected = JSON.parse(draft.bytes);
  corrected.abstract.endpoint = corrected.table.endpoint;
  corrected.supplement.cohort = corrected.table.cohort;
  corrected.table.denominatorNote = 'All inspected tiles (n=60).';
  corrected.results[0].panel = 'A';
  corrected.results.splice(1, 1);
  corrected.supplementLinks[0].target = 'S3';
  corrected.mechanics.lines[0].text = 'We recorded the final inspection count (FIC).';
  corrected.mechanics.lines[1].text = 'Results';
  const blocked = auditManuscript(snapshot(corrected));
  assert.deepEqual(blocked.findings, []);
  assert.deepEqual(blocked.mechanicsFindings, []);
  assert.equal(blocked.reviewComplete, false);
  corrected.pages[2].readable = true;
  assert.equal(auditManuscript(snapshot(corrected)).reviewComplete, true);
});

test('manuscript mechanics locate use, expansion and house-style heading; no similarity assessment', () => {
  const { mechanicsFindings, similarity } = auditManuscript(draft);
  const abbreviation = row(mechanicsFindings, 'abbreviation-before-expansion');
  const heading = row(mechanicsFindings, 'house-style-heading');
  assert.deepEqual(locators(abbreviation), ['Draft l. 3', 'Draft l. 8']);
  assert.deepEqual(locators(heading), ['Draft l. 7']);
  assert.ok([...abbreviation.evidence, ...heading.evidence].every(evidence => evidence.revision === draft.revision));
  assert.equal(similarity, 'not-assessed');
});

const lesson1 = snapshot({ slides: [
  { locator: 'Lesson 1 slide 1', title: 'Toy motion problems' },
  { locator: 'Lesson 1 slide 2', definitions: [{ concept: 'speed', symbol: 'v', value: 3 }] },
] });
const lesson2 = snapshot({ slides: [
  { locator: 'Lesson 2 slide 1', title: 'Methods: toy motion', definitions: [{ concept: 'speed', symbol: 's', value: 3 }], uses: [{ concept: 'speed', symbol: 's' }] },
  { locator: 'Lesson 2 slide 2', title: 'Multiply the result by z', uses: [{ concept: 'scale', symbol: 'z' }] },
  { locator: 'Lesson 2 slide 3', title: 'Compute s + Q', requires: [{ concept: 'offset key', symbol: 'Q' }] },
  { locator: 'Lesson 2 slide 4', definitions: [{ concept: 'offset key', symbol: 'Q', value: 5 }] },
  { locator: 'Lesson 2 slide 5', title: 'Recap' },
] });

test('adjacent pinned decks reveal a symbol change and an exercise without its required input', () => {
  const findings = auditLessons(lesson1, lesson2);
  const notation = row(findings, 'notation-changed');
  assert.deepEqual(notation.evidence, [
    { revision: lesson1.revision, locator: 'Lesson 1 slide 2' },
    { revision: lesson2.revision, locator: 'Lesson 2 slide 1' },
  ]);
  assert.deepEqual(locators(row(findings, 'late-exercise-prerequisite')), ['Lesson 2 slide 3', 'Lesson 2 slide 4']);
  const updated = JSON.parse(lesson2.bytes);
  updated.slides[1].definitions = updated.slides[3].definitions;
  delete updated.slides[3].definitions;
  assert.ok(!auditLessons(lesson1, snapshot(updated)).some(({ id }) => id === 'late-exercise-prerequisite'));
});

test('five-slide methods lesson locates and ranks a late prerequisite and an undefined symbol', () => {
  const findings = auditLessons(lesson1, lesson2);
  assert.deepEqual(findings.slice(0, 2).map(row => [row.rank, row.id, row.severity, locators(row)]), [
    [1, 'late-exercise-prerequisite', 'major', ['Lesson 2 slide 3', 'Lesson 2 slide 4']],
    [2, 'undefined-symbol', 'major', ['Lesson 2 slide 2']],
  ]);
  assert.ok(findings.slice(0, 2).every(row => row.evidence.every(loc => loc.revision === lesson2.revision)));
});

test('Results and exhibit inventory distinguish misdirected, missing, orphaned and unchecked', () => {
  const { findings, exhibits } = auditManuscript(draft);
  const misdirected = row(findings, 'observation-assigned-to-other-panel');
  const missing = row(findings, 'panel-not-in-legend');
  const orphan = row(findings, 'supplement-orphan');
  assert.deepEqual(locators(misdirected), ['Results ¶1 s1', 'Figure 1 legend, B', 'Figure 1 legend, A']);
  assert.deepEqual(locators(missing), ['Results ¶1 s2', 'Figure 1 legend']);
  assert.deepEqual(locators(orphan), ['Supplement inventory, Figure S3']);
  assert.equal(orphan.scope, 'provisional-unread-pages');
  assert.deepEqual([misdirected.disposition, missing.disposition, orphan.disposition], [
    'author-reconcile-callout-and-legend', 'author-correct-callout-or-legend', 'author-cite-or-remove-exhibit',
  ]);
  assert.ok([misdirected, missing, orphan].flatMap(row => row.evidence).every(loc => loc.revision === draft.revision));
  assert.ok(exhibits.every(row => row.rendering === 'unchecked'));
});

test('scoped exhibit findings carry severity and follow-up, including one verified text-only exhibit', () => {
  const { findings, exhibits } = auditManuscript(draft);
  const link = row(findings, 'supplement-link-unresolved');
  const note = row(findings, 'denominator-note-missing');
  assert.deepEqual([link.severity, link.disposition, ...locators(link)], ['major', 'author-correct-target-or-supply-exhibit', 'Results ¶3 s1']);
  assert.deepEqual([note.severity, note.disposition, ...locators(note)], ['major', 'author-state-denominator', 'Table 2, Batch row']);
  const verified = exhibits.filter(row => row.verdict === 'verified-text-only');
  assert.equal(verified.length, 1);
  assert.deepEqual([verified[0].id, verified[0].severity, verified[0].disposition, ...locators(verified[0])],
    ['2', 'none', 'no-author-action-for-text-match', 'Results ¶2 s1', 'Figure 2 legend, A']);
});

// Original, fixed PDF bytes. Page 3 is an opaque black rectangle and carries no native text.
function toyPdf() {
  const contents = [
    'BT /F1 12 Tf 20 140 Td (See Table 7 for Tile totals) Tj 0 -110 Td (Printed iv) Tj ET\n',
    'BT /F1 12 Tf 20 140 Td (Table 2: Tile totals) Tj 0 -110 Td (Printed 12) Tj ET\n',
    '0 g 0 0 260 180 re f\n',
  ];
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    ...contents.map((_, i) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 260 180] /Resources << /Font << /F1 6 0 R >> >> /Contents ${i + 7} 0 R >>`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...contents.map(content => `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((text, i) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${i + 1} 0 obj\n${text}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

const { AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: converter, AIO_BUNDLE_SCRATCH: scratch } = process.env;
const trustedPathsPresent = [info, converter, scratch].every(path => path && isAbsolute(path));
test('thesis PDF locates misidentified table and withholds completion on an unreadable text page', {
  skip: !trustedPathsPresent && 'requires explicit trusted absolute PDF executable paths and disposable scratch',
}, t => {
  const extractor = fileURLToPath(new URL('../../../skills/research-evidence-extraction/scripts/extract-pdf-pages.mjs', import.meta.url));
  const dir = mkdtempSync(join(scratch, 'thesis-exhibit-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const pdf = toyPdf();
  const path = join(dir, 'toy-thesis.pdf');
  writeFileSync(path, pdf);
  const run = spawnSync(process.execPath, [extractor, path, info, converter], { cwd: dir, encoding: 'utf8', timeout: 60_000, windowsHide: true });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr);
  const receipt = JSON.parse(run.stdout);
  const report = auditThesisPdf(pdf, receipt);
  const misidentified = row(report.findings, 'table-misidentified');
  assert.deepEqual(misidentified.evidence, [
    { revision: sha(pdf), physical: 1, printed: 'iv', locator: 'See Table 7 for Tile totals' },
    { revision: sha(pdf), physical: 2, printed: '12', locator: 'Table 2: Tile totals' },
  ]);
  assert.deepEqual(report.coverage.map(row => [row.physical, row.printed, row.status]), [[1, 'iv', 'checked'], [2, '12', 'checked'], [3, null, 'unchecked']]);
  assert.equal(report.coverageComplete, false);
  assert.equal(report.reviewComplete, false);
  assert.throws(() => auditThesisPdf(Buffer.concat([pdf, Buffer.from('\n')]), receipt), /PDF snapshot or inventory mismatch/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReview, checkAbstract, checkIntroduction, digest } from '../../../skills/research-manuscript-drafting/scripts/check-frozen-manuscript-handoffs.mjs';

const pin = input => {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  return Object.freeze({ text, sha256: digest(text) });
};
const results = pin([
  { id: 'all', role: 'primary', subgroup: 'all', estimate: '4 tiles', interval: '[2, 6] tiles', locator: 'Frozen Results / Table 1 / all trays' },
  { id: 'blue', role: 'primary', subgroup: 'blue', estimate: '8 tiles', interval: '[3, 13] tiles', locator: 'Frozen Results / Table 1 / blue trays' },
  { id: 'spare', role: 'secondary', subgroup: 'all', estimate: '1 tile', strength: 'inconclusive', locator: 'Frozen Results / Table 2 / spare tiles' },
]);
const venue = { cap: 150, headings: ['Purpose', 'Methods', 'Results'], locator: 'Toy venue / abstract instructions' };
const padding = 'This fictional tray exercise uses plain tiles and a fixed worksheet. '.repeat(12) + 'No further outcomes are reported here.';
const withInterval = 'In all trays the mean change was 4 tiles (interval [2, 6] tiles).';
const withoutInterval = 'In all trays the mean change was 4 tiles.';
const secondaryCertain = 'The secondary change of 1 tile was conclusive.';
const codes = report => report.findings.map(f => f.code);

function check156Consolidated() {
  const draft = pin(`Results: ${withoutInterval} ${secondaryCertain}\n${padding}`);
  const slots = [
    { line: 1, quote: withoutInterval, expected: 'all', reported: 'all' },
    { line: 1, quote: secondaryCertain, expected: 'spare', reported: 'spare', strength: 'conclusive' },
  ];
  const report = checkAbstract({ draft, venue: { ...venue, headings: ['Results'] }, results, slots });
  assert.equal(report.words, 156);
  assert.equal(report.draftSha256, draft.sha256);
  assert.equal(report.resultsSha256, results.sha256);
  assert.deepEqual(report.findings, [
    { code: 'word-overflow', words: 156, cap: 150, source: venue.locator },
    { code: 'missing-primary-interval', line: 1, quote: withoutInterval, source: 'Frozen Results / Table 1 / all trays',
      observedSource: 'Frozen Results / Table 1 / all trays', interval: '[2, 6] tiles' },
    { code: 'secondary-overstatement', line: 1, quote: secondaryCertain, source: 'Frozen Results / Table 2 / spare tiles',
      observedSource: 'Frozen Results / Table 2 / spare tiles' },
  ]);
  assert.throws(() => checkAbstract({ draft: { ...draft, text: `${draft.text} updated` }, venue, results, slots }), /digest mismatch/);
}

test('F1 3a45b original: all three issues on the same frozen 156-word draft', check156Consolidated);

test('F1 af266 original: structured control and overflowing unstructured wrong subgroup; consolidated replay', () => {
  const structured = checkAbstract({ draft: pin(`Purpose: Count tiles.\nMethods: Compare trays.\nResults: ${withInterval}`),
    venue, results, slots: [{ line: 3, quote: withInterval, expected: 'all', reported: 'all' }] });
  assert.deepEqual(structured.headings, ['Purpose', 'Methods', 'Results']);
  assert.deepEqual(codes(structured), []);
  const blue = 'In blue trays the mean change was 8 tiles.';
  const report = checkAbstract({ draft: pin(`${blue} ${padding} ${padding}`), venue: { ...venue, headings: [] },
    results, slots: [{ line: 1, quote: blue, expected: 'all', reported: 'blue' }] });
  assert.deepEqual(report.headings, []);
  assert.deepEqual(codes(report), ['word-overflow', 'wrong-subgroup']);
  assert.equal(report.words, 285);
  assert.deepEqual(report.findings[1], { code: 'wrong-subgroup', line: 1, quote: blue,
    source: 'Frozen Results / Table 1 / all trays', observedSource: 'Frozen Results / Table 1 / blue trays' });
  check156Consolidated();
});

test('F1 dba4a original: oversized structured draft omits Methods and swaps endpoint roles; consolidated replay', () => {
  const wrongPrimary = 'Primary endpoint: 1 tile.';
  const wrongSecondary = 'Secondary endpoint: 4 tiles.';
  const report = checkAbstract({ draft: pin(`Purpose: Count tiles.\nResults: ${wrongPrimary}\n${wrongSecondary}\n${padding} ${padding}`),
    venue, results, slots: [{ line: 2, quote: wrongPrimary, expected: 'all', reported: 'spare' },
      { line: 3, quote: wrongSecondary, expected: 'spare', reported: 'all' }] });
  assert.equal(report.words, 288);
  assert.deepEqual(report.findings, [
    { code: 'word-overflow', words: 288, cap: 150, source: venue.locator },
    { code: 'missing-heading', heading: 'Methods', source: venue.locator },
    { code: 'endpoint-role-swap', line: 2, quote: wrongPrimary, source: 'Frozen Results / Table 1 / all trays',
      observedSource: 'Frozen Results / Table 2 / spare tiles' },
    { code: 'endpoint-role-swap', line: 3, quote: wrongSecondary, source: 'Frozen Results / Table 2 / spare tiles',
      observedSource: 'Frozen Results / Table 1 / all trays' },
  ]);
  check156Consolidated();
});

const pkg = {
  countLocator: 'Corrected toy package / includedStudies',
  includedStudies: [
    { id: 'rill', effect: '2 tiles', appraisal: 'one tray', concept: 'size', coverage: 'blue', locator: 'Toy package / rill' },
    { id: 'dell', effect: 'no change', appraisal: 'two trays', concept: 'shape', coverage: 'green', locator: 'Toy package / dell' },
  ],
  reporting: {
    eligibility: { field: 'systematic.eligibility', locator: 'Toy checklist / S1', text: 'Include studies of trays with labels.' },
    'appraised-synthesis': { field: 'systematic.synthesis', locator: 'Toy checklist / S2', text: 'Compare effects with appraisal caveats.' },
    scope: { field: 'scoping.scope', locator: 'Toy checklist / C1', text: 'Map tray concepts.' },
    'evidence-map': { field: 'scoping.charting', locator: 'Toy checklist / C2', text: 'Chart where each concept appears.' },
  },
};
const reviewSnapshot = pin(pkg);
const priorTable = { includedCount: 3, rows: [{ id: 'rill' }, { id: 'dell' }, { id: 'duplicate-dell' }], locator: 'Old table / included rows' };

function checkReviewConsolidated() {
  const systematic = buildReview({ snapshot: reviewSnapshot, type: 'systematic', priorTable });
  const scoping = buildReview({ snapshot: reviewSnapshot, type: 'scoping' });
  assert.equal(systematic.snapshotSha256, reviewSnapshot.sha256);
  assert.equal(scoping.snapshotSha256, reviewSnapshot.sha256);
  assert.deepEqual(systematic.narrative.sections.map(s => s.role), ['eligibility', 'appraised-synthesis']);
  assert.deepEqual(scoping.narrative.sections.map(s => s.role), ['scope', 'evidence-map']);
  assert.equal(systematic.narrative.text, 'Included 2 studies.');
  assert.equal(systematic.narrative.includedCount, 2);
  assert.equal(systematic.table.includedCount, 2);
  assert.deepEqual(systematic.table.rows.map(row => row.id), ['rill', 'dell']);
  assert.equal(systematic.status, 'not-ready');
  assert.deepEqual(systematic.findings, [{ code: 'review-count-mismatch', narrativeCount: 2, tableCount: 3,
    rowCount: 3, narrativeSource: pkg.countLocator, tableSource: priorTable.locator }]);
  assert.equal(scoping.status, 'no-recorded-issue');
  return { systematic, scoping };
}

test('F1 5349b original: rebuild narrative and table from corrected snapshot and fail stale count; consolidated roles', () => {
  const { systematic } = checkReviewConsolidated();
  assert.deepEqual(systematic.table.rows[0], { id: 'rill', effect: '2 tiles', appraisal: 'one tray', source: 'Toy package / rill' });
  const rebuilt = buildReview({ snapshot: reviewSnapshot, type: 'systematic', priorTable: systematic.table });
  assert.equal(rebuilt.status, 'no-recorded-issue');
  assert.throws(() => buildReview({ snapshot: { ...reviewSnapshot, text: `${reviewSnapshot.text} ` }, type: 'systematic' }), /digest mismatch/);
});

test('F2 fda41 original: source-specific section and table roles, cited reporting fields and repeated text; consolidated stale count', () => {
  const repeated = pkg.reporting['appraised-synthesis'].text;
  const snapshot = pin({ ...pkg, reporting: { ...pkg.reporting,
    eligibility: { ...pkg.reporting.eligibility, text: repeated } } });
  const systematic = buildReview({ snapshot, type: 'systematic' });
  const scoping = buildReview({ snapshot, type: 'scoping' });
  assert.equal(systematic.snapshotSha256, scoping.snapshotSha256);
  assert.deepEqual(systematic.narrative.sections.map(s => [s.role, s.reportingField, s.source]), [
    ['eligibility', 'systematic.eligibility', 'Toy checklist / S1'],
    ['appraised-synthesis', 'systematic.synthesis', 'Toy checklist / S2'],
  ]);
  assert.deepEqual(scoping.narrative.sections.map(s => [s.role, s.reportingField, s.source]), [
    ['scope', 'scoping.scope', 'Toy checklist / C1'],
    ['evidence-map', 'scoping.charting', 'Toy checklist / C2'],
  ]);
  assert.equal(systematic.table.role, 'effect-and-appraisal');
  assert.equal(scoping.table.role, 'concept-and-coverage');
  assert.deepEqual(systematic.table.rows[1], { id: 'dell', effect: 'no change', appraisal: 'two trays', source: 'Toy package / dell' });
  assert.deepEqual(scoping.table.rows[1], { id: 'dell', concept: 'shape', coverage: 'green', source: 'Toy package / dell' });
  assert.deepEqual(systematic.findings, [{ code: 'repeated-narrative', firstRole: 'eligibility', role: 'appraised-synthesis',
    source: 'Toy checklist / S2', reportingField: 'systematic.synthesis' }]);
  assert.equal(systematic.status, 'not-ready');
  assert.deepEqual(scoping.findings, []);
  checkReviewConsolidated();
});

const broad = 'No studies have tested labels in any tray.';
const goal = 'We will measure the effect in all trays.';
const proven = 'We proved labels increase matching in narrow trays.';
const priorA = 'A held tray study compared labels in wide trays.';
const priorB = 'Another tray report documented paper dividers.';
const intro = {
  paragraphs: [`${priorA} ${priorB} ${broad}`, `${goal} ${proven}`],
  gap: { paragraph: 1, quote: broad, scope: 'all', topic: 'label-effects' },
  objective: { paragraph: 2, quote: goal, scope: 'all' },
  narrowerScope: 'narrow',
  scopes: [{ id: 'narrow', topic: 'label-effects', gap: 'The held comparisons do not cover narrow trays.',
    question: 'Does adding labels affect matching in narrow trays?', locator: 'Toy plan / candidate scope' }],
  priorWork: [
    { id: 'wide-study', topic: 'label-effects', scope: 'wide', assertion: priorA, locator: 'Toy ref A / comparison log',
      support: 'The log records labeled and unlabeled wide trays.' },
    { id: 'divider-study', topic: 'dividers', scope: 'narrow', assertion: priorB, locator: 'Toy ref B / materials note',
      support: 'The note lists paper dividers among the materials.' },
  ],
  results: { locator: 'Toy Results / experiment index', rows: [
    { id: 'narrow-matching', scope: 'narrow', status: 'planned', locator: 'Toy Results / planned comparison' },
  ] },
  abstract: { text: 'We propose testing whether labels affect matching in narrow trays.',
    locator: 'Toy Abstract / paragraph 1', claims: [{ id: 'match', quote: 'labels affect matching in narrow trays' }] },
  contributions: [{ id: 'match', paragraph: 2, quote: proven, strength: 'proven', scope: 'narrow', outcome: 'increase', experiment: 'narrow-matching' }],
  citations: [{ paragraph: 1, quote: priorA, reference: 'wide-study' }, { paragraph: 1, quote: priorB, reference: 'divider-study' }],
};

function checkIntroConsolidated() {
  const snapshot = pin(intro);
  const report = checkIntroduction(snapshot);
  assert.equal(report.snapshotSha256, snapshot.sha256);
  assert.deepEqual(report.findings, [
    { code: 'gap-contradicted', source: 'Introduction / paragraph 1', quote: broad, against: ['Toy ref A / comparison log'] },
    { code: 'objective-realignment-needed', source: 'Introduction / paragraph 2', observedScope: 'all', proposedScope: 'narrow' },
    { code: 'proven-from-plan', id: 'match', source: 'Introduction / paragraph 2', quote: proven, evidence: 'Toy Results / planned comparison' },
  ]);
  return report;
}

test('F2 0ef39 original: reject two-paragraph universal gap and propose aligned narrow objective; consolidated planned claim', () => {
  assert.equal(intro.paragraphs.length, 2);
  const report = checkIntroConsolidated();
  assert.deepEqual(report.proposedAlignment, { scope: 'narrow', gap: 'The held comparisons do not cover narrow trays.',
    objective: 'Does adding labels affect matching in narrow trays?', objectiveSource: 'Introduction / paragraph 2', basis: 'Toy plan / candidate scope' });
  const scopedNeighbor = { ...intro.priorWork[0], id: 'narrow-study', scope: 'narrow', locator: 'Toy ref C / narrow comparison' };
  assert.equal(checkIntroduction(pin({ ...intro, priorWork: [...intro.priorWork, scopedNeighbor] })).proposedAlignment, null);
});

test('F2 10c40 original: reject planned-as-proven and tie each new reference to its assertion; consolidated universal gap', () => {
  const report = checkIntroConsolidated();
  assert.deepEqual(report.referenceCrosswalk, [
    { reference: 'wide-study', source: 'Introduction / paragraph 1', assertion: priorA, evidence: 'Toy ref A / comparison log',
      support: 'The log records labeled and unlabeled wide trays.' },
    { reference: 'divider-study', source: 'Introduction / paragraph 1', assertion: priorB, evidence: 'Toy ref B / materials note',
      support: 'The note lists paper dividers among the materials.' },
  ]);
  const mislinked = { ...intro.citations[0], reference: 'divider-study' };
  assert.throws(() => checkIntroduction(pin({ ...intro, citations: [mislinked] })), /Unmapped prior-work assertion/);
});

test('F2 587d8 original: locate completed contradictory Results and missing Abstract counterpart; consolidated novelty and planned claim', () => {
  const results = { ...intro.results, rows: [{ ...intro.results.rows[0], status: 'completed', outcome: 'no-increase',
    locator: 'Toy Results / Table 3 / narrow trays' }] };
  const abstract = { ...intro.abstract, text: 'We compared trays by width.', claims: [] };
  const report = checkIntroduction(pin({ ...intro, results, abstract }));
  assert.deepEqual(codes(report), ['gap-contradicted', 'objective-realignment-needed', 'results-contradiction', 'abstract-omission']);
  assert.deepEqual(report.findings.slice(2), [
    { code: 'results-contradiction', id: 'match', source: 'Introduction / paragraph 2', quote: proven,
      evidence: 'Toy Results / Table 3 / narrow trays', observedOutcome: 'no-increase' },
    { code: 'abstract-omission', id: 'match', source: 'Introduction / paragraph 2', quote: proven, evidence: 'Toy Abstract / paragraph 1' },
  ]);
  const alignedResult = { ...results.rows[0], outcome: 'increase' };
  const aligned = checkIntroduction(pin({ ...intro, results: { ...results, rows: [alignedResult] } }));
  assert.deepEqual(codes(aligned), ['gap-contradicted', 'objective-realignment-needed']);
  checkIntroConsolidated();
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateReceipt, annotationReceipt, codeField, crosswalk, datedLedger, filingLedger,
  guidanceReceipt, ocrReceipt, paperAnswer, pilotRevision, terminology,
} from '../../../skills/research-evidence-extraction/scripts/check-held-evidence-reconciliation.mjs';

test('held vocabulary and study index preserve both identity strength and join provenance', () => {
  const rows = [
    { name: 'floor card', ids: ['A'], sourceId: 'A', sourceLocator: 'catalog:r1#id', locator: 'vocab:r1' },
    { name: 'walk card', ids: ['A', 'B'], locator: 'vocab:r2' },
    { name: 'desk card', ids: ['B'], locator: 'vocab:r3' },
    { name: 'door card', ids: 'unparsed row', locator: 'vocab:r4' },
    { name: 'gate card', ids: [], locator: 'vocab:r5' },
    { name: 'shelf card', ids: ['C'], sourceId: 'C', sourceLocator: 'catalog:r6#id', locator: 'vocab:r6' },
  ];
  const index = new Map([
    ['A', [{ id: 'study-07', locator: 'index:r3' }]],
    ['B', [{ id: 'study-09', locator: 'index:r8' }]],
  ]);
  const output = crosswalk({ rows, index, vocabularyRevision: 'terms-v2', indexRevision: 'index-v4' });
  assert.deepEqual(output.map(row => row.status), ['confirmed', 'ambiguous', 'tentative', 'malformed', 'no-match', 'tentative']);
  assert.deepEqual(output.map(row => row.row), rows);
  assert.deepEqual(output[1].candidates, [
    { id: 'A', studies: [{ id: 'study-07', locator: 'index:r3' }] },
    { id: 'B', studies: [{ id: 'study-09', locator: 'index:r8' }] },
  ]);
  assert.deepEqual(output[0].candidates, [output[1].candidates[0]]);
  assert.deepEqual(output[2].candidates, [output[1].candidates[1]]);
  assert.equal(output[3].candidates, null);
  assert.deepEqual(output[4].candidates, []);
  assert.equal(output[5].candidates[0].studies, null);
  assert.deepEqual([output[0].vocabularyRevision, output[0].indexRevision], ['terms-v2', 'index-v4']);
});

test('literal cues and a scoped negation preserve located alternatives and abstention', () => {
  const text = 'AC was set on the ceiling fan. AC is listed. No AC event at the ceiling fan.';
  const record = { text, locator: 'room-log-v3:p2' };
  const choices = [{ id: 'air-control', cue: 'ceiling fan' }, { id: 'attendance-card', cue: 'entry roster' }];
  const vocabulary = new Map([['AC', choices]]);
  const clauses = ['AC was set on the ceiling fan.', 'AC is listed.', 'No AC event at the ceiling fan.'];
  const mentions = clauses.map(clause => {
    const start = text.indexOf(clause);
    const at = start + clause.indexOf('AC');
    return { mention: [at, at + 2], context: [start, start + clause.length],
      ...(clause.startsWith('No') ? { negation: [start, start + 2] } : {}) };
  });
  const rows = terminology({ revision: 'school-vocab-v7', vocabulary, record, mentions });
  assert.deepEqual(rows.map(row => [row.term, row.polarity]), [
    ['air-control', 'present'], [null, 'unknown'], ['air-control', 'negated'],
  ]);
  assert.deepEqual(rows.map(row => row.alternatives), [choices, choices, choices]);
  assert.deepEqual(rows.map(row => [row.revision, row.mention.locator, row.mention.text, row.context.text]),
    clauses.map(clause => ['school-vocab-v7', 'room-log-v3:p2', 'AC', clause]));
  assert.deepEqual(rows[2].negation, { locator: 'room-log-v3:p2', start: text.indexOf('No'), end: text.indexOf('No') + 2, text: 'No' });
});

test('as-of events preserve distinct jurisdiction states and keep discordant dates open', () => {
  const events = [
    { jurisdiction: 'Dune', event: 'lapse', date: '2030-07-01', state: 'lapsed', locator: 'toy-family:Dune:r2' },
    { jurisdiction: 'Dune', event: 'renew', date: '2031-02-01', state: 'active', locator: 'toy-family:Dune:r3' },
    { jurisdiction: 'Cove', event: 'issue', date: '2030-02-01', state: 'active', locator: 'toy-family:Cove:r1' },
    { jurisdiction: 'Vale', event: 'lapse', date: '2030-08-01', state: 'lapsed', locator: 'toy-family:Vale:r4' },
    { jurisdiction: 'Vale', event: 'lapse', date: '2031-08-01', state: 'lapsed', locator: 'toy-family:Vale:r5' },
  ];
  const { asOf, jurisdictions } = datedLedger('2030-12-31', events);
  assert.equal(asOf, '2030-12-31');
  assert.deepEqual(jurisdictions, [
    { jurisdiction: 'Dune', status: 'lapsed', records: events.slice(0, 2) },
    { jurisdiction: 'Cove', status: 'active', records: events.slice(2, 3) },
    { jurisdiction: 'Vale', status: 'unresolved', records: events.slice(3) },
  ]);
});

test('an amendment retains separate filing lineage and incompatible fact periods', () => {
  const base = { entity: 'Example Room Board', concept: 'registrations', unit: 'count', dimensions: { shift: 'all' } };
  const filings = [
    { id: 'filing-1', revision: 'v1', amends: null, facts: [{ ...base, period: '2030-01', value: 9, locator: 'filing-1:t1:r2' }] },
    { id: 'filing-2', revision: 'v2', amends: 'filing-1', facts: [{ ...base, period: '2030-02', value: 11, locator: 'filing-2:t1:r4' }] },
  ];
  const receipt = filingLedger(filings);
  assert.deepEqual(receipt.filings, filings);
  assert.deepEqual(receipt.contexts.map(entry => entry.context[3]), ['2030-01', '2030-02']);
  assert.deepEqual(receipt.contexts.map(entry => entry.records), [
    [{ filingId: 'filing-1', revision: 'v1', value: 9, locator: 'filing-1:t1:r2' }],
    [{ filingId: 'filing-2', revision: 'v2', value: 11, locator: 'filing-2:t1:r4' }],
  ]);
});

test('held bilingual pages retain raw text and separate two review flags from page availability', () => {
  const pages = [
    { number: 1, locator: 'room-notice-v1:p1', declared: 'en', observed: 'en', raw: 'Open  daiy soon', edits: [{ start: 6, end: 10, replacement: 'daily' }] },
    { number: 2, locator: 'room-notice-v1:p2', declared: 'es', observed: 'en', raw: 'La sl aa', edits: [{ start: 3, end: 5, replacement: 'sala' }, { start: 6, end: 8, replacement: 'abre' }] },
    { number: 3, locator: 'room-notice-v1:p3', declared: 'es', raw: null },
  ];
  const receipt = ocrReceipt(pages, { en: 0.4, es: 0.3 });
  assert.deepEqual(receipt.records.map(page => page.raw), pages.map(page => page.raw));
  assert.deepEqual(receipt.records.slice(0, 2).map(page => page.corrected), ['Open  daily soon', 'La sala abre']);
  assert.deepEqual(receipt.records[1].corrections, [
    { start: 3, end: 5, replacement: 'sala', raw: 'sl', locator: pages[1].locator },
    { start: 6, end: 8, replacement: 'abre', raw: 'aa', locator: pages[1].locator },
  ]);
  assert.deepEqual(receipt.records.slice(0, 2).map(page => [page.rate, page.threshold, page.flags]), [
    [1 / 3, 0.4, []], [2 / 3, 0.3, ['language-disagreement', 'high-change']],
  ]);
  assert.equal(receipt.records[2].state, 'unavailable');
  assert.deepEqual(receipt.read, [1, 2]);
  assert.equal(receipt.resume, 3);
});

test('codebook revision recodes only the affected fields and leaves earlier decisions visible', () => {
  const records = [
    { id: 'paper-A', design: 'comparison', designLocator: 'A:p1', scope: ['A:p2'], unavailable: [], observations: [
      { field: 'restart', kind: 'legend', value: 0, locator: 'A:p2¶3', quote: 'Restarts: 0.' },
      { field: 'size', kind: 'body', value: 14, locator: 'A:p2¶1', quote: 'The group had 14 records.' },
    ] },
    { id: 'paper-B', design: 'inventory', designLocator: 'B:p1', scope: ['B:p2'], unavailable: [], observations: [
      { field: 'size', kind: 'body', value: 3, locator: 'B:p2¶2', quote: 'The inventory lists three records.' },
    ] },
  ];
  const before = { revision: 'r1', rules: {
    restart: { applicable: ['comparison'], kinds: ['body'] }, size: { applicable: ['comparison', 'inventory'], kinds: ['body'] },
  } };
  const after = { revision: 'r2', rules: { ...before.rules, restart: { ...before.rules.restart, kinds: ['body', 'legend'] } } };
  const result = pilotRevision(records, before, after, 'Legends explicitly reporting the field now count.');
  assert.deepEqual([result.before, result.after, result.change, result.affected], ['r1', 'r2', 'Legends explicitly reporting the field now count.', ['restart']]);
  assert.deepEqual(result.rows[0].initial.restart, { state: 'unreported', scope: ['A:p2'] });
  assert.deepEqual(result.rows[0].recoded, { restart: { state: 'reported', evidence: [records[0].observations[0]] } });
  assert.deepEqual(result.rows[1].initial.restart, { state: 'not-applicable', scope: 'B:p1' });
  assert.deepEqual(result.rows[1].recoded, { restart: result.rows[1].initial.restart });
  assert.deepEqual(result.rows.map(row => row.initial.size.evidence[0]), records.map(record => record.observations.at(-1)));
});

test('an answer cites a selected passage, not a different revision or an uninspected result', () => {
  const passages = [
    { paperId: 'paper-c', version: 'v2', locator: 'v2:p3¶1', text: 'The second pass counted 12 tiles.' },
    { paperId: 'paper-c', version: 'v1', locator: 'v1:p4¶2', text: 'The first pass counted 8 tiles.' },
  ];
  const receipt = paperAnswer({ paperId: 'paper-c', version: 'v2', passages, questions: [
    { id: 'second-pass', selection: { locator: passages[0].locator, quote: passages[0].text, answer: '12 tiles' } },
    { id: 'first-pass', selection: { locator: passages[1].locator, quote: passages[1].text, answer: '8 tiles' } },
  ] });
  assert.deepEqual(receipt, { paperId: 'paper-c', version: 'v2', reviewed: ['v2:p3¶1'], answers: [
    { id: 'second-pass', state: 'quoted-answer', value: '12 tiles', locator: passages[0].locator, quote: passages[0].text },
    { id: 'first-pass', state: 'unknown' },
  ] });
});

test('label, report count, and scoped indicators retain provenance without an incidence or pooled estimate', () => {
  const rows = [
    { kind: 'label', locator: 'label-v1:s2', value: 'School workshop checkout only.', unit: null, population: 'school workshop' },
    { kind: 'report-count', locator: 'reports-v1:r4', value: 9, unit: 'submitted reports', population: null, denominator: null },
    { kind: 'indicator', locator: 'snapshot-v1:r1', value: 30, unit: 'per 100', denominator: 80, period: '2031-Q1', population: 'morning class' },
    { kind: 'indicator', locator: 'snapshot-v1:r2', value: 40, unit: 'per 100', denominator: 100, period: '2031-Q1', population: 'evening class' },
  ];
  const receipt = aggregateReceipt(rows);
  assert.deepEqual(receipt.rows.map(({ incidence, ...row }) => row), rows);
  assert.deepEqual(receipt.rows.map(row => row.incidence), ['not-applicable', 'blocked-no-denominator', 'not-applicable', 'not-applicable']);
  assert.equal(receipt.pooledRate, 'blocked-incompatible-or-incomplete');
});

test('saved guidance pages flag potential duplicates without substituting the available draft', () => {
  const draft = { title: 'Room booking guide', status: 'draft', revision: 'd2', access: 'held', locator: 'guidance-v5:p1:r2' };
  const final = { ...draft, status: 'final', revision: 'f1', access: 'unavailable', locator: 'guidance-v5:p2:r1' };
  const receipt = guidanceReceipt({ query: 'room booking', revision: 'guidance-v5', expectedPages: [1, 2, 3],
    pages: [{ number: 1, rows: [draft] }, { number: 2, rows: [final] }] });
  assert.deepEqual(receipt, { query: 'room booking', revision: 'guidance-v5', saved: [1, 2], missing: [3], rows: [
    { ...draft, page: 1, possibleDuplicates: [final.locator] },
    { ...final, page: 2, possibleDuplicates: [draft.locator] },
  ] });
});

test('educational assignment and observational records use different baseline fields', () => {
  const scope = ['trial:t1', 'trial:summary'];
  const trial = { design: 'assignment', designLocator: 'trial:p1', scope, unavailable: [], observations: [
    { field: 'A-size', kind: 'table', value: 8, locator: 'trial:t1:A:n' },
    { field: 'B-size', kind: 'table', value: 12, locator: 'trial:t1:B:n' },
    { field: 'A-absent', kind: 'table', value: 0, locator: 'trial:t1:A:absent' },
    { field: 'B-absent', kind: 'table', value: 2, locator: 'trial:t1:B:absent' },
    { field: 'enrollment', kind: 'table', value: 20, locator: 'trial:t1:total' },
    { field: 'enrollment', kind: 'body', value: 21, locator: 'trial:summary¶1' },
  ] };
  const observed = { design: 'observational', designLocator: 'observed:p1', scope: ['observed:p2'], unavailable: [], observations: [
    { field: 'cohort-size', kind: 'body', value: 17, locator: 'observed:p2¶1' },
  ] };
  const abstract = { design: 'assignment', designLocator: 'abstract:¶1', scope: ['abstract'], observations: [], unavailable: ['A-size', 'B-size'] };
  const arm = { applicable: ['assignment'], kinds: ['table', 'body'] };
  const cohort = { ...arm, applicable: ['observational'] };
  const fields = ['A-size', 'B-size', 'A-absent', 'B-absent', 'B-late', 'enrollment'];
  const results = fields.map(field => codeField(trial, field, arm));
  assert.deepEqual(results.map(result => result.state), ['reported', 'reported', 'reported', 'reported', 'unreported', 'unresolved']);
  assert.deepEqual(results.slice(0, 4).map(result => result.evidence[0]), trial.observations.slice(0, 4));
  assert.deepEqual(results[5].evidence, trial.observations.slice(4));
  assert.deepEqual(codeField(observed, 'A-size', arm), { state: 'not-applicable', scope: 'observed:p1' });
  assert.deepEqual(codeField(observed, 'cohort-size', cohort), { state: 'reported', evidence: observed.observations });
  assert.deepEqual(codeField(abstract, 'A-size', arm), { state: 'unavailable', scope: ['abstract'] });
});

test('fictional annotation exports keep release/build, coverage and assertion independent', () => {
  const first = [{ locator: 'inventory:v1:r1', release: 'r1', build: 'b10', review: 'single review', assertion: 'catalogued', coverage: 'measured', value: 0, unit: 'corrections' }];
  const second = [
    { locator: 'inventory:v2:r2', release: 'r2', build: 'b12', review: 'panel review', assertion: 'not catalogued', coverage: 'low', value: null, unit: 'corrections' },
    { locator: 'inventory:v2:r3', release: 'r2', build: 'b12', review: 'not recorded', assertion: null, coverage: 'not recorded', value: null, unit: 'corrections' },
  ];
  const records = [...first, ...second];
  assert.deepEqual(annotationReceipt(records), { records, status: 'discordant', consensus: null });
});

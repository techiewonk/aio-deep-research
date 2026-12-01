import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { compareFilingFacts, operationalization, orientationReceipt, reconstructChoices, surveyExport,
  verifySurveyExport } from '../../skills/research-data-preparation/scripts/check-questionnaire-and-export-lineage.mjs';
import { compareMeasurements } from '../../skills/research-data-preparation/scripts/check-toy-measurement-alignment-and-signal-fidelity.mjs';
import { filingReceipt, segmentTotal, bridge } from '../../skills/research-data-preparation/scripts/check-offline-data-comparability-receipts.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('matching numeric positions do not clear an incompatible frame, epoch or time scale', () => {
  const target = { frame: 'chart-A', epoch: 'date-A', timeScale: 'UTC', unit: 'toy-angle' };
  const point = (revision, declarations) => ({ revision, declarations, axisUnits: ['toy-angle', 'toy-angle'], position: [10, 20] });
  const compare = (declarations) => compareMeasurements([point('catalog-A@1', target), point('catalog-B@1', declarations)], {
    target, tolerance: 1e-10, alignment: ['catalog-A@1', 'catalog-B@1'].map(revision => ({ sourceRevision: revision,
      calibration: { revision: 'scale@1', fromUnit: target.unit, toUnit: target.unit, scale: [1, 1] },
      transform: { revision: 'same-basis@1', from: target, to: target, offset: [0, 0] } })),
  });
  assert.equal(compare(target).state, 'fixture-match');
  for (const [field, value, reason] of [['frame', 'chart-B', 'alignment-lineage-incomplete'],
    ['epoch', 'date-B', 'alignment-lineage-incomplete'], ['timeScale', 'TT', 'time-scale-mismatch']]) {
    const declarations = { ...target, [field]: value };
    const held = compare(declarations);
    assert.equal(held.state, 'held');
    assert.equal(held.reason, reason);
    assert.deepEqual(held.originals[1].declarations, declarations);
    assert.equal(held.distance, undefined);
  }
});

test('explicit questionnaire columns reconstruct profile keys without accepting an invalid choice', () => {
  const tasks = ['pick-1', 'pick-2'].map((id, i) => ({ id, finishedColumn: `end${i}`,
    profiles: [{ id: 'poster', column: `poster${i}` }, { id: 'handout', column: `handout${i}` }] }));
  const cards = [
    { respondent: 'card-a', answers: { end0: true, poster0: true, handout0: true, end1: false, poster1: false, handout1: null } },
    { respondent: 'card-b', answers: { end0: true, poster0: false, handout0: true, end1: true, poster1: false, handout1: false } },
  ];
  const audit = reconstructChoices(cards, tasks);
  assert.deepEqual(audit.map(r => [r.respondent, r.task, r.disposition, r.choice, r.reason]), [
    ['card-a', 'pick-1', 'invalid', null, 'complete-task-requires-one-selection'],
    ['card-a', 'pick-2', 'incomplete', null, null], ['card-b', 'pick-1', 'valid', 'handout', null],
    ['card-b', 'pick-2', 'invalid', null, 'complete-task-requires-one-selection'],
  ]);
  assert.deepEqual(audit[1].rows, [
    { respondent: 'card-a', task: 'pick-2', profile: 'poster', column: 'poster1', selected: false },
    { respondent: 'card-a', task: 'pick-2', profile: 'handout', column: 'handout1', selected: null },
  ]);
  assert.equal(new Set(audit.flatMap(task => task.rows.map(row => JSON.stringify([row.respondent, row.task, row.profile])))).size, 8);
  assert.throws(() => reconstructChoices([...cards, cards[0]], tasks), /unique/);
});

test('keep both codebook locators for code 9 and do not derive through an unresolved conflict', () => {
  const field = 'course-band';
  const value = 9;
  const sections = [
    { field, value, revision: 'course-book@2', locator: '§3.1 Missing responses', meaning: 'missing' },
    { field, value, revision: 'course-book@2', locator: '§6.4 Course bands', meaning: 'category' },
    { field: 'room-band', value, revision: 'course-book@2', locator: '§8 Room bands', meaning: 'category' },
  ];
  const result = operationalization({ field, value, sections });
  assert.deepEqual(result, { field, value, pins: [
    { revision: 'course-book@2', locator: '§3.1 Missing responses', meaning: 'missing' },
    { revision: 'course-book@2', locator: '§6.4 Course bands', meaning: 'category' },
  ], status: 'blocked-conflicting-meaning', derived: null });
  assert.deepEqual(operationalization({ field, value, sections: sections.slice(1) }).derived, { value: 9 });
  assert.throws(() => operationalization({ field, value: 8, sections }), /pinned/);
});

test('one survey export binds reverse scores, flags, paired ratings and denominators to the instrument', () => {
  const raw = JSON.stringify([
    { id: 'c1', A: 5, B: 1, C: 2, attention: 'clear' },
    { id: 'c2', A: 4, B: 4, C: 'skip', attention: 'clear' },
    { id: 'c3', A: 2, B: null, C: 'skip', attention: 'clear' },
    { id: 'c4', A: 3, B: 2, C: 1, attention: 'flag' },
    { id: 'c5', A: 2, B: 2, C: 2, attention: 'flag' },
  ]);
  const decisions = [{ id: 'c4', reason: 'recorded duplicate response' }];
  const definition = { revision: 'cards@2', supersedes: 'cards@1', reverse: 'B', minimum: 2,
    prompts: ['Clear rules', 'Confusing layout', 'Readable examples'] };
  const ratings = [{ id: 'c1', first: 4, second: 4 }, { id: 'c2', first: 3, second: 4 }, { id: 'c5', first: 2, second: null }];
  const result = surveyExport(raw, decisions, definition, ratings);
  const retained = JSON.parse(result.cleanedBytes);
  assert.deepEqual(retained.map(r => [r.id, r.coded.B, r.coded.C, r.score]), [
    ['c1', 5, 2, 4], ['c2', 2, 'skip', 3], ['c3', null, 'skip', null], ['c5', 4, 2, 8 / 3],
  ]);
  assert.deepEqual(result.flags, [{ id: 'c4', reasons: ['attention'] }, { id: 'c5', reasons: ['attention', 'straight-line'] }]);
  assert.deepEqual(result.eligibility, { scored: ['c1', 'c2', 'c5'], belowMinimum: ['c3'], excluded: ['c4'] });
  assert.deepEqual(result.agreement, { eligible: 3, complete: ['c1', 'c2'], exact: 1 });
  const cleanedSha = sha(result.cleanedBytes);
  assert.equal(result.attrition.cleanedSha256, cleanedSha);
  assert.equal(result.reliability.cleanedSha256, cleanedSha);
  assert.deepEqual(result.reliability.ids, ['c1', 'c5']);
  assert.deepEqual([result.attrition.input, result.attrition.retained, result.attrition.scored], [5, 4, 3]);
  assert.equal(result.table.instrumentDigest, sha(JSON.stringify(definition)));
  assert.deepEqual([result.table.presented, result.table.scored, result.table.excluded, result.table.reliabilityN,
    result.table.scoreSum], [5, 3, 2, 2, 7 + 8 / 3]);
  assert.doesNotThrow(() => verifySurveyExport(result.table, result.table));
  const stale = surveyExport(raw, decisions, { ...definition, revision: 'cards@1' }, ratings).table.instrumentDigest;
  assert.throws(() => verifySurveyExport({ ...result.table, instrumentDigest: stale }, result.table), /instrumentDigest/);
  assert.throws(() => verifySurveyExport({ ...result.table, scored: 2 }, result.table), /scored/);
});

test('two toy issuers retain their fiscal bases; original/amended scope never authorizes pooled arithmetic', () => {
  const createBundle = (issuer, period, currency) => {
    const original = `${issuer}-original`;
    const amended = `${issuer}-amended`;
    const fact = (accession, scope, value, locator, extra) => ({ issuer, period, currency, unit: 'ones',
      tag: 'earnings', accession, scope, value, locator, ...extra });
    const originalFacts = [fact(original, 'consolidated', 10, 'o#1')];
    const amendedFacts = [fact(amended, 'consolidated', 12, 'a#1'),
      fact(amended, 'segment', 7, 'a#2', { segment: 'print' }),
      fact(amended, 'segment', 5, 'a#3', { segment: 'mail' }), fact(amended, 'consolidated', 9, 'a#4', { tag: 'cash' })];
    return filingReceipt([{ issuer, period, accession: original, facts: originalFacts },
      { issuer, period, accession: amended, amends: original, facts: amendedFacts }],
    { issuer, period, accession: amended, rationale: 'known correction', comparison: 'as published versus corrected' });
  };
  const a = createBundle('Demo-Cards', '2090-Q1', 'DEMO-A');
  const b = createBundle('Demo-Pages', '2089-Q1', 'DEMO-B');
  const [left, print, mail, cash] = a.filings[1].facts;
  const [right] = b.filings[1].facts;
  assert.deepEqual(compareFilingFacts(left, right), { sources: [left, right], mismatches: ['issuer', 'period', 'currency'], difference: null });
  assert.deepEqual([left, right].map(f => [f.accession, f.locator, f.period, f.currency]), [
    ['Demo-Cards-amended', 'a#1', '2090-Q1', 'DEMO-A'], ['Demo-Pages-amended', 'a#1', '2089-Q1', 'DEMO-B'],
  ]);
  assert.equal(compareFilingFacts(a.filings[0].facts[0], left).difference, 2);
  for (const [field, value] of [['period', '2089-Q1'], ['currency', 'DEMO-B']]) {
    const blocked = compareFilingFacts(left, { ...left, [field]: value });
    assert.deepEqual(blocked.mismatches, [field]);
    assert.equal(blocked.difference, null);
  }
  assert.deepEqual(a.filings[1].facts.map(f => f.scope), ['consolidated', 'segment', 'segment', 'consolidated']);
  const context = { ...left, segments: ['print', 'mail'] };
  assert.equal(segmentTotal([print, mail], context).total, 12);
  assert.equal(segmentTotal([left, mail], context).total, null);
  assert.equal(segmentTotal([print, { ...mail, accession: a.filings[0].accession }], context).total, null);
  const adjustment = { ...cash, value: 3, locator: undefined };
  assert.equal(bridge(cash, left, [adjustment]).amount, null);
  assert.equal(bridge(cash, left, [{ ...adjustment, locator: 'a#5' }]).amount, 12);
});

test('an abstract ranking and its inversion are not observed chronology', () => {
  const orderings = [['poster', 'brochure', 'handout'], ['handout', 'brochure', 'poster']];
  const result = orientationReceipt(orderings);
  assert.deepEqual(result, { orderings, directionSensitive: true, independentTimingAnchor: null, measuredChronology: null });
  assert.throws(() => orientationReceipt([orderings[0], orderings[0]]), /reversal/);
});

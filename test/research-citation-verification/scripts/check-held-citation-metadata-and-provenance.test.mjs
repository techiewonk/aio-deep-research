import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { auditHeldMetadata, intakeHeldLeads, recordHeldTranslation } from '../../../skills/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.mjs';
import * as legacy from '../../../skills/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.mjs';
import * as descriptive from '../../../skills/research-citation-verification/scripts/check-held-citation-metadata-and-provenance.mjs';
import { replayRecordedDoi } from '../../../skills/research-bibliography-management/scripts/check-recorded-doi-format-replay.mjs';

test('legacy and descriptive metadata modules export exactly the same three functions', () => {
  const names = ['auditHeldMetadata', 'intakeHeldLeads', 'recordHeldTranslation'];
  assert.deepEqual(Object.keys(legacy).sort(), names);
  assert.deepEqual(Object.keys(descriptive).sort(), names);
  for (const name of names) {
    assert.equal(typeof descriptive[name], 'function');
    assert.strictEqual(legacy[name], descriptive[name]);
  }
});

const manifest = (...keys) => keys.map((key, i) => ({ key, title: `Paper folded: ${key}`,
  authors: ['Ada Fold', 'Ivo Sheet'], year: 2026, passageSupport: ['supports', 'unread', 'does-not-support'][i % 3] }));
const trace = (key, index, outcome, candidates = []) => ({ key, index, receipt: `held-${index}-${key}`, outcome, candidates });
const found = (row, index, candidate = row) => trace(row.key, index, 'records', [candidate]);
const reverse = ({ authors, ...row }) => ({ ...row, authors: [...authors].reverse() });
const orderDelta = [{ field: 'authors', cited: ['Ada Fold', 'Ivo Sheet'], held: ['Ivo Sheet', 'Ada Fold'] }];
const supportUnchanged = (report, rows) => assert.deepEqual(report.rows.map(({ key, passageSupport }) => [key, passageSupport]),
  rows.map(({ key, passageSupport }) => [key, passageSupport]));

// Shared consolidated criterion, run independently of the originals.
function consolidated() {
  const rows = manifest('reversed', 'ambiguous', 'absent', 'unavailable');
  const [a, b, c, d] = rows;
  const report = auditHeldMetadata({ manifest: rows, indexes: ['held'], traces: [found(a, 'held', reverse(a)),
    trace(b.key, 'held', 'records', [b, { ...b, year: 2025 }]), trace(c.key, 'held', 'no-match'), trace(d.key, 'held', 'unavailable')] });
  assert.deepEqual(report.rows.map(row => row.checks[0].state), ['conflict', 'ambiguous', 'no-match', 'unavailable']);
  assert.deepEqual(report.rows[0].checks[0].deltas, orderDelta);
  assert.equal(report.rows[1].checks[0].candidateCount, 2);
  assert.ok(report.rows.every(row => !row.metadataCleared));
  supportUnchanged(report, rows);
}

test('F-245a 03759819 original: three cited keys and two records preserve discrepancy and omission', () => {
  const rows = manifest('first', 'second', 'omitted');
  const [a, b] = rows;
  const report = auditHeldMetadata({ manifest: rows, indexes: ['held'], traces: [found(a, 'held', { ...a, year: 2024 }), found(b, 'held')] });
  assert.deepEqual(report.rows.map(row => [row.key, row.checks[0].state, row.metadataCleared]),
    [['first', 'conflict', false], ['second', 'match', true], ['omitted', 'unverifiable', false]]);
  assert.deepEqual(report.rows[0].checks[0].deltas, [{ field: 'year', cited: 2026, held: 2024 }]);
  assert.equal(report.fullCoverage, false);
});

test('F-245a 08290aa2 original: pinned literal BibTeX and four distinct held outcomes', () => {
  const keys = ['first', 'ambiguous', 'absent', 'unavailable'];
  const sources = keys.map(key => ({ id: key, requestedDoi: `10.99999/paper-fold-${key}`, requestedFormat: 'bibtex',
    status: 200, contentType: 'application/x-bibtex', body: Buffer.from(`@article{${key},\n  doi = {10.99999/paper-fold-${key}},\n  title = {Paper folded: ${key}},\n  year = {2026},\n  author = {Fold, Ada and Sheet, Ivo},\n}\n`) }));
  assert.equal(createHash('sha256').update(Buffer.concat(sources.map(({ body }) => body))).digest('hex'), '68759f471e7836371004fd93a44fc2ff4442e5cda457759dc3434e1e84a6a6d6');
  const { responses } = replayRecordedDoi(sources);
  const rows = responses.map(({ id, metadata: { title, authors, year } }) => ({ key: id, title, year,
    authors: authors.map(({ given, family }) => `${given} ${family}`), passageSupport: 'not-reviewed' }));
  const [a, b, c, d] = rows;
  const report = auditHeldMetadata({ manifest: rows, indexes: ['held'], traces: [found(a, 'held', reverse(a)),
    trace(b.key, 'held', 'records', [b, { ...b, year: 2025 }]), trace(c.key, 'held', 'no-match'), trace(d.key, 'held', 'unavailable')] });
  assert.equal(report.mode, 'held-only');
  assert.deepEqual(report.rows.map(row => row.checks[0].state), ['conflict', 'ambiguous', 'no-match', 'unavailable']);
});

test('F-245a 1604a87d original: title-only agreement and outage are not corroboration', () => {
  const [a] = manifest('paper');
  const report = auditHeldMetadata({ manifest: [a], indexes: ['first', 'second'], traces: [
    found(a, 'first', { ...a, authors: ['Bea Crease'], year: 2025 }), trace(a.key, 'second', 'unavailable')] });
  assert.deepEqual(report.rows[0].checks, [
    { index: 'first', receipt: 'held-first-paper', state: 'conflict', deltas: [
      { field: 'authors', cited: a.authors, held: ['Bea Crease'] }, { field: 'year', cited: 2026, held: 2025 }] },
    { index: 'second', receipt: 'held-second-paper', state: 'unavailable' },
  ]);
  assert.equal(report.rows[0].metadataCleared, false);
  assert.equal(report.fullCoverage, false);
});

test('F-245a 49606ba6 original: claimed blinding without isolation evidence is downgraded', () => {
  const [a] = manifest('reversed');
  const report = auditHeldMetadata({ manifest: [a], indexes: ['held'], traces: [found(a, 'held', reverse(a))], claimedBlinded: true });
  assert.equal(report.auditDesignation, 'isolation-unverified');
  assert.deepEqual(report.rows[0].checks[0].deltas, orderDelta);
  assert.equal(report.rows[0].metadataCleared, false);
});

test('F-245a consolidated (all four metadata units): distinct held outcomes and unchanged support', consolidated);

test('F-245a rejects duplicate receipts, undeclared keys and contradictory lookup outcomes', () => {
  const [a, b] = manifest('first', 'second');
  for (const traces of [[found(a, 'held'), { ...found(b, 'held'), receipt: 'held-held-first' }],
    [trace('other', 'held', 'no-match')], [trace('first', 'held', 'unavailable', [a])]]) {
    assert.throws(() => auditHeldMetadata({ manifest: [a, b], indexes: ['held'], traces }), /Invalid held audit input/);
  }
});

test('F-3e04 4df66a58 original: wrong author, no match and unavailable remain distinct', () => {
  const rows = manifest('wrong', 'not-found', 'index-down');
  const report = auditHeldMetadata({ manifest: rows, indexes: ['archive'], traces: [
    trace('wrong', 'archive', 'records', [{ title: 'Paper folded: wrong', authors: ['Eve Crease'], year: 2026 }]),
    trace('not-found', 'archive', 'no-match'), trace('index-down', 'archive', 'unavailable'),
  ] });
  assert.deepEqual(report.rows.map(({ checks }) => [checks[0].receipt, checks[0].state]),
    [['held-archive-wrong', 'conflict'], ['held-archive-not-found', 'no-match'], ['held-archive-index-down', 'unavailable']]);
  assert.deepEqual(report.rows[0].checks[0].deltas, [{ field: 'authors', cited: ['Ada Fold', 'Ivo Sheet'], held: ['Eve Crease'] }]);
  supportUnchanged(report, rows);
});

test('F-3e04 c46cdb9b original: separate held records for two of three keys do not imply full coverage', () => {
  const held = [trace('one', 'archive', 'records', [{ title: 'Paper folded: one', authors: ['Ivo Sheet', 'Ada Fold'], year: 2026 }]),
    trace('two', 'archive', 'records', [{ title: 'Paper folded: two', authors: ['Ada Fold', 'Ivo Sheet'], year: 2026 }])];
  const rows = manifest('one', 'two', 'three');
  const report = auditHeldMetadata({ manifest: rows, indexes: ['archive'], traces: held });
  assert.deepEqual(report.rows.map(({ checks }) => checks[0].state), ['conflict', 'match', 'unverifiable']);
  assert.deepEqual(report.rows[0].checks[0].deltas, orderDelta);
  assert.equal(report.rows[2].metadataCleared, false);
  assert.equal(report.fullCoverage, false);
  // An exact trace for every declared input can establish coverage even when metadata remains in conflict.
  assert.equal(auditHeldMetadata({ manifest: rows.slice(0, 2), indexes: ['archive'], traces: held }).fullCoverage, true);
});

test('F-3e04 consolidated (two metadata units): distinct held outcomes and unchanged support', consolidated);

const leadFixture = () => ({ leads: [
  { id: 'fabricated', discoveryReceipt: 'intake-1', recordId: 'toy-invented', title: 'A fictitious crease', authors: ['Ada Fold'], year: 2026 },
  { id: 'wrong-year', discoveryReceipt: 'intake-2', recordId: 'toy-square', title: 'Folding a square', authors: ['Ivo Sheet'], year: 2025 },
], decisions: [
  { leadId: 'fabricated', reviewReceipt: 'held-review-1', outcome: 'unresolved', record: null },
  { leadId: 'wrong-year', reviewReceipt: 'held-review-2', outcome: 'matched', record: {
    recordId: 'toy-square', title: 'Folding a square', authors: ['Ivo Sheet'], year: 2026,
  } },
] });

test('F-3e04 65d8a932 original: both discoveries remain leads before a separate held decision', () => {
  const { leads, decisions } = leadFixture();
  assert.deepEqual(intakeHeldLeads({ leads }).map(({ state }) => state), ['unverified-lead', 'unverified-lead']);
  const report = intakeHeldLeads({ leads, decisions });
  assert.deepEqual(report.map(({ state }) => state), ['held-review-unresolved', 'advance-to-metadata-worklist']);
  assert.equal(report[1].reviewReceipt, 'held-review-2');
});

test('F-3e04 65d8a932 consolidated: advance only the corrected record, never title-only or self-review', () => {
  const fixture = leadFixture();
  const report = intakeHeldLeads(fixture);
  assert.deepEqual(report.flatMap(row => row.record ? [row.record] : []), [fixture.decisions[1].record]);
  assert.deepEqual(report[1].deltas, [{ field: 'year', cited: 2025, held: 2026 }]);
  fixture.decisions[1].record.recordId = 'another-toy';
  assert.ok(intakeHeldLeads(fixture).every(row => !Object.hasOwn(row, 'record')));
  fixture.decisions[1].reviewReceipt = 'intake-2';
  assert.throws(() => intakeHeldLeads(fixture), /Invalid held audit input/);
});

const editions = () => ({ original: { editionId: 'notebook-first', datedOn: '1881-04-17', language: 'Fictional language',
  locator: 'entry 3, line 2', revisionSha256: createHash('sha256').update('fictional original notebook').digest('hex') },
translation: { editionId: 'notebook-translation', originalEditionId: 'notebook-first', datedOn: '1924-11-10', language: 'English',
  locator: 'p. 14, line 6', revisionSha256: createHash('sha256').update('fictional translated notebook').digest('hex') },
inference: { statement: 'The virtue of patience is claimed to be unconditional.', translationPhrase: 'fixed patience',
  translationEditionId: 'notebook-translation', dependsOnWording: true, ambiguousWording: true } });

test('F-3e04 b1ee0057 original: preserve a dated original and later translation with locators', () => {
  const input = editions();
  const report = recordHeldTranslation(input);
  assert.deepEqual(report.original, input.original);
  assert.deepEqual(report.translation, input.translation);
  assert.deepEqual(report.inference, { ...input.inference, state: 'unresolved-translation-ambiguity' });
});

test('F-3e04 b1ee0057 consolidated: unresolved wording stays bound to the exact edition pair', () => {
  const input = editions();
  const report = recordHeldTranslation(input);
  assert.deepEqual([report.original.editionId, report.original.locator, report.translation.editionId, report.translation.locator],
    ['notebook-first', 'entry 3, line 2', 'notebook-translation', 'p. 14, line 6']);
  assert.equal(report.inference.state, 'unresolved-translation-ambiguity');
  assert.throws(() => recordHeldTranslation({ ...input, translation: { ...input.translation, locator: '' } }), /Invalid held audit input/);
  assert.throws(() => recordHeldTranslation({ ...input, inference: { ...input.inference, translationEditionId: 'alternate' } }), /Invalid held audit input/);
  assert.equal(recordHeldTranslation({ ...input, inference: { ...input.inference, ambiguousWording: false } }).inference.state, 'not-assessed');
});

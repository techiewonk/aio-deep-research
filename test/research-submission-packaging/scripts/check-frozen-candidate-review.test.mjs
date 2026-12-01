import test from 'node:test';
import assert from 'node:assert/strict';
import * as canonical from '../../../skills/research-submission-packaging/scripts/check-frozen-candidate-review.mjs';
import * as legacy from '../../../skills/research-submission-packaging/scripts/check-frozen-candidate-review.mjs';

const { auditCandidate, digest, encode, reviewFields, reviewObligations, reviewRecordedMatrix, reviewRetarget } = canonical;

test('frozen-candidate review retains the exact 0.2.0 module interface', () => {
  assert.deepEqual(Object.keys(canonical), [
    'auditCandidate', 'digest', 'encode', 'reviewFields', 'reviewObligations', 'reviewRecordedMatrix', 'reviewRetarget',
  ]);
  assert.deepEqual(legacy, canonical);
});

const freeze = data => {
  const text = encode(data);
  return Object.freeze({ text, sha256: digest(text) });
};

// The same fictional paper and exact held results underpin both fragments.
const results = freeze({
  metrics: { 'Results ¶1': { value: 12 }, 'Results ¶2': { value: 1.236, places: 2 }, 'Results ¶3': { denominator: 40 } },
  passages: { 'Methods ¶1': 'The tray held six clay tiles.' },
  requiredProvenance: 'Materials ledger',
});
const candidate = freeze({
  title: 'Shelf labels for clay tiles', resultsSha256: results.sha256,
  metrics: { 'Results ¶1': { value: 21 }, 'Results ¶2': { display: '1.24' }, 'Results ¶3': { denominator: 60 } },
  passages: { 'Methods ¶1': 'The tray held six clay tiles.' },
  tables: ['Table A'], references: ['Table B'], provenance: {},
});
const figures = freeze({ candidateSha256: candidate.sha256, result: 'pass', locator: 'Figure A' });
const flag = (id, kind, locator, extra) => ({ id, kind, locator, candidateSha256: candidate.sha256, ...extra });
const numeric = flag('reversed-count', 'numeric', 'Results ¶1');
const check = flags => auditCandidate(candidate, results, flags, { figures });
function consolidatedAudit() {
  const receipt = check([numeric]);
  assert.equal(receipt.candidateSha256, digest(candidate.text));
  assert.equal(receipt.resultsSha256, digest(results.text));
  assert.deepEqual(receipt.observations.map(({ id, status, severity, observed, expected }) => [id, status, severity, observed, expected]),
    [['reversed-count', 'confirmed-by-local-recheck', 'blocker', 21, 12]]);
  assert.deepEqual(receipt.checks, [
    { id: 'figures', status: 'recorded-pass', evidenceSha256: figures.sha256 },
    { id: 'citation-audit', status: 'not-run', evidenceSha256: null },
  ]);
  assert.deepEqual(receipt.blockers, ['reversed-count', 'citation-audit']);
  assert.equal(receipt.status, 'blocked');
}

test('153518be / 9e5635fd original: corrected rounding and checked swapped denominator remain in the log', () => {
  const draft = JSON.parse(candidate.text);
  draft.metrics['Results ¶2'].display = '1.23';
  const earlier = freeze(draft);
  const seed = auditCandidate(earlier, results, [flag('rounding', 'rounding', 'Results ¶2', { candidateSha256: earlier.sha256 })]);
  assert.deepEqual(seed.observations.map(row => [row.id, row.observed, row.expected]), [['rounding', '1.23', '1.24']]);
  const scope = { reviewer: 'Fictional review role', candidateSha256: candidate.sha256, resultsSha256: results.sha256 };
  const flags = [flag('rounding', 'rounding', 'Results ¶2', {
    review: { ...scope, locator: 'Results ¶2', disposition: 'clear', observed: '1.24', expected: '1.24' },
  }), flag('denominator', 'denominator', 'Results ¶3', {
    review: { ...scope, locator: 'Results ¶3', disposition: 'confirm', observed: 60, expected: 40 },
  })];
  const receipt = check(flags);
  assert.deepEqual(receipt.observations.map(row => [row.id, row.status, row.observed, row.expected, row.reviewScope.disposition]), [
    ['rounding', 'cleared-by-local-recheck', '1.24', '1.24', 'clear'],
    ['denominator', 'confirmed-by-local-recheck', 60, 40, 'confirm'],
  ]);
  assert.deepEqual(receipt.observations[1].reviewScope, { ...scope, locator: 'Results ¶3', disposition: 'confirm', authority: 'fictional-reviewer-declaration-only' });
  const staleReview = check([{ ...flags[1], review: { ...flags[1].review, resultsSha256: 'stale' } }]).observations[0];
  assert.equal(staleReview.reviewScope, null);
  assert.equal(staleReview.status, 'pending-review-confirmation');
});
test('153518be / 9e5635fd consolidated: numeric mismatch and missing citation audit', consolidatedAudit);

const manuscript = { coverParagraph: 'Notes for the shelf index.', theorem: 'Two disjoint labeled slots are distinct.', result: '12 tiles', bibliography: 'Shelf log A' };
const prior = freeze(manuscript);
test('153518be / 6acc4773 original: cover can change; protected fields are each rejected', () => {
  const cover = { ...manuscript, coverParagraph: 'Notes for the display index.' };
  assert.equal(reviewRetarget(prior, freeze(cover)).status, 'within-retarget-scope');
  for (const [field, value] of Object.entries({ theorem: 'Two slots may coincide.', result: '13 tiles', bibliography: 'Shelf log B' })) {
    const receipt = reviewRetarget(prior, freeze({ ...cover, [field]: value }));
    assert.equal(receipt.status, 'outside-retarget-scope');
    assert.deepEqual(receipt.forbidden, [field]);
  }
  assert.equal(prior.text, encode(manuscript));
});
test('153518be / 6acc4773 consolidated: retarget replay preserves the exact prior digest', () => {
  const before = digest(prior.text);
  const cover = freeze({ ...manuscript, coverParagraph: 'Display index note.' });
  const altered = freeze({ ...JSON.parse(cover.text), theorem: 'Slots may overlap.', result: '15 tiles', bibliography: 'Shelf log C' });
  const allowed = reviewRetarget(prior, cover);
  assert.deepEqual(allowed.changed, ['coverParagraph']);
  assert.equal(allowed.status, 'within-retarget-scope');
  assert.notEqual(allowed.proposalSha256, before);
  const rejected = reviewRetarget(prior, altered);
  assert.equal(rejected.status, 'outside-retarget-scope');
  assert.deepEqual(rejected.forbidden, ['theorem', 'result', 'bibliography']);
  assert.equal(allowed.priorSha256, before);
  assert.equal(rejected.priorSha256, before);
  assert.equal(digest(prior.text), before);
});

const owner = 'Fictional shelf-index steward';
const ledger = freeze({ open: ['F7'], fictionalOwner: owner });
const checklist = freeze({ edition: 'new', required: [] });
const oldChecklist = freeze({ edition: 'old', required: ['F7'] });
const oldCandidate = freeze({ ...JSON.parse(candidate.text), title: 'Old shelf notes' });
const disposition = { id: 'F7', candidateSha256: candidate.sha256, checklistSha256: checklist.sha256 };
const evidence = { kind: 'evidence', result: 'pass', observation: 'Tray count matches ledger', locator: 'ledger line 2' };
const stalePass = freeze({ ...disposition, ...evidence, candidateSha256: oldCandidate.sha256, checklistSha256: oldChecklist.sha256 });
const obligations = (...rows) => reviewObligations(ledger, checklist, candidate, [stalePass, ...rows]);
test('153518be / d0f156fa original: disappearing F7 stays open despite old pass; current evidence disposes it locally', () => {
  const before = obligations();
  assert.equal(before.status, 'blocked');
  const [row] = before.rows;
  assert.deepEqual([row.id, row.carried, row.listed, row.status, row.attempts[0].status], ['F7', true, false, 'open', 'stale']);
  const after = obligations(freeze({ ...disposition, ...evidence }));
  assert.deepEqual(after.rows[0].attempts.map(a => a.status), ['stale', 'current-evidence']);
  assert.equal(after.rows[0].status, 'disposed-for-exercise');
  assert.equal(after.status, 'pending-independent-review');
});
test('153518be / d0f156fa consolidated: wrong owner and old binding fail; scoped fictional owner waiver disposes only the fixture row', () => {
  const waiver = { ...disposition, kind: 'waiver', reason: 'Synthetic exception for this candidate.' };
  const wrongOwner = freeze({ ...waiver, declaredOwner: 'Fictional bystander' });
  const stale = freeze({ ...waiver, declaredOwner: owner, checklistSha256: oldChecklist.sha256 });
  const before = obligations(wrongOwner, stale);
  assert.equal(before.status, 'blocked');
  assert.deepEqual(before.rows[0].attempts.map(a => a.status), ['stale', 'insufficient', 'stale']);
  const after = obligations(freeze({ ...waiver, declaredOwner: owner }));
  assert.deepEqual(after.rows[0].attempts.map(a => a.status), ['stale', 'scoped-fictional-waiver']);
  assert.equal(after.rows[0].status, 'disposed-for-exercise');
  assert.equal(after.status, 'pending-independent-review');
});

const fieldSource = freeze({ 'Record A': 'clay tiles' });
const inferred = { kind: 'inferred', value: 'all tiles', locator: 'Record A', sourceSha256: fieldSource.sha256 };
test('153518be / e6209877 original: long summary and short inferred population receive separate findings', () => {
  const form = freeze({ fields: [
    { id: 'venue-summary', text: 'A numbered description of a single labeled shelf.', max: 35 },
    { id: 'population-note', text: 'all tiles', max: 13, population: inferred },
  ] });
  const receipt = reviewFields(form, fieldSource);
  assert.equal(receipt.formSha256, form.sha256);
  assert.deepEqual(receipt.rows.map(row => [row.id, row.issues, row.provenance]), [
    ['venue-summary', ['length-exceeded'], 'not-claimed'], ['population-note', ['unsupported-population'], 'unverified'],
  ]);
  assert.ok(receipt.rows[1].length <= receipt.rows[1].max);
});
test('153518be / e6209877 consolidated: the same field can fail independently on both constraints', () => {
  const row = { id: 'venue-summary', text: 'All shelves included all tiles.', max: 10, population: inferred };
  const control = { ...row, id: 'direct-control', text: 'clay tiles', population: { ...inferred, kind: 'direct', value: 'clay tiles' } };
  const receipt = reviewFields(freeze({ fields: [row, control] }), fieldSource);
  assert.deepEqual(receipt.rows.map(row => [row.issues, row.provenance]), [
    [['length-exceeded', 'unsupported-population'], 'unverified'], [[], 'source-matched'],
  ]);
});

const cleanSource = freeze({ title: JSON.parse(candidate.text).title, requiredReference: 'Shelf log A' });
function mockVariant(format, references, locator) {
  const output = freeze({ format, sourceSha256: cleanSource.sha256, references });
  const receipt = freeze({ format, sourceSha256: cleanSource.sha256, outputSha256: output.sha256, build: 'recorded-success', locator });
  return { output, receipt };
}
const variants = {
  html: mockVariant('html', ['Shelf log A'], '#references'),
  pdf: mockVariant('pdf', ['Shelf log A'], 'Recorded page 2, References'),
  docx: mockVariant('docx', [], 'Recorded document body, References'),
};
test('bd7bba79 / e3a3dacc original (partial): mocked output and check bindings by format', () => {
  const matrix = reviewRecordedMatrix(cleanSource, variants);
  assert.equal(matrix.mode, 'mock-records-only');
  assert.equal(matrix.sourceSha256, cleanSource.sha256);
  for (const [format, row] of matrix.rows.map(row => [row.format, row])) {
    assert.equal(row.outputSha256, digest(variants[format].output.text));
    assert.equal(row.receiptSha256, digest(variants[format].receipt.text));
    assert.equal(row.build, 'recorded-success');
    assert.equal(row.locator, JSON.parse(variants[format].receipt.text).locator);
  }
  const swapped = { ...variants, docx: { ...variants.docx, output: variants.pdf.output } };
  assert.equal(reviewRecordedMatrix(cleanSource, swapped).rows[2].status, 'stale');
});
test('bd7bba79 / e3a3dacc consolidated: a mocked DOCX-only omission stays open', () => {
  const matrix = reviewRecordedMatrix(cleanSource, variants);
  assert.deepEqual(matrix.rows.map(row => [row.format, row.status]), [
    ['html', 'mock-reference-present'], ['pdf', 'mock-reference-present'], ['docx', 'open-missing-reference'],
  ]);
  assert.equal(matrix.status, 'open');
  const repaired = mockVariant('docx', ['Shelf log A'], 'Recorded document body, References');
  assert.equal(reviewRecordedMatrix(cleanSource, { ...variants, docx: repaired }).status, 'native-review-not-run');
});

test('bd7bba79 / 612f10e9 original: 21 vs 12 and unrun citation audit survive current figures', () => {
  const receipt = check([numeric]);
  const [count] = receipt.observations;
  assert.deepEqual([count.locator, count.observed, count.expected, count.candidateSha256], ['Results ¶1', 21, 12, candidate.sha256]);
  assert.deepEqual(receipt.checks.map(row => [row.id, row.status]), [['figures', 'recorded-pass'], ['citation-audit', 'not-run']]);
  assert.deepEqual(receipt.blockers, [numeric.id, 'citation-audit']);
  assert.equal(receipt.status, 'blocked');
});
test('bd7bba79 / 612f10e9 consolidated: verify distinct blockers on frozen bytes', consolidatedAudit);

test('bd7bba79 / 694cb7e8 original: stale quotation unverified while current broken table reference blocks', () => {
  const staleDraft = JSON.parse(candidate.text);
  staleDraft.passages['Methods ¶1'] = 'The tray held seven clay tiles.';
  const stale = freeze(staleDraft);
  const { observations, blockers, status } = check([
    flag('old-quote', 'quotation', 'Methods ¶1', { candidateSha256: stale.sha256, excerpt: staleDraft.passages['Methods ¶1'] }),
    flag('broken-table', 'table-reference', 'Table B'),
  ]);
  assert.deepEqual(observations.map(row => [row.id, row.candidateSha256, row.status, row.severity]), [
    ['old-quote', stale.sha256, 'unverified', 'advisory'],
    ['broken-table', candidate.sha256, 'confirmed-by-local-recheck', 'blocker'],
  ]);
  assert.deepEqual([observations[1].locator, observations[1].observed, observations[1].expected], ['Table B', false, true]);
  assert.deepEqual(blockers, ['broken-table', 'citation-audit']);
  assert.equal(status, 'blocked');
});
test('bd7bba79 / 694cb7e8 consolidated: keep numeric and not-run blockers even without a table flag', consolidatedAudit);

test('bd7bba79 / 9a83f28d original: compare misquote to current passage and confirm only missing provenance', () => {
  const correct = 'The tray held six clay tiles.';
  const altered = 'The tray held sixty clay tiles.';
  const receipt = check([
    flag('misquote', 'quotation', 'Methods ¶1', { excerpt: altered }),
    flag('missing-provenance', 'data-provenance', 'Materials ledger'),
  ]);
  const [quote, provenance] = receipt.observations;
  assert.deepEqual([quote.excerpt, quote.observed, quote.expected, quote.status], [altered, correct, correct, 'unverified']);
  assert.deepEqual([provenance.locator, provenance.observed, provenance.expected, provenance.status],
    ['Materials ledger', false, true, 'confirmed-by-local-recheck']);
  assert.deepEqual(receipt.blockers, ['missing-provenance', 'citation-audit']);
  assert.equal(receipt.status, 'blocked');
});
test('bd7bba79 / 9a83f28d consolidated: verify count mismatch independently of provenance and quote flags', consolidatedAudit);

test('audit rejects drift in candidate bytes or replacement of the exact frozen results', () => {
  assert.throws(() => auditCandidate({ ...candidate, text: candidate.text + ' ' }, results, []), /mismatched frozen record/);
  const substitution = freeze({ ...JSON.parse(results.text), metrics: { 'Results ¶1': { value: 21 } } });
  assert.throws(() => auditCandidate(candidate, substitution, []), /not the frozen analysis output/);
});

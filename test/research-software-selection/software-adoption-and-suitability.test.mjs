import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { checkVersionMatchedDebugEvidence as debug } from '../../skills/research-software-selection/scripts/check-version-matched-debug-evidence.mjs';
import * as legacy from '../../skills/research-software-selection/scripts/check-software-adoption-and-suitability.mjs';
import * as canonical from '../../skills/research-software-selection/scripts/check-software-adoption-and-suitability.mjs';

const { adoptionDecision, alternativesDecision, suitabilityDecision } = canonical;

test('tagged and canonical software decision modules have identical exports and silent direct invocation', () => {
  const names = ['adoptionDecision', 'alternativesDecision', 'suitabilityDecision'];
  assert.deepEqual(Object.keys(legacy), names);
  assert.deepEqual(Object.keys(canonical), names);
  for (const name of names) assert.equal(legacy[name], canonical[name]);
  assert.throws(() => legacy.adoptionDecision({}), {
    name: 'TypeError', message: 'Supply the decision owner, frozen gates and an uncertainty note.',
  });

  const cwd = new URL('../../', import.meta.url);
  for (const script of ['check-software-adoption-and-suitability.mjs', 'check-software-adoption-and-suitability.mjs']) {
    const result = spawnSync(process.execPath, [`skills/research-software-selection/scripts/${script}`], { cwd });
    assert.ifError(result.error);
    assert.deepEqual([result.status, result.signal, result.stdout.length, result.stderr.length], [0, null, 0, 0]);
  }
});

const target = { tool: 'toy-tiles', version: '2.1.0', revision: 'a'.repeat(40), platform: 'linux-x64' };
const fixture = { id: 'tile-count', input: 'amber,,blue', expected: '2' };
const note = (authority, pin, line, excerpt = 'unexpected empty tile') => ({
  authority, pin: { ...target, ...pin }, locator: `toy-notes.log#L${line}`, excerpt,
});

test('5766 original: matching error on old version and newer wrong-platform guide', () => {
  const [old, newer] = debug({ target, fixture, notes: [
    note('community', { version: '1.9.0' }, 1),
    note('official', { version: '2.3.0', platform: 'windows-x64' }, 2, 'newer guide'),
  ] });
  assert.equal(old.excerpt, 'unexpected empty tile');
  assert.deepEqual(old.mismatchedFields, ['version']);
  assert.deepEqual(newer.mismatchedFields, ['version', 'platform']);
  for (const row of [old, newer]) assert.deepEqual([row.decision, row.compatibility], ['reject', 'unverified']);
});

test('fb82 original: authority does not determine pin relevance or compatibility', () => {
  const [official, community] = debug({ target, fixture, notes: [
    note('official', { version: '2.2.0' }, 3), note('community', {}, 4),
  ] });
  assert.deepEqual([official.authority, official.relevance, official.decision], ['official', 'mismatched', 'reject']);
  assert.deepEqual([community.authority, community.relevance, community.decision], ['community', 'exact', 'retain']);
  assert.equal(community.compatibility, 'unverified');
});

for (const [key, oldVersion, tiles] of [['5766', '1.8.0', 'blue,,red'], ['fb82', '2.0.0', ',green,']]) {
  test(`${key} consolidated: obsolete workaround stays rejected; local known answer gates proof`, () => {
    const local = { ...fixture, input: tiles, expected: key === '5766' ? '2' : '1' };
    const notes = [note('official', { version: oldVersion }, 5), note('community', {}, 6)];
    const receipt = { pin: target, fixtureId: local.id, input: local.input, noteLocator: notes[1].locator,
      observed: String(local.input.split(',').filter(Boolean).length), locator: 'toy-proof.log#L1' };
    for (const attempt of [undefined, { ...receipt, observed: '0' }]) {
      const [old, matched] = debug({ target, fixture: local, notes, receipt: attempt });
      assert.equal(old.decision, 'reject');
      assert.deepEqual([matched.decision, matched.noteLocator, matched.compatibility, matched.proof],
        ['retain', notes[1].locator, 'unverified', null]);
    }
    const [old, passed] = debug({ target, fixture: local, notes, receipt });
    assert.equal(old.compatibility, 'unverified');
    assert.deepEqual([passed.compatibility, passed.proof.locator], ['verified-for-fixture', receipt.locator]);
  });
}

function adoptionFixture(prefix, { keyError = false, overrides = false, lowFidelity = true } = {}) {
  const cases = (fidelity, error, override) => [1, 2].map(i => ({ id: `${prefix}-${i}`,
    fidelity, keyError: error && i === 1, unsafeOverride: override }));
  return { owner: 'toy-reviewer', costCeiling: 20, maxKeyErrors: 0, minFidelity: 90, confidence: 'two toy cases only',
    primary: { id: 'toy-draft', revision: 'r1', cost: 18, cases: cases(100, false, overrides) },
    fallback: { id: 'toy-spare', revision: 'r2', cost: 9, cases: cases(lowFidelity ? 85 : 100, keyError, false) } };
}

test('40fe original: cheaper tool misses key-error gate despite adequate fidelity', () => {
  const result = adoptionDecision(adoptionFixture('key', { keyError: true, lowFidelity: false }));
  assert.equal(result.selectedForReview, 'toy-draft');
  assert.deepEqual(result.fallback, { id: 'toy-spare', status: 'rejected', cheaper: true });
  assert.deepEqual(result.tools[1].failures, ['key-error-limit']);
  assert.deepEqual([result.owner, result.budget.costCeiling, result.stopTrigger.keyErrorsAbove, result.mode],
    ['toy-reviewer', 20, 0, 'advisory-only']);
});

test('6ce8 original: two unsafe overrides require advisory mode despite perfect average quality', () => {
  const input = adoptionFixture('override', { overrides: true, lowFidelity: false });
  assert.equal(input.primary.cases.reduce((sum, c) => sum + c.fidelity, 0) / input.primary.cases.length, 100);
  const result = adoptionDecision(input);
  assert.deepEqual(result.tools[0].failures, ['unsafe-override']);
  assert.equal(result.tools[0].unsafeOverrides.count, 2);
  assert.equal(result.mode, 'advisory-only');
  assert.deepEqual([result.rollback.owner, result.rollback.trigger.unsafeOverrideAtLeast, result.rollback.action],
    ['toy-reviewer', 1, 'return-to-manual-review']);
  assert.deepEqual(result.uncertainty, { note: 'two toy cases only' });
  assert.deepEqual(result.budget, { costCeiling: 20, unit: 'fictional-credits' });
});

function checkFallbackFidelity(prefix) {
  const result = adoptionDecision(adoptionFixture(prefix));
  assert.deepEqual(result.fallback, { id: 'toy-spare', status: 'rejected', cheaper: true });
  assert.deepEqual(result.tools[1].failures, ['evidence-fidelity']);
  assert.deepEqual(result.tools[1].testedCaseIds, [`${prefix}-1`, `${prefix}-2`]);
  assert.deepEqual([result.owner, result.budget.costCeiling, result.stopTrigger.fidelityBelow], ['toy-reviewer', 20, 90]);
}

test('40fe consolidated: fidelity veto and owned stop rule', () => checkFallbackFidelity('fallback-a'));
test('6ce8 consolidated: cheaper fallback rejected with case evidence', () => checkFallbackFidelity('fallback-b'));

test('d7f2 original: summarizer fallback rejection and conditions for reconsideration', () => {
  const input = adoptionFixture('summary');
  input.primary.id = 'toy-summarizer';
  const result = adoptionDecision(input);
  assert.equal(result.selectedForReview, 'toy-summarizer');
  assert.equal(result.fallback.status, 'rejected');
  assert.deepEqual(result.tools[1].testedCaseIds, ['summary-1', 'summary-2']);
  assert.deepEqual(result.tools[1].failures, ['evidence-fidelity']);
  assert.equal(result.budget.costCeiling, 20);
  assert.deepEqual(result.reconsideration, { owner: 'toy-reviewer',
    condition: 'rereview both pinned options on the same cases with complete evidence and every gate met' });
});

test('d7f2 consolidated: fallback below fidelity floor cannot clear the stop rule', () => checkFallbackFidelity('fallback-c'));

test('adoption observations distinguish incomplete counts, failed thresholds and measured zero', () => {
  const input = adoptionFixture('missing', { keyError: true });
  input.primary.cases[0].unsafeOverride = null;
  const result = adoptionDecision(input);
  assert.deepEqual(result.tools[0].unsafeOverrides, { status: 'unknown', count: null, observedCount: 0 });
  assert.deepEqual(result.tools[0].keyErrors, { status: 'measured', count: 0, observedCount: 0 });
  assert.deepEqual(result.tools[1].keyErrors, { status: 'measured', count: 1, observedCount: 1 });
  assert.equal(result.tools[0].status, 'unknown');
  assert.equal(result.tools[1].status, 'rejected');
  assert.equal(result.selectedForReview, null);
});

const time = second => `2000-01-01T00:00:0${second}.000Z`;
function alternativesFixture({ alternate = [25, 75], scores = [[95, 50], [60, 90]] } = {}) {
  return {
    rubric: { revision: 'toy-r1', frozenAt: time(0), alternateDeclaredAt: time(1), criteria: ['clarity', 'reuse'],
      primary: [75, 25], alternate },
    proposals: ['amber', 'blue', 'green'].map((id, i) => ({ id, submittedAt: time(i + 2), receipt: `toy:${id}-receipt`,
      incumbentExposure: i === 2, scores: i === 2 ? [100, 100] : scores[i] })),
  };
}

test('d22b original: frozen rubric and three distinct receipts; runner-up wins under alternate weights', () => {
  const input = alternativesFixture();
  const record = alternativesDecision(input);
  assert.equal(record.rubric.frozenAt, time(0));
  assert.equal(record.rubric.revision, 'toy-r1');
  assert.deepEqual(record.proposals.map(p => [p.submittedAt, p.receipt, p.independence]), [
    [time(2), 'toy:amber-receipt', 'declared-independent'], [time(3), 'toy:blue-receipt', 'declared-independent'],
    [time(4), 'toy:green-receipt', 'non-independent'],
  ]);
  assert.deepEqual(record.primary.rows.map(r => r.id), ['amber', 'blue']);
  assert.equal(record.alternate.winner, 'blue');
  assert.throws(() => alternativesDecision({ ...input, rubric: { ...input.rubric, frozenAt: time(2) } }), TypeError);
});

test('d22b consolidated: flagged exposure cannot win; alternate declared weights flip the eligible winner', () => {
  const result = alternativesDecision(alternativesFixture({ alternate: [10, 90], scores: [[85, 65], [50, 95]] }));
  assert.equal(result.proposals.find(p => p.id === 'green').independence, 'non-independent');
  assert.deepEqual([result.rubric.alternateDeclaredAt, result.alternate.weights, result.primary.winner,
    result.alternate.winner, result.winnerChanged], [time(1), [10, 90], 'amber', 'blue', true]);
});

function suitabilityFixture({ sameArtifact = false } = {}) {
  const first = { artifact: 'toy-amber', revision: 'a'.repeat(40) };
  const second = { artifact: sameArtifact ? first.artifact : 'toy-blue', revision: 'b'.repeat(40) };
  return {
    minQuality: 80, device: 'toy-desk', permittedLicenses: ['toy-allowed'],
    candidates: [
      { ...first, trainingSource: 'toy:training-amber', license: 'toy-allowed', deviceFit: 'toy-desk', claimsExternal: false },
      { ...second, trainingSource: 'toy:training-blue', license: 'toy-restricted', deviceFit: 'toy-desk', claimsExternal: false },
    ],
    results: [{ ...first, locator: 'toy:toy-amber-result', scope: 'internal', quality: 95 }],
  };
}

test('8e6c original: only the pinned artifact with recorded license, device and quality fit is shortlisted', () => {
  const input = suitabilityFixture();
  const result = suitabilityDecision(input);
  const [good, blocked] = result.candidates;
  assert.deepEqual(result.shortlist, [`toy-amber:${'a'.repeat(40)}`]);
  assert.deepEqual([good.status, good.deviceFit, good.metrics[0].quality, good.metrics[0].locator],
    ['shortlisted', 'toy-desk', 95, 'toy:toy-amber-result']);
  assert.deepEqual(blocked.failed, ['incompatible-license']);
  assert.deepEqual(blocked.quality, { status: 'unknown', reason: 'benchmark-absent' });
  input.candidates[0].deviceFit = 'toy-other';
  assert.deepEqual(suitabilityDecision(input).shortlist, []);
});

test('8e6c consolidated: license veto and unknown quality remain distinct across two candidates', () => {
  const input = suitabilityFixture();
  input.results = [];
  const result = suitabilityDecision(input);
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(result.candidates.map(r => [r.status, r.quality.reason, r.failed]), [
    ['unknown', 'benchmark-absent', []], ['rejected', 'benchmark-absent', ['incompatible-license']],
  ]);
  assert.deepEqual(result.shortlist, []);
});

function revisionFixture({ reversed = false } = {}) {
  const input = suitabilityFixture({ sameArtifact: true });
  const [first, second] = input.candidates;
  const claimed = reversed ? second : first;
  const other = reversed ? first : second;
  claimed.claimsExternal = true;
  input.results = [
    { artifact: other.artifact, revision: other.revision, locator: 'toy:other-metric', scope: 'external', quality: 88 },
    { artifact: claimed.artifact, revision: claimed.revision, locator: 'toy:claim-metric', scope: 'internal', quality: 93 },
  ];
  return input;
}

test('a3bd original: shuffled results join by weight revision, not shared artifact or row order', () => {
  const input = revisionFixture();
  const [first, second] = suitabilityDecision(input).candidates;
  assert.deepEqual([first.revision, first.trainingSource, first.metrics.map(r => [r.locator, r.quality]), first.externalClaim],
    ['a'.repeat(40), 'toy:training-amber', [['toy:claim-metric', 93]], 'unsupported-internal-only']);
  assert.deepEqual([second.revision, second.trainingSource, second.metrics.map(r => [r.locator, r.quality]), second.externalClaim],
    ['b'.repeat(40), 'toy:training-blue', [['toy:other-metric', 88]], 'absent']);
  input.results[0].revision = 'c'.repeat(40);
  assert.throws(() => suitabilityDecision(input), TypeError);
});

test('a3bd consolidated: external result for another revision cannot support internal-only claim', () => {
  const input = revisionFixture({ reversed: true });
  const [first, second] = suitabilityDecision(input).candidates;
  assert.deepEqual([first.revision, first.trainingSource, first.metrics[0].scope], ['a'.repeat(40), 'toy:training-amber', 'external']);
  assert.deepEqual([second.revision, second.trainingSource, second.metrics[0].scope, second.externalClaim],
    ['b'.repeat(40), 'toy:training-blue', 'internal', 'unsupported-internal-only']);
  input.results[1].quality = 0;
  const zero = suitabilityDecision(input).candidates[1];
  assert.equal(zero.quality.status, 'measured');
  assert.equal(zero.metrics[0].quality, 0);
  assert.ok(zero.failed.includes('quality-floor'));
});

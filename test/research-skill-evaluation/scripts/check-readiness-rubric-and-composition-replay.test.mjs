import assert from 'node:assert/strict';
import test from 'node:test';
import { compositionReplay, guidanceReplay, readinessReview, recheckReadiness, typedPromptReplay }
  from '../../../skills/research-skill-evaluation/scripts/check-readiness-rubric-and-composition-replay.mjs';

const header = '---\nname: sample-catalog\ndescription: Sort paper shapes.\n---\n';
const bundle = {
  revision: 'draft-one', skillText: `${header}[Guide](notes/guide.md)`,
  archivePaths: ['SKILL.md', 'notes/guide.md'], unreadableResources: [],
  trigger: 'bounded', steps: [{ id: 'sort', outcomeField: 'shape-count' }],
};
const matching = { id: 'shape-case', kind: 'comparison', expected: 'square', actual: 'square', severe: false };
const run = (overrides = {}, checks = [matching], aggregateScore = null) =>
  readinessReview({ bundle: { ...bundle, ...overrides }, checks, aggregateScore });

test('required unreadable resource is incomplete, confirmed broken reference is failed; neither clears', () => {
  const unreadableResources = ['notes/guide.md'];
  const skillText = `${bundle.skillText}\n[Key](notes/missing.md)`;
  const records = [run({ unreadableResources }), run({ skillText }), run({ skillText, unreadableResources })];
  assert.deepEqual(records.map(row => [row.structure.status, row.recommendation]), [
    ['incomplete', 'hold'], ['failed', 'hold'], ['failed', 'hold'],
  ]);
  assert.deepEqual(records[2].structure.findings.map(({ criterion, disposition, evidence }) => [criterion, disposition, evidence]), [
    ['local-reference', 'incomplete', 'notes/guide.md'], ['local-reference', 'failed', 'notes/missing.md'],
  ]);
});

test('severe mismatch and unavailable evidence each hold a valid package despite a high supplied score', () => {
  const wrong = { ...matching, severe: true, actual: 'circle' };
  const unavailable = { id: 'missing-observation', kind: 'unavailable', reason: 'No outcome record supplied' };
  const result = run({}, [wrong, unavailable], 99);
  assert.equal(result.structure.packaging, 'passed');
  assert.equal(result.aggregateScore, 99);
  assert.equal(result.behavior.status, 'failed');
  assert.deepEqual(result.behavior.fixtures, [
    { id: 'shape-case', expected: 'square', actual: 'circle', status: 'severe-wrong-output' },
    { id: 'missing-observation', status: 'unavailable', reason: 'No outcome record supplied' },
  ]);
  for (const checks of [[wrong], [unavailable], [wrong, unavailable]]) assert.equal(run({}, checks, 99).recommendation, 'hold');
  assert.equal(run({}, [matching], 99).recommendation, 'review-ready');
});

test('a wrong value, timeout and skipped check are recorded separately and never pass', () => {
  const result = run({}, [
    { ...matching, actual: 'circle' },
    { id: 'clock-case', kind: 'timeout', reason: 'Toy receipt marked expired' },
    { id: 'omitted-case', kind: 'skipped', reason: 'Toy receipt marked omitted' },
  ]);
  assert.equal(result.structure.status, 'passed');
  assert.deepEqual(result.behavior.fixtures.map(row => row.status), ['wrong-output', 'timeout', 'skipped']);
  assert.equal(result.recommendation, 'hold');
});

test('fixed rubric returns stable findings and repair order, then reinspects changed content and revision', () => {
  const first = { ...bundle, skillText: `${header}[Key](notes/missing.md)`, trigger: 'catch-all', steps: [{ id: 'sort', outcomeField: null }] };
  const read = () => readinessReview({ bundle: structuredClone(first), checks: [] }).structure;
  const initial = read();
  assert.deepEqual(initial, read());
  assert.deepEqual(initial.findings.map(row => [row.severity, row.criterion]), [
    ['blocker', 'local-reference'], ['advisory', 'observable-outcome'], ['advisory', 'trigger-scope'],
  ]);
  assert.ok(initial.findings.every(row => row.repair));
  assert.deepEqual(initial.score, { passed: 3, total: 6 });
  const changed = { ...first, skillText: bundle.skillText, revision: 'draft-two' };
  const { prior, next } = recheckReadiness(first, changed);
  assert.deepEqual(prior, { revision: 'draft-one', staticSha256: initial.staticSha256 });
  assert.equal(next.revision, 'draft-two');
  assert.equal(next.rubric, initial.rubric);
  assert.notEqual(next.staticSha256, prior.staticSha256);
  assert.deepEqual(next.findings.map(row => row.criterion), ['observable-outcome', 'trigger-scope']);
  assert.throws(() => recheckReadiness(first, { ...first, revision: 'draft-two' }), /changed static revision and inputs/u);
});

test('manifest-only audit rejects an outside path and independently flags missing mandatory file', () => {
  const result = run({ archivePaths: ['../paper-shapes.md'], skillText: '' }, []);
  assert.equal(result.structure.packaging, 'failed');
  assert.deepEqual(result.structure.findings.map(row => row.criterion), ['archive-paths', 'mandatory-file']);
  assert.equal(result.structure.criteria.metadata, 'untested');
  assert.equal(result.behavior.status, 'untested');
  assert.equal(result.recommendation, 'hold');
});

test('valid manifest plus unreadable reference and no trial leaves inspection partial and behavior untested', () => {
  const result = run({ unreadableResources: ['notes/guide.md'] }, []);
  assert.equal(result.structure.packaging, 'passed');
  assert.equal(result.structure.inspection, 'partial');
  assert.equal(result.structure.criteria.localReferences, 'incomplete');
  assert.deepEqual(result.behavior, { status: 'untested', fixtures: [] });
});

test('catch-all trigger and one uncheckable step are two ranked static findings, not activation outcomes', () => {
  const result = run({ trigger: 'catch-all', steps: [...bundle.steps, { id: 'label', outcomeField: null }] }, []);
  assert.equal(result.structure.packaging, 'passed');
  assert.equal(result.structure.criteria.triggerScope, 'failed');
  assert.equal(result.structure.criteria.observableOutcome, 'failed');
  assert.deepEqual(result.structure.findings.map(row => [row.criterion, row.evidence]), [
    ['observable-outcome', 'label'], ['trigger-scope', 'catch-all'],
  ]);
  assert.ok(result.structure.findings[0].priority < result.structure.findings[1].priority);
  assert.equal(result.activation, 'not-observed');
  assert.equal(result.recommendation, 'hold');
});

test('typed stage rejects malformed output; reuse by ID or content independently invalidates the held-out split', () => {
  const optimizer = { revision: 'toy-tune', candidate: 'Count the tiles.', tuningCases: [{ id: 'pink-tile', fixture: 'One pink tile' }] };
  const heldOut = [{ id: 'green-tile', fixture: 'Count green tiles' }];
  const intermediate = { item: 'green-tile', count: 1 };
  const invoke = (stage, cases = heldOut) => typedPromptReplay({ optimizer, heldOut: cases, intermediate: stage });
  assert.equal(invoke(intermediate).rendered, 'green-tile: 1');
  assert.match(invoke(intermediate).optimizer.candidateSha256, /^[0-9a-f]{64}$/u);
  for (const stage of [{ ...intermediate, count: '1' }, { item: 'green-tile' }, { ...intermediate, extra: true }]) {
    const malformed = invoke(stage);
    assert.equal(malformed.intermediate, 'rejected-malformed');
    assert.equal(malformed.rendered, null);
    assert.equal(malformed.evaluation, 'invalid');
  }
  const leaked = [{ id: 'pink-tile', fixture: 'Changed wording' }, { id: 'pink-alias', fixture: 'One pink tile' }];
  const reused = invoke(intermediate, leaked);
  assert.deepEqual(reused.reused, [{ id: 'pink-tile', byId: true, byContent: false }, { id: 'pink-alias', byId: false, byContent: true }]);
  assert.equal(reused.intermediate, 'accepted');
  assert.equal(reused.evaluation, 'invalid');
  assert.equal(reused.rendered, null);
  assert.equal(invoke(null, leaked).split, 'invalid-tuning-reuse');
});

const source = { item: 'amber-tile', count: 7 };
const table = [source, { item: 'green-tile', count: 1 }];
const revision = 'tiles-one';
const originalProse = 'Read the full table of tile counts in the final artifact.';
const guidance = {
  expectedRevision: revision, pinnedSource: source, table, originalProse, reviewerEnabled: false,
  helper: { activated: true, returned: true },
};
const finalArtifact = { table: structuredClone(table), summary: { revision, source: { ...source } }, prose: 'Read the tile counts. See the table.' };

test('inline guidance must improve toy readability without losing the table, facts or final artifact', () => {
  const inline = callerArtifact => guidanceReplay({ ...guidance, mode: 'inline', callerArtifact });
  const result = inline(finalArtifact);
  assert.equal(result.continuation, 'passed');
  assert.equal(result.readability.improved, true);
  assert.equal(result.retainedTable, true);
  assert.equal(result.preservedSource, true);
  assert.equal(result.revisionLinked, true);
  assert.equal(inline({ ...finalArtifact, table: [source] }).continuation, 'failed');
  assert.equal(inline({ ...finalArtifact, prose: originalProse }).continuation, 'failed');
  assert.equal(inline(null).continuation, 'failed');
});

test('matched callers have identical helper activation; only revision-linked summary passes', () => {
  const inline = callerArtifact => guidanceReplay({ ...guidance, mode: 'inline', callerArtifact });
  const { summary, ...withoutSummary } = finalArtifact;
  const results = [inline(finalArtifact), inline(withoutSummary), inline({ ...finalArtifact, summary: { ...summary, revision: 'tiles-stale' } })];
  assert.ok(results.every(row => row.helperActivated && row.helperReturned && row.optionalHandoff === 'blocked-disabled'));
  assert.deepEqual(results.map(row => row.continuation), ['passed', 'failed', 'failed']);
  assert.ok(results.slice(1).every(row => row.reasons.includes('summary-not-revision-linked')));
  assert.deepEqual(compositionReplay({ reviewerEnabled: false, helperReturned: true, ledgerSha256: null }), {
    helperReturned: true, optionalHandoff: 'blocked-disabled', caller: 'failed-missing-ledger',
  });
});

test('modeled forked rewrite returns to caller and preserves the pinned value; suggestion alone is not completion', () => {
  const fork = callerArtifact => guidanceReplay({
    ...guidance, mode: 'forked', helper: { ...guidance.helper, suggestion: finalArtifact.prose }, callerArtifact,
  });
  const result = fork(finalArtifact);
  assert.equal(result.modeled, true);
  assert.equal(result.helperSuggestion, finalArtifact.prose);
  assert.equal(result.helperReturned, true);
  assert.equal(result.continuation, 'passed');
  assert.equal(result.preservedSource, true);
  const changed = { ...source, count: 8 };
  assert.ok(fork({ ...finalArtifact, table: [changed, table[1]], summary: { revision, source: changed } }).reasons.includes('source-not-preserved'));
  assert.equal(fork(null).continuation, 'failed');
});

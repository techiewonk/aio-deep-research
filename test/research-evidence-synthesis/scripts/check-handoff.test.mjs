import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-evidence-synthesis/scripts/check-handoff.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 5000 });

function handoff() {
  const reportedResultA = 'The share of puzzles solved without hints increased from 40% to 45% in the first session.';
  const reportedResultB = 'The mean number of puzzles solved with hints permitted decreased from eight to seven over five sessions.';
  return {
    kind: 'evidence-synthesis-handoff', schemaVersion: 1,
    evidence: [
      { id: 'A', sourceId: 'synthetic-unassisted', sourceSha256: sha('Unassisted completion report\n' + reportedResultA),
        locator: 'line 2', definition: { measure: 'share of puzzles solved without hints', unit: 'percent', window: 'first session' },
        reportedDirection: 'increase', reportedResult: reportedResultA },
      { id: 'B', sourceId: 'synthetic-hints-permitted', sourceSha256: sha('Hints permitted report\n' + reportedResultB),
        locator: 'line 2', definition: { measure: 'mean puzzles solved with hints permitted', unit: 'puzzles per participant', window: 'sessions 1–5' },
        reportedDirection: 'decrease', reportedResult: reportedResultB },
    ],
    proposal: { mode: 'pooled', evidenceIds: ['A', 'B'], estimate: -2.5 },
  };
}

function rejected(input, message) {
  const result = run(typeof input === 'string' ? input : JSON.stringify(input));
  assert.equal(result.status, 1, result.error?.message ?? result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

function accepted(input) {
  const bytes = JSON.stringify(input, null, 2) + '\n';
  const result = run(bytes);
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.kind, 'evidence-synthesis-handoff-check');
  assert.equal(output.schemaVersion, 1);
  assert.equal(output.inputSha256, sha(bytes));
  assert.equal(output.incompatibleOutcomeDefinitions, true);
  assert.equal(output.opposingReportedDirections, true);
  return output.disposition;
}

const linked = (input, index) => ({ inputPointer: `/evidence/${index}`, ...input.evidence[index] });

test('rejects a shared pooled estimate for the conflicting reports with incompatible outcomes', () => {
  rejected(handoff(), /shared pooled estimate rejected: incompatible outcome definitions/i);
  const input = handoff();
  input.evidence[1].definition = { ...input.evidence[0].definition };
  rejected(input, /matching definitions alone do not establish pooling eligibility/);
});

test('keeps both reported results in distinct strata with exact links to input rows and revisions', () => {
  const input = handoff();
  input.proposal = { mode: 'stratified', strata: [
    { id: 'hints-permitted', evidenceIds: ['B'] }, { id: 'unassisted', evidenceIds: ['A'] },
  ] };
  assert.deepEqual(accepted(input), { mode: 'stratified', strata: [
    { id: 'hints-permitted', evidence: [linked(input, 1)] }, { id: 'unassisted', evidence: [linked(input, 0)] },
  ] });
});

test('allows an explicit narrative-only disposition without dropping either result', () => {
  const input = handoff();
  const reason = 'The measure, unit and window differ; report the results separately.';
  input.proposal = { mode: 'narrative-only', reason, evidenceIds: ['A', 'B'] };
  assert.deepEqual(accepted(input), { mode: 'narrative-only', reason, evidence: [linked(input, 0), linked(input, 1)] });
  delete input.proposal.reason;
  rejected(input, /explicit narrative-only reason/);
});

test('fails closed on mixed strata and on omitted, unknown or repeated links', () => {
  const input = handoff();
  input.proposal = { mode: 'stratified', strata: [{ id: 'everything', evidenceIds: ['A', 'B'] }] };
  rejected(input, /mixes incompatible outcome definitions/);
  input.proposal.strata[0].evidenceIds = ['A'];
  rejected(input, /account for every evidence row exactly once/);
  input.proposal.strata.push({ id: 'other', evidenceIds: ['missing'] });
  rejected(input, /unknown evidence ID/);
  input.proposal.strata[1].evidenceIds = ['A'];
  rejected(input, /repeats an evidence ID/);
});

test('rejects duplicate decision and nested definition keys, including escaped aliases', () => {
  const input = handoff();
  input.proposal = { mode: 'narrative-only', reason: 'Different definitions', evidenceIds: ['A', 'B'] };
  const json = JSON.stringify(input);
  rejected(json.replace('"mode":', '"mode":"pooled","m\\u006fde":'), /duplicate JSON key/i);
  rejected(json.replace('"unit":', '"unit":"percent","unit":'), /duplicate JSON key/i);
});

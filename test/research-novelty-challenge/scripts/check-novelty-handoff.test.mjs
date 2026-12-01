import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-novelty-challenge/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-novelty-handoff.mjs', skill));
const fixture = readFileSync(new URL('assets/synthetic-labels.json', skill), 'utf8');
const worklist = () => JSON.parse(fixture);
const sha256 = value => createHash('sha256').update(value).digest('hex');

function run(input) {
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input), timeout: 5000,
  });
  assert.ifError(result.error);
  return result;
}

function receipt(input) {
  const result = run(input);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function rejects(input, message) {
  const result = run(input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('a three-axis local counterexample leaves the unchanged broad claim open without a decision', () => {
  const input = worklist();
  input.disposition = null;
  const result = receipt(input);
  assert.equal(result.kind, 'r11-novelty-handoff');
  assert.equal(result.worklistSha256, sha256(JSON.stringify(input)));
  assert.deepEqual(result.claim, { ...input.claim, status: 'open' });
  assert.equal(result.claim.revisionSha256, sha256(result.claim.text));
  assert.deepEqual(result.counterexample, input.counterexample);
  assert.equal(result.counterexample.revisionSha256, sha256(result.counterexample.text));
  assert.deepEqual(result.comparison, input.comparison);
  assert.deepEqual(Object.keys(result.comparison).sort(), ['evaluation', 'method', 'objective']);
  assert.ok(Object.values(result.comparison).every(row => row.relation === 'match' && row.basis.trim()));
  assert.equal(result.disposition, null);
  assert.equal(result.novelty, 'not-evaluated');
});

test('records a rescope naming the exact counterexample without replacing or closing the claim', () => {
  const input = worklist();
  const result = receipt(fixture);
  assert.equal(result.worklistSha256, sha256(fixture));
  assert.deepEqual(result.claim, { ...input.claim, status: 'open' });
  assert.deepEqual(result.disposition, input.disposition);
  assert.equal(result.disposition.action, 'rescope');
  assert.equal(result.disposition.claimRevisionSha256, result.claim.revisionSha256);
  assert.equal(result.disposition.counterexampleId, result.counterexample.id);
  assert.equal(result.disposition.counterexampleRevisionSha256, result.counterexample.revisionSha256);
  assert.match(result.counterexample.text, /All routes were step-free/);
  assert.match(result.disposition.proposedScope, /step-free versus stairs-only/);
  assert.equal(result.novelty, 'not-evaluated');

  input.disposition.action = 'narrow';
  input.disposition.proposedScope = 'Limit the proposed study to routes with stairs, without asserting priority.';
  const narrowed = receipt(input);
  assert.deepEqual(narrowed.disposition, input.disposition);
  assert.equal(narrowed.claim.status, 'open');
});

test('rejects changed claim or source text and stale decision links', () => {
  for (const [key, label] of [['claim', 'Claim'], ['counterexample', 'Counterexample']]) {
    const input = worklist();
    input[key].text += ' Updated.';
    rejects(input, new RegExp(`${label} text does not match its pinned revision`));
    input[key].revisionSha256 = sha256(input[key].text);
    rejects(input, /Disposition must name the pinned claim and counterexample/);
  }
  const wrongSource = worklist();
  wrongSource.disposition.counterexampleId = 'another-study';
  rejects(wrongSource, /Disposition must name the pinned claim and counterexample/);
});

test('rejects a missing match, an unsupported disposition, or an unchanged scope', () => {
  const missingMatch = worklist();
  missingMatch.comparison.evaluation.relation = 'uncertain';
  rejects(missingMatch, /recorded match and basis for evaluation/);
  const closure = worklist();
  closure.disposition.action = 'close';
  rejects(closure, /Disposition must narrow or rescope/);
  const unchanged = worklist();
  unchanged.disposition.proposedScope = ` ${unchanged.claim.text.replaceAll(' ', '  ')} `;
  rejects(unchanged, /Disposition needs a proposed change of scope/);
});

test('rejects duplicate decision keys, including escaped aliases', () => {
  const action = '"action": "rescope"';
  for (const duplicate of ['"action"', String.raw`"action"`]) {
    const ambiguous = fixture.replace(action, `${duplicate}: "close", ${action}`);
    assert.notEqual(ambiguous, fixture);
    rejects(ambiguous, /Duplicate JSON object key/);
  }
});

test('rejects oversized worklists', () => {
  rejects(`${' '.repeat(32 * 1024)}${fixture}`, /Worklist exceeds 32 KiB/);
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkRebaselinedOutcome as check } from '../../../skills/research-supervision-milestones/scripts/check-rebaselined-outcome-commitments.mjs';

const asset = new URL('../../../skills/research-supervision-milestones/assets/rebaselined-outcome-commitments.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
assert.equal(blocks.length, 1, 'expected one bounded JSON fixture');
const bytes = blocks[0][1];
assert.equal(createHash('sha256').update(bytes).digest('hex'), '8cb678203141221b9231a9f6d9482764ccb75e27aaeb9949926d6f91529c7d86');
const fixture = () => JSON.parse(bytes);

test('preserves both linked targets and compares the same exact uptake to each', () => {
  const input = fixture();
  const result = check(input);
  assert.deepEqual(result.uptake.observed, { count: 14, denominator: 20, evidence: 'synthetic-uptake-tally-r1' });
  assert.deepEqual(result.uptake.againstOriginal, { ...input.uptake.original, delta: -2, status: 'unmet' });
  assert.deepEqual(result.uptake.againstRevised, { ...input.uptake.revised, delta: 2, status: 'met' });
  assert.deepEqual(input, fixture(), 'scoring must not replace the original target');
});

test('delivery and increased throughput cannot override a breached false-exclusion ceiling', () => {
  const result = check(fixture());
  assert.deepEqual(result.delivery, { status: 'complete', receipt: 'synthetic-handoff-r1' });
  assert.equal(result.throughput.delta, 20);
  assert.equal(result.uptake.againstRevised.status, 'met');
  assert.deepEqual(result.guardrail, {
    maximum: 2, denominator: 100,
    observed: { count: 3, denominator: 100, evidence: 'synthetic-quality-tally-r1' },
    status: 'breached',
  });
  assert.deepEqual(result.outcome, { againstOriginal: 'unmet', againstRevised: 'unmet' });
});

test('changing only the delivery receipt leaves every outcome field unchanged', () => {
  const { delivery, ...expected } = check(fixture());
  const pending = { status: 'pending', receipt: null };
  const { delivery: actual, ...remaining } = check({ ...fixture(), delivery: pending });
  assert.equal(delivery.status, 'complete');
  assert.deepEqual(actual, pending);
  assert.deepEqual(remaining, expected);
});

test('an exact minimum and ceiling both pass without rounding', () => {
  const input = fixture();
  input.uptake.observation.count = 12;
  input.falseExclusions.observation.count = 2;
  const result = check(input);
  assert.equal(result.uptake.againstRevised.delta, 0);
  assert.equal(result.guardrail.status, 'within-ceiling');
  assert.deepEqual(result.outcome, { againstOriginal: 'unmet', againstRevised: 'met' });
});

test('missing evidence cannot produce an outcome pass and is distinct from observed zero', () => {
  const input = fixture();
  input.falseExclusions.observation = null;
  assert.equal(check(input).outcome.againstRevised, 'unmeasured');
  input.falseExclusions.observation = { count: 0, evidence: 'synthetic-zero-exclusions-r1' };
  assert.equal(check(input).outcome.againstRevised, 'met');
  input.uptake.observation = null;
  const result = check(input);
  assert.equal(result.uptake.observed, null);
  assert.equal(result.uptake.againstOriginal.status, 'unmeasured');
  assert.equal(result.outcome.againstRevised, 'unmeasured');
});

test('rejects an unlinked or retrospective revision, and an impossible uptake count', () => {
  const input = fixture();
  assert.throws(() => check({ ...input, uptake: { ...input.uptake, original: undefined } }), /original target/);
  assert.throws(() => check({ ...input, uptake: { ...input.uptake, revised: { ...input.uptake.revised, supersedes: 'other' } } }), /revision decision/);
  input.uptake.revised.decidedOn = '2030-07-31';
  assert.throws(() => check(input), /revision decision/);
  const impossible = fixture();
  impossible.uptake.observation.count = 21;
  assert.throws(() => check(impossible), /uptake observation/);
});

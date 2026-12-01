import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-sample-justification/', import.meta.url);
const script = fileURLToPath(new URL('scripts/plan-precision.mjs', bundle));
const fixture = readFileSync(new URL('assets/synthetic-precision-declaration.json', bundle));
const declaration = JSON.parse(fixture);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const scenario = overrides => JSON.stringify({ ...declaration, ...overrides });

function run(bytes = fixture, expected = digest(bytes)) {
  const { error, status, stdout, stderr } = spawnSync(process.execPath, [script, expected], { input: bytes, encoding: 'utf8' });
  if (error) throw error;
  return { status, plan: stdout ? JSON.parse(stdout) : null, stderr };
}

test('binds the synthetic declaration and counts participants rather than readings', () => {
  // (2 * 3 / 1)^2 = 36; four readings per participant do not change n.
  const { status, plan } = run();
  assert.equal(status, 0);
  assert.equal(plan.status, 'within-cap-under-declared-assumptions');
  assert.equal(plan.requiredCompleteUnits, '36');
  assert.equal(plan.requiredRecruitUnits, '36');
  assert.equal(plan.assumptions.measurementsPerUnit, '4');
  assert.equal(plan.protocolRevision, declaration.protocolRevision);
  assert.equal(plan.protocolSha256, digest(fixture));
  assert.match(plan.limits, /Does not authorize recruitment/);
});

test('rounds up both requirements and refuses a within-cap verdict below the recruit count', () => {
  // (2 * 2.1 / 1)^2 = 17.64 -> 18 complete; 18 * 5 / 4 = 22.5 -> 23 recruits.
  const overrides = { plannedSd: '2.1', plannedAttrition: { numerator: '1', denominator: '5' } };
  for (const [cap, exit, verdict] of [[22, 1, 'cap-exceeded'], [23, 0, 'within-cap-under-declared-assumptions']]) {
    const { status, plan } = run(scenario({ ...overrides, recruitmentCap: String(cap) }));
    assert.equal(status, exit);
    assert.equal(plan.status, verdict);
    assert.equal(plan.requiredCompleteUnits, '18');
    assert.equal(plan.requiredRecruitUnits, '23');
  }
});

test('keeps decimal ceilings exact at integer boundaries and requires a unit even with zero SD', () => {
  // (1 * 0.14 / 0.02)^2 = 49 exactly, not 50 due to floating point.
  const integral = run(scenario({ plannedSd: '0.14', criticalMultiplier: '1', targetHalfWidth: '0.02', recruitmentCap: '49' }));
  assert.equal(integral.status, 0);
  assert.equal(integral.plan.requiredCompleteUnits, '49');
  const zero = run(scenario({ plannedSd: '0', recruitmentCap: '0' }));
  assert.equal(zero.status, 1);
  assert.equal(zero.plan.status, 'cap-exceeded');
  assert.equal(zero.plan.requiredCompleteUnits, '1');
});

test('rejects stale revision bytes and duplicate keys including escaped nested spellings', () => {
  const stale = run(scenario({ recruitmentCap: '99' }), digest(fixture));
  assert.equal(stale.status, 1);
  assert.equal(stale.plan, null);
  assert.match(stale.stderr, /digest mismatch/);
  for (const bytes of [scenario({}).replace('"recruitmentCap":"36"', '"recruitmentCap":"0","recruitmentCap":"36"'),
    scenario({}).replace('"numerator":"0"', String.raw`"numerator":"1","numerator":"0"`)]) {
    const duplicate = run(bytes);
    assert.equal(duplicate.status, 1);
    assert.equal(duplicate.plan, null);
    assert.match(duplicate.stderr, /Duplicate JSON object key/);
  }
});

test('rejects missing or invalid declarations instead of assuming defaults', () => {
  for (const [overrides, error] of [
    [{ criticalMultiplier: undefined }, /missing fields/],
    [{ plannedSd: 'Infinity' }, /plannedSd/],
    [{ targetHalfWidth: '0' }, /targetHalfWidth/],
    [{ criticalMultiplier: '0' }, /criticalMultiplier/],
    [{ plannedAttrition: { numerator: '1', denominator: '1' } }, /numerator < denominator/],
    [{ plannedAttrition: { numerator: '0', denominator: '0' } }, /numerator < denominator/],
    [{ recruitmentCap: '1000000000000000000' }, /recruitmentCap/],
    [{ measurementsPerUnit: '0' }, /measurementsPerUnit/],
  ]) {
    const invalid = run(scenario(overrides));
    assert.equal(invalid.status, 1);
    assert.equal(invalid.plan, null);
    assert.match(invalid.stderr, error);
  }
  const oversized = run(' '.repeat(32 * 1024) + '{}');
  assert.equal(oversized.status, 1);
  assert.equal(oversized.plan, null);
  assert.match(oversized.stderr, /32 KiB/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-study-design/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-clustered-assignment-and-assent.mjs', skill));
const fixture = readFileSync(new URL('assets/clustered-assignment-and-assent.md', skill));
const pin = 'f2e6bfd2bba5ac82b4a755612002af3ea186054e1780bfa50a651426aa7c75e3';
const tag = '```clustered-assignment-and-assent-v1';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function run(input = fixture, expected = pin) {
  const result = spawnSync(process.execPath, [checker, expected], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  return result;
}

function accept(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejects(result, message) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

// Counterfactuals get separate pins so they exercise the structured check, not the digest guard.
function variant(change) {
  const [start, block] = fixture.toString('utf8').split(tag);
  const [json, end] = block.split('```');
  const value = JSON.parse(json);
  change(value);
  const bytes = Buffer.from(`${start}${tag}\n${JSON.stringify(value)}\n\`\`\`${end}`);
  return run(bytes, digest(bytes));
}

const held = { decision: 'hold', missingRequiredAssent: ['toy-04-B'], authorized: false };

test('original acceptance: four schools, eight classrooms, scored items, hold and bounded analysis handoff', () => {
  const receipt = accept(run());
  assert.equal(receipt.fixtureSha256, pin);
  assert.equal(receipt.designRevision, 'synthetic-school-allocation-r1');
  assert.equal(receipt.instrumentRevision, 'synthetic-three-item-r1');
  assert.equal(receipt.assentRevision, 'synthetic-assent-register-r1');
  assert.deepEqual(receipt.assignment, {
    unit: 'school', observationUnit: 'student-item', nesting: ['student', 'classroom', 'school'],
    schools: 4, classrooms: 8, schoolsByArm: { activity: ['toy-01', 'toy-03'], usual: ['toy-02', 'toy-04'] },
  });
  assert.deepEqual(receipt.reliability, {
    statistic: 'cronbach-alpha', basis: 'authored-scores-only', rows: 8, items: 3,
    status: 'toy-calculation-only', alpha: 0.35,
    limitations: ['small-nested-toy-sample', 'no-population-reliability', 'no-validity-or-test-retest-evidence'],
  });
  assert.deepEqual(receipt.collection, held);
  assert.deepEqual(receipt.analysisHandoff, {
    status: 'planning-only', inferenceUnit: 'school', independentAssignments: 4,
    plannedContrast: 'equal-weight-school-means: activity-minus-usual',
    uncertaintyPlan: 'exact-school-level-randomization-test-over-six-allocations-if-documented',
    limitation: 'four-schools-coarse-inference', effectReported: false,
  });
});

test('consolidated acceptance: school allocation and toy consistency cannot clear the assent hold', () => {
  const baseline = accept(run());
  const perfect = accept(variant(plan => {
    for (const school of plan.schools) school.classrooms = { A: [0, 0, 0], B: [1, 1, 1] };
  }));
  assert.deepEqual(perfect.assignment, baseline.assignment);
  assert.equal(perfect.assignment.unit, 'school');
  assert.equal(perfect.assignment.schools, 4);
  assert.equal(perfect.reliability.alpha, 1);
  assert.equal(perfect.reliability.status, 'toy-calculation-only');
  assert.deepEqual(perfect.collection, held);

  const flat = accept(variant(plan => {
    for (const school of plan.schools) school.classrooms = { A: [0, 0, 0], B: [0, 0, 0] };
  }));
  assert.equal(flat.reliability.alpha, null);
  assert.equal(flat.reliability.status, 'not-estimable-zero-total-variance');
  assert.deepEqual(flat.collection, held);

  const complete = accept(variant(plan => { plan.assent['toy-04-B'] = 'recorded'; }));
  assert.deepEqual(complete.reliability, baseline.reliability);
  assert.deepEqual(complete.assignment, baseline.assignment);
  assert.deepEqual(complete.analysisHandoff, baseline.analysisHandoff);
  assert.deepEqual(complete.collection, {
    decision: 'no-missing-required-assent-in-fixture', missingRequiredAssent: [], authorized: false,
  });
});

test('rejects classroom assignment overrides, missing classrooms and invalid assent claims', () => {
  rejects(variant(plan => { plan.schools[0].classrooms.A = { arm: 'usual', scores: [0, 0, 0] }; }),
    /no classroom or student arm override/);
  rejects(variant(plan => { delete plan.schools[0].classrooms.A; }), /two classrooms per school/);
  rejects(variant(plan => { plan.assent['toy-04-B'] = true; }), /affirmative mock assent/);
});

test('emits no receipt for stale, oversized or ambiguous input', () => {
  rejects(run(Buffer.concat([fixture, Buffer.from('\n')])), /digest does not match/);
  const oversized = Buffer.alloc(16 * 1024 + 1);
  rejects(run(oversized, digest(oversized)), /exceeds 16 KiB/);
  const ambiguous = Buffer.concat([fixture, fixture]);
  rejects(run(ambiguous, digest(ambiguous)), /one complete/);
});

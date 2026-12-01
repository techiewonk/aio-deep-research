import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLineage, fixturePayload } from '../../../skills/research-statistical-analysis/scripts/check-variable-role-and-se-lineage.mjs';

const skill = new URL('../../../skills/research-statistical-analysis/', import.meta.url);
const asset = new URL('assets/variable-role-and-se-lineage.md', skill);
const checker = new URL('scripts/check-variable-role-and-se-lineage.mjs', skill);
const markdown = readFileSync(asset, 'utf8');
const payload = fixturePayload(markdown);
const fixture = () => JSON.parse(payload);

const expectedRows = [
  ['finish_score', 'finishing-log@1#score', 'continuous (points)', 'outcome', 'observed'],
  ['calibration_mode', 'setup-log@2#mode', 'binary nominal (manual, assisted)', 'exposure', 'observed'],
  ['prior_cycles', 'maintenance-log@1#prior_cycles', 'discrete count (cycles)', 'confounder', 'observed'],
  ['operator_familiarity', null, 'unavailable (not measured)', 'potential confounder', 'unavailable'],
];
const variableFields = ({ id, source, scale, role, status }) => [id, source, scale, role, status];

// Two exact acceptance matches share these criteria. Check the original and consolidated claims independently.
test('original acceptance: frozen variable provenance and fitted clustering/SE lineage', () => {
  assert.equal(createHash('sha256').update(payload).digest('hex'),
    '8a9a7a4179f8e6ab17917f95c556f5d971a9a85bcb8f71532c8e9541db687a12');
  const { variables, declared, findings } = checkLineage(fixture());
  assert.deepEqual(variables.map(variableFields), expectedRows);
  assert.deepEqual(variables.map(row => row.reason), [
    'Score recorded after the calibration run.',
    'Operating mode whose association with finish score is estimated.',
    'Pre-run wear may affect both mode choice and finish score.',
    'Familiarity may affect both mode choice and finish score, but no operator familiarity measure was recorded.',
  ]);
  assert.deepEqual(declared, {
    id: 'plan@1', variables: ['finish_score', 'calibration_mode', 'prior_cycles'],
    convention: { cluster: 'workshop_id', se: 'CR1' },
  });
  assert.deepEqual(findings[0], {
    fit: 'fit-as-declared@1', plan: 'plan@1', evidence: 'fit-as-declared@1#covariance',
    changes: [], explanation: null, status: 'matches-declaration',
  });
  assert.throws(() => {
    const record = fixture();
    record.fits[1].evidence = record.fits[0].evidence;
    checkLineage(record);
  }, /misbound covariance evidence for fit-cluster-drift@1/);
  assert.equal(findings[1].status, 'unexplained-change');
});

test('consolidated acceptance: retains four variables and flags either change on the bound fit', () => {
  const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(checker), fileURLToPath(asset)], {
    encoding: 'utf8', maxBuffer: 32_768, timeout: 5_000,
  }));
  assert.deepEqual(result.variables.map(variableFields), expectedRows);
  assert.deepEqual(result.findings.slice(1), [
    {
      fit: 'fit-cluster-drift@1', plan: 'plan@1', evidence: 'fit-cluster-drift@1#covariance',
      changes: [{ field: 'cluster', declared: 'workshop_id', observed: 'machine_id' }],
      explanation: null, status: 'unexplained-change',
    },
    {
      fit: 'fit-se-drift@1', plan: 'plan@1', evidence: 'fit-se-drift@1#covariance',
      changes: [{ field: 'se', declared: 'CR1', observed: 'CR2' }],
      explanation: null, status: 'unexplained-change',
    },
  ]);
});

test('missing fit settings or lost unavailable status cannot pass as a match', () => {
  const record = fixture();
  delete record.fits[0].convention.se;
  assert.throws(() => checkLineage(record), /covariance evidence/);
  record.fits[0].convention.se = 'CR1';
  record.plan.variables.push('operator_familiarity');
  assert.throws(() => checkLineage(record), /unavailable fitted variable/);
  record.plan.variables.pop();
  record.variables[3].source = 'setup-log@2#proxy';
  assert.throws(() => checkLineage(record), /unavailable status for operator_familiarity/);
});

test('a fit-specific explanation documents the change without a validity verdict', () => {
  const record = fixture();
  const fit = record.fits[1];
  fit.explanation = { reason: 'Separately requested sensitivity fit.', evidence: 'fit-as-declared@1#deviation' };
  assert.throws(() => checkLineage(record), /Misbound/);
  fit.explanation.evidence = 'fit-cluster-drift@1#deviation';
  assert.deepEqual(checkLineage(record).findings[1], {
    fit: fit.id, plan: fit.plan, evidence: fit.evidence,
    changes: [{ field: 'cluster', declared: 'workshop_id', observed: 'machine_id' }],
    explanation: fit.explanation, status: 'documented-change',
  });
});

test('only one bounded fixture is accepted', () => {
  assert.throws(() => fixturePayload('x'.repeat(16_385)), /size limit/);
  assert.throws(() => fixturePayload(`${markdown}\n${markdown}`), /exactly one/);
});

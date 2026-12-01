import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkWorkTypeReadiness as check } from '../../../skills/research-task-contracts/scripts/check-work-type-readiness-evidence.mjs';

const sha256 = text => createHash('sha256').update(text).digest('hex');
const ready = { status: 'declared-evidence-present', blockers: [] };
const blocked = (...blockers) => ({ status: 'blocked', blockers });

const original = {
  defect: { type: 'defect', documentRevision: 'fixture-r1', expected: 'Two rows', observed: 'One row' },
  investigation: { type: 'investigation', documentRevision: 'fixture-r1', question: 'Which label is clearer?' },
  initiative: { type: 'initiative', documentRevision: 'fixture-r1' },
  baseline: { revision: 'fixture-r0', artifact: 'fixture/preview-observation.txt', outcome: 'fail' },
  slices: [
    { id: 'seed', scope: 'One sample', output: 'Sample table', acceptanceCheck: 'Contains two rows' },
    { id: 'preview', scope: 'One preview', output: 'Rendered preview', acceptanceCheck: 'Lists both rows' },
  ],
};

const reproduction = 'missing-failing-baseline-or-reproduction-limit';
const timebox = 'missing-or-invalid-timebox';
const decomposition = 'missing-bounded-decomposition';

test('original comparison: a current draft revision cannot substitute for any of the three work-type conditions', () => {
  assert.equal(sha256(JSON.stringify(original)), '69eb71accbc514e646b5345523b6b679bd45079f744d6d54b5ee3d19ddd25483');
  const { defect, investigation, initiative, baseline, slices } = original;
  assert.deepEqual([check(defect), check(investigation), check(initiative)], [
    blocked(reproduction, 'missing-fix-check'),
    blocked(timebox, 'missing-decision-artifact'),
    blocked(decomposition),
  ]);

  const fixCheck = 'Check for both sample rows in the preview';
  assert.deepEqual(check({ ...defect, fixCheck }), blocked(reproduction));
  assert.deepEqual(check({ ...defect, fixCheck, baseline: { ...baseline, outcome: 'pass' } }), blocked(reproduction));
  assert.deepEqual(check({ ...defect, fixCheck, baseline }), ready);
  assert.deepEqual(check({ ...defect, fixCheck, reproductionLimit: 'Only one of the two fixture rows is available; omission remains unverified.' }), ready);
  assert.deepEqual(check({ ...defect, observed: defect.expected, fixCheck, baseline }), blocked('no-stated-behavior-difference'));

  const decisionArtifact = 'A note choosing a label or retaining both until more feedback is available';
  assert.deepEqual(check({ ...investigation, timeboxMinutes: 30 }), blocked('missing-decision-artifact'));
  assert.deepEqual(check({ ...investigation, decisionArtifact }), blocked(timebox));
  assert.deepEqual(check({ ...investigation, timeboxMinutes: 30, decisionArtifact }), ready);

  assert.deepEqual(check({ ...initiative, slices: slices.map(({ id }) => ({ id })) }), blocked(decomposition));
  assert.deepEqual(check({ ...initiative, slices: [slices[0], slices[0]] }), blocked(decomposition));
  assert.deepEqual(check({ ...initiative, slices }), ready);
});

test('consolidated comparison: documented drafts isolate one different blocker per type', () => {
  const doc = readFileSync(new URL('../../../skills/research-task-contracts/assets/work-type-readiness-evidence.md', import.meta.url), 'utf8');
  const example = doc.replaceAll('\r\n', '\n').match(/```json\n([\s\S]*?)\n```/)?.[1];
  assert.ok(example);
  assert.equal(sha256(example), '0f316ff8a1976962e5c28b1f1159731eb441ec5fbeda4bf9b87070d2bfe639c9');
  const drafts = JSON.parse(example);
  assert.deepEqual(drafts.map(check), [blocked(reproduction), blocked(timebox), blocked(decomposition)]);
  assert.deepEqual(drafts.map(draft => check({ ...draft, approval: true, owner: 'fixture-role' })), [
    blocked(reproduction), blocked(timebox), blocked(decomposition),
  ]);
});

test('unsupported types and out-of-bounds declarations do not pass', () => {
  assert.deepEqual(check(null), blocked('invalid-draft'));
  assert.deepEqual(check({ type: 'other' }), blocked('unknown-work-type'));
  for (const timeboxMinutes of [0, 1.5, '15', 10_081]) {
    assert.deepEqual(check({ ...original.investigation, timeboxMinutes, decisionArtifact: 'Decision note' }), blocked(timebox));
  }
  assert.deepEqual(check({ ...original.defect, baseline: original.baseline, fixCheck: 'x'.repeat(501) }), blocked('missing-fix-check'));
  assert.deepEqual(check({ ...original.initiative, slices: Array.from({ length: 33 }, (_, i) => ({ ...original.slices[0], id: `slice-${i}` })) }), blocked(decomposition));
});

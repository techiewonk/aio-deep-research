import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { planEvidence, screenConcepts } from '../../../skills/research-topic-feasibility/scripts/check-evidence-tiers-and-concept-screening.mjs';

const asset = new URL('../../../skills/research-topic-feasibility/assets/retrospective-evidence-tiers-and-concept-screening.md', import.meta.url);
const text = readFileSync(asset, 'utf8');
const fixture = JSON.parse(text.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
const pinned = '26ed6fea1cc475a45d4d476344adec6907b55347ca48d34d088f8d59b024207b';
const association = { id: 'syn-association-1', kind: 'observational-association', cohorts: ['syn-discovery'], label: 'hypothesis-generating' };
const shared = { id: 'syn-shared-finding', cohorts: ['syn-discovery', 'syn-comparison'], label: 'exploratory' };
const cohort = (input, id) => input.cohorts.find(row => row.id === id);
const validation = (output, id) => output.validation.find(row => row.cohort === id);
const layer = (output, id) => output.integration.find(row => row.layer === id);

function seed() {
  assert.equal(createHash('sha256').update(JSON.stringify(fixture)).digest('hex'), pinned);
  return structuredClone(fixture);
}

test('original dbca83: inaccessible external cohort pivots the discovery result to exploratory', () => {
  const { evidence } = seed();
  const out = planEvidence(evidence);
  assert.equal(out.revision, 'syn-feasibility-v1');
  assert.equal(out.scope, 'exploratory');
  assert.deepEqual(out.discoveryBlockers, []);
  assert.deepEqual(out.outputs[0], association);
  assert.equal(validation(out, 'syn-external').milestone, 'blocked');
  assert.deepEqual(validation(out, 'syn-external').reasons, ['access-denied']);
  assert.deepEqual(out.pivot, { to: 'minimum-exploratory', retainedOutputs: [association.id, shared.id] });
});

test('original dc6a0b: unverified secondary module is dropped, association remains hypothesis-generating', () => {
  const { evidence } = seed();
  const out = planEvidence(evidence);
  assert.deepEqual(out.secondary, { id: 'syn-secondary-note', status: 'dropped', reasons: ['unverified-reference'] });
  assert.deepEqual(out.outputs[0], association);
  evidence.secondary.status = 'verified';
  assert.equal(planEvidence(evidence).secondary.status, 'eligible-for-review');
});

test('original fd2486: unverified required reference stays pending and out of confirmed references', () => {
  const { evidence } = seed();
  const proposed = cohort(evidence, 'syn-proposed');
  proposed.access = 'granted';
  proposed.keys = ['syn-p5'];
  const out = planEvidence(evidence);
  assert.deepEqual(validation(out, proposed.id), {
    cohort: proposed.id, reasons: ['unverified-reference'], overlappingKeys: [], milestone: 'pending',
    declaredReference: 'syn-unverified-note', confirmedReferences: [],
  });
  assert.equal(out.pivot.to, 'minimum-exploratory');
  assert.deepEqual(out.outputs[0], association);
  proposed.reference.status = 'verified';
  const revised = validation(planEvidence(evidence), proposed.id);
  assert.equal(revised.milestone, 'eligible-for-review');
  assert.deepEqual(revised.confirmedReferences, ['syn-unverified-note']);
});

test('original 6718ba: duplicate links and dependent holdout survive as separate findings', () => {
  const { evidence } = seed();
  evidence.layers[1].keys = ['syn-p1', 'syn-p2', 'syn-p1'];
  cohort(evidence, 'syn-comparison').keys = ['syn-p1', 'syn-p3'];
  const out = planEvidence(evidence);
  assert.deepEqual(layer(out, 'syn-archive-b'), {
    layer: 'syn-archive-b', status: 'dropped', duplicates: ['syn-p1'], missing: [], unmatched: [],
  });
  const holdout = validation(out, 'syn-comparison');
  assert.equal(holdout.milestone, 'blocked');
  assert.deepEqual(holdout.reasons, ['shared-source', 'participant-overlap']);
  assert.deepEqual(holdout.overlappingKeys, ['syn-p1']);
  assert.equal(out.scope, 'exploratory');
  assert.deepEqual(out.outputs, [association, shared]);
});

test('original 83a30f: a citation cannot rescue inaccessible access; compatible authorized data remains exploratory', () => {
  const { evidence } = seed();
  const out = planEvidence(evidence);
  assert.deepEqual(validation(out, 'syn-external'), {
    cohort: 'syn-external', reasons: ['access-denied'], overlappingKeys: [], milestone: 'blocked',
    declaredReference: 'syn-external-note', confirmedReferences: ['syn-external-note'],
  });
  assert.deepEqual(out.discoveryBlockers, []);
  assert.equal(out.scope, 'exploratory');
  assert.deepEqual(out.outputs[0], association);
  cohort(evidence, 'syn-discovery').compatibility = 'incompatible';
  const blocked = planEvidence(evidence);
  assert.deepEqual(blocked.discoveryBlockers, ['incompatible']);
  assert.equal(blocked.scope, 'hold');
  assert.deepEqual(blocked.outputs, []);
});

test('original 8efd14: disjoint cohorts from one source can share an exploratory finding but not validate', () => {
  const { evidence } = seed();
  const out = planEvidence(evidence);
  assert.deepEqual(out.outputs.find(row => row.id === shared.id), shared);
  const candidate = validation(out, 'syn-comparison');
  assert.equal(candidate.milestone, 'blocked');
  assert.deepEqual(candidate.reasons, ['shared-source']);
  assert.deepEqual(candidate.overlappingKeys, []);
  cohort(evidence, 'syn-comparison').source = 'syn-independent-source';
  assert.equal(validation(planEvidence(evidence), 'syn-comparison').milestone, 'eligible-for-review');
  evidence.sharedFinding = null;
  assert.deepEqual(planEvidence(evidence).outputs, [association]);
});

test('original af28e8: two archived layers, one with unmatched IDs, cannot add an integration claim', () => {
  const { evidence } = seed();
  evidence.layers[1].keys = ['syn-p1', 'syn-p9'];
  const out = planEvidence(evidence);
  assert.equal(layer(out, 'syn-archive-a').status, 'eligible-for-review');
  assert.deepEqual(layer(out, 'syn-archive-b'), {
    layer: 'syn-archive-b', status: 'dropped', duplicates: [], missing: ['syn-p2'], unmatched: ['syn-p9'],
  });
  assert.deepEqual(out.outputs, [association, shared]);
});

test('consolidated evidence tier: unavailability and mismatched keys block their own claims, not discovery', () => {
  const { evidence } = seed();
  const archive = evidence.layers[1];
  archive.keys = ['syn-p1', 'syn-p9'];
  const blocked = planEvidence(evidence);
  assert.equal(validation(blocked, 'syn-external').milestone, 'blocked');
  assert.deepEqual(validation(blocked, 'syn-external').reasons, ['access-denied']);
  assert.equal(layer(blocked, archive.id).status, 'dropped');
  assert.deepEqual(layer(blocked, archive.id).unmatched, ['syn-p9']);
  assert.deepEqual(blocked.outputs, [association, shared]);

  const external = cohort(evidence, 'syn-external');
  external.access = 'granted';
  external.keys = ['syn-p6'];
  const accessOnly = planEvidence(evidence);
  assert.equal(validation(accessOnly, external.id).milestone, 'eligible-for-review');
  assert.equal(layer(accessOnly, archive.id).status, 'dropped');
  assert.deepEqual(accessOnly.outputs, blocked.outputs);

  external.access = 'denied';
  external.keys = null;
  archive.keys = ['syn-p2', 'syn-p1'];
  const alignmentOnly = planEvidence(evidence);
  assert.equal(validation(alignmentOnly, external.id).milestone, 'blocked');
  assert.equal(layer(alignmentOnly, archive.id).status, 'eligible-for-review');
  assert.deepEqual(alignmentOnly.outputs, blocked.outputs);
});

test('original 134a27: weak but coherent concept is promising at low confidence, pilot remains ungraded', () => {
  const { concepts } = seed();
  const weak = screenConcepts(concepts).find(row => row.id === 'syn-weak');
  assert.deepEqual(weak.concept, { verdict: 'promising', confidence: 'low' });
  assert.deepEqual(weak.development, {
    check: 'syn-check-sample-coverage', couldChangeIf: 'syn-sample-coverage-target-met', status: 'not-run',
  });
  assert.equal(weak.disposition, 'hold');
  const declaration = concepts.find(row => row.id === weak.id);
  declaration.pilot.grade = 'pass';
  assert.throws(() => screenConcepts(concepts), /Invalid synthetic declaration: pilot/);
});

test('consolidated concept screen: feasible duplicate stops, inaccessible distinction holds, viable evidenced variant narrows', () => {
  const { concepts } = seed();
  const [duplicate, inaccessible, narrower] = screenConcepts(concepts);
  assert.deepEqual([duplicate.id, duplicate.access, duplicate.resourceFit, duplicate.disposition], ['syn-duplicate', 'granted', 'fits', 'stop']);
  assert.deepEqual([inaccessible.id, inaccessible.differentiation, inaccessible.access, inaccessible.disposition], ['syn-inaccessible', 'differentiated', 'denied', 'hold']);
  assert.deepEqual([narrower.id, narrower.distinctionEvidence, narrower.access, narrower.resourceFit, narrower.scope, narrower.disposition],
    ['syn-narrower', 'syn-different-outcome', 'granted', 'fits', 'narrower', 'narrow']);
  concepts[1].access = 'granted';
  concepts[2].resourceFit = 'unknown';
  assert.deepEqual(screenConcepts(concepts).map(row => row.disposition), ['stop', 'review', 'hold', 'hold']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewPinnedStudyDesign, reviewStudyDesign } from '../../../skills/research-study-design/scripts/check-pinned-study-design-handoff.mjs';

const bytes = readFileSync(new URL('../../../skills/research-study-design/assets/pinned-study-design-handoff.md', import.meta.url));
const pin = '372f23681ebb72eeda65a630916907095caa96da49c4644a8b08ce812346db72';
const fixture = () => JSON.parse(bytes.toString('utf8').split(/^```design-grouped-study-design-1\r?\n/m)[1].split(/^```\r?$/m)[0]);

test('pinned protocol ledger preserves populations and unresolved review', () => {
  const receipt = reviewPinnedStudyDesign(bytes, pin);
  assert.equal(receipt.fixtureSha256, pin);
  assert.throws(() => reviewPinnedStudyDesign(Buffer.concat([bytes, Buffer.from('\n')]), pin), /digest mismatch/);
  assert.deepEqual(receipt.trial.arms.map(a => [a.id, a.assigned, a.analyzed, a.status]), [
    ['desk-card', 8, 8, 'reconciled'], ['wall-card', 7, 6, 'reconciled'], ['standard', 9, 9, 'reconciled'],
  ]);
  assert.deepEqual(receipt.trial.arms.map(a => a.exclusions.map(x => x.id)), [[], ['record-W4'], []]);
  assert.equal(receipt.trial.concealment.review, 'open');
  assert.equal(receipt.trial.pooled, false);
  const patched = fixture();
  patched.trial.arms[1].analyzed = 5;
  assert.equal(reviewStudyDesign(patched).trial.arms[1].status, 'open-count-discrepancy');
  assert.equal(reviewStudyDesign(patched).trial.arms[1].analyzed, 5);
  assert.equal(receipt.precedent.draftRevision, 'study-r4');
  assert.equal(receipt.precedent.review.status, 'pending');
  assert.equal(receipt.precedent.review.current, true);
  assert.equal(receipt.precedent.authorization, 'not-established');
  assert.deepEqual(receipt.precedent.comparators.map(r => [r.id, r.status]), [
    ['desk-script', 'precedent-linked-review-pending'], ['self-guided-kiosk', 'open-no-applicable-precedent'],
  ]);
  patched.precedent.draftRevision = 'study-r5';
  assert.equal(reviewStudyDesign(patched).precedent.review.current, false);
});

test('qualitative design crosswalk and cycles preserve refusal, attribution and dissent', () => {
  const { qualitative, cycles } = reviewStudyDesign(fixture());
  const [meaning, policy] = qualitative.questions;
  assert.equal(meaning.options.find(o => o.fitsDefaultRoute).method, 'interview-study');
  assert.equal(policy.options.find(o => o.fitsDefaultRoute).method, 'comparative-case');
  for (const [options, gap] of [[meaning.options, 'interpretation-role'], [policy.options, 'access']]) {
    const option = options.find(o => o.method === 'participatory');
    assert.equal(option.status, 'rejected-as-proposed');
    assert.equal(option.nextStep, 'revise-or-justify-without-relabeling');
    assert.deepEqual(option.gaps, [gap]);
    assert.ok(options.every(o => [o.ontology, o.epistemology, o.axiology, o.alignment, o.recruitment, o.collection,
      o.analysis, o.negativeCases, o.fitRationale, o.accessRationale].every(Boolean)));
  }
  assert.deepEqual(meaning.options.find(o => o.method === 'comparative-case').gaps, ['access']);
  assert.equal(qualitative.evidence.quotes.length, 5);
  assert.equal(qualitative.evidence.participantCount, 1);
  assert.deepEqual(qualitative.evidence.contrary.map(q => q.id), ['q5']);
  const [before, after] = cycles.cycles;
  assert.equal(before.handoff.observation, before.observations[0].id);
  assert.equal(before.handoff.nextPlan, after.plan);
  assert.notEqual(before.plan, after.plan);
  assert.equal(after.rights[0].id, before.rights[0].id);
  assert.match(after.rights[0].decisionRight, /retain or remove/i);
  assert.deepEqual(after.openObjections, before.openObjections);
  assert.equal(after.openObjections[0].id, 'crowding');
  assert.equal(cycles.representativeInference, 'not-supported');
  assert.match(cycles.transfer.similarityToCheck, /shift schedule/i);
  const patched = fixture();
  patched.cycles.cycles[0].handoff.observation = 'not-in-cycle';
  assert.throws(() => reviewStudyDesign(patched), /linked observation/);
});

test('alternative ledgers disclose bounds, compare on criteria and leave selection pending', () => {
  const { alternatives, reviews } = reviewStudyDesign(fixture());
  assert.deepEqual(alternatives.candidates.map(r => [r.tuple.schedule, r.tuple.desk]), [
    ['continuous', 'north'], ['continuous', 'south'], ['sparse', 'north'], ['sparse', 'south'], ['sparse', 'annex'],
  ]);
  assert.ok(alternatives.candidates.every(r => !('score' in r) && !('rank' in r)));
  assert.deepEqual(alternatives.exclusions, [{ ordinal: 2, tuple: { schedule: 'continuous', desk: 'annex' },
    constraintIds: ['no-annex-continuous'] }]);
  assert.equal(alternatives.unexamined, null);
  const patched = fixture();
  patched.alternatives.limit = 2;
  assert.deepEqual(reviewStudyDesign(patched).alternatives.unexamined, { fromOrdinal: 2, throughOrdinal: 5, count: 4 });
  assert.equal(alternatives.change.constraintId, 'staff-minutes');
  assert.deepEqual([alternatives.change.assumption, alternatives.change.before, alternatives.change.after], ['schedule', 'continuous', 'sparse']);
  assert.deepEqual(alternatives.change.fixed, { measure: 'worksheet restart', site: 'north' });
  assert.match(alternatives.change.outcome.check, /sampled vs reference/);
  assert.equal(alternatives.selection, 'not-made');
  assert.deepEqual(reviews.critique.lenses.map(x => x.evidence), ['toy-audit#missing-by-shift', 'toy-audit#partial-form-sample']);
  assert.notEqual(...reviews.critique.lenses.map(x => x.objection));
  assert.match(reviews.critique.conditional.premise, /baseline score/);
  assert.match(reviews.critique.conditional.check, /tabulate missingness/i);
  assert.match(reviews.critique.conditional.reverseIf, /below 5 points/);
  assert.deepEqual(reviews.comparison.designs.map(d => d.proposalRef), ['toy-proposal-A-r2', 'toy-proposal-B-r1']);
  assert.ok(reviews.comparison.designs.every(d => d.biasObjection && d.evidence));
  assert.deepEqual(reviews.comparison.comparison.map(x => x.criterion), ['spillover', 'imbalance']);
  assert.equal(reviews.comparison.selection, 'pending-owner');
});

test('measurement, power and prior comparability determine different handoff scopes', () => {
  const { pooling, priorEvidence } = reviewStudyDesign(fixture());
  assert.deepEqual(pooling.countries.map(c => [c.instrumentRevision, c.translationRevision, c.pilotRevision]), [
    ['form-a2', 'translation-a3', 'pilot-a2'], ['form-b2', 'translation-b5', 'pilot-b3'],
  ]);
  assert.deepEqual(pooling.nonequivalent, ['asked-for-help']);
  assert.deepEqual(pooling.underpowered, ['b-evening']);
  assert.deepEqual(pooling.pooled.blockers, ['item:asked-for-help', 'stratum:b-evening']);
  assert.equal(pooling.pooled.status, 'blocked');
  assert.deepEqual(pooling.withinCountry.map(c => [c.country, c.status]), [['Alderland', 'eligible-local-only'], ['Bellshore', 'blocked']]);
  assert.deepEqual(priorEvidence.planning.map(r => [r.id, r.effect, r.status]), [['prior-a', 2, 'conditional-planning-input']]);
  assert.deepEqual(priorEvidence.planning[0].fallback.scenarios, [0, 1, 2]);
  assert.deepEqual(priorEvidence.excluded.map(r => [r.id, r.mismatch]), [['prior-b', ['outcome', 'unit']]]);
  const patched = fixture();
  delete patched.priorEvidence.sensitivity['prior-a'];
  assert.throws(() => reviewStudyDesign(patched), /required record text/);
});

test('observational preflight flags distinct invalid comparisons without filling outcomes', () => {
  const entries = Object.fromEntries(reviewStudyDesign(fixture()).observational.map(r => [r.id, r]));
  assert.ok(Object.values(entries).every(e => e.comparison === 'blocked'));
  assert.deepEqual(entries.controls.blockers, ['out-of-frame-controls']);
  assert.deepEqual(entries.cohort.blockers, ['ascertainment-before-eligibility']);
  assert.deepEqual(entries.emulation.blockers, ['future-defined-exposure-immortal-time-risk']);
  assert.deepEqual(entries.cohort.observations.map(r => r.value), [null, null, 0]);
  assert.equal(entries.emulation.observations[0].value, null);
  assert.deepEqual(entries.nested.blockers, ['parent-batch-alias', 'subunit-pseudoreplication']);
  assert.equal(entries.nested.units.independentCount, 2);
  assert.equal(entries.nested.independentValidation.status, 'unavailable');
  const patched = fixture();
  patched.observational.find(r => r.id === 'nested').rows[0].batch = 'scan-two';
  assert.deepEqual(reviewStudyDesign(patched).observational.at(-1).blockers, ['subunit-pseudoreplication']);
});

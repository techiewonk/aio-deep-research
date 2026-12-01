import assert from 'node:assert/strict';
import { test } from 'node:test';
import { humanDispositionStatus, packet, receiptStatus, reviewPacket } from '../../../skills/research-manuscript-peer-review/scripts/check-criteria-crosswalk-and-merged-survey-preflight.mjs';

const receipt = reviewPacket();
const row = id => receipt.rows.find(item => item.id === id);
const finding = id => receipt.survey.find(item => item.id === id);
const revised = { ...packet.manuscript, 'Methods / search sources': 'The fictional search covered catalog entries from March to June.' };
const expectedPins = {
  checklist: '140a1baa694a53cd1cec075e00484ff99d7d7cb4faf4bb62f92a1c997d3938a6',
  manuscript: '5aab8a4e408be1dbc60bec89b6a4cd737d27a6f14bb5ab5b460f5b42684c1a4f',
  supplement: '9b3f9954cd6157fa4f5c64b4ca6382b9566aa49276ce1f6182d9ea5c8fc8d4dd',
  screening: 'c457dd730634d96638649939bf17849df8abce954c7066ce8a53706894702c26',
  flowFigure: 'b5cb281602047b364a70de8ccc4a78b0b9b3417f85cff64e62a72bc1316807a3',
  taxonomy: 'a05c9f5e8e9aa96ca0663d215a1af67e2e5289ab17f0c03183db485c7ca31b53',
  outline: 'e8d8755c715798ab1b63d69de773527c418c2628a7a0c98aba92ea40c494e24a',
  rounds: '7b2d2c53bc90b6c8871cd6c95ad82859aa7199bd4cf1c617eab0657a4e35d230',
};
function evidence(id, status, artifact, heading, quote) {
  assert.equal(row(id).status, status);
  assert.deepEqual(row(id).evidence, { artifact, heading, quote, digest: expectedPins[artifact] });
}
function verifyFrozen() {
  assert.deepEqual(receipt.before, expectedPins);
  assert.deepEqual(receipt.after, expectedPins);
  assert.throws(() => reviewPacket({ ...packet, manuscript: revised }), /Not the fixed review packet/);
}
function verifyFlowAndFreshness() {
  assert.deepEqual([receipt.flow.status, receipt.flow.expected, receipt.flow.figure.heading, receipt.flow.figure.quote],
    ['inconsistent', 6, 'Figure 1 / included node', 7]);
  assert.equal(receipt.flow.figure.digest, expectedPins.flowFigure);
  assert.deepEqual(receipt.flow.screening.map(({ heading, quote, digest }) => [heading, quote, digest]),
    [['screened', 10], ['excluded', 4], ['included', 6]].map(([heading, quote]) => [heading, quote, expectedPins.screening]));
  assert.equal(receiptStatus(receipt, packet.manuscript), 'current');
  assert.equal(receiptStatus(receipt, revised), 'stale');
}
function verifyCrosswalk() {
  evidence('source-dates', 'missing', 'manuscript', 'Methods / search sources', 'The exercise searched the local fold-guide catalog.');
  evidence('eligibility', 'unclear', 'manuscript', 'Methods / eligibility', 'Include sufficiently detailed guides.');
  evidence('device-calibration', 'inapplicable', 'manuscript', 'Methods / scope',
    'This survey uses simulated benchmark timings; no physical timing device was used.');
  assert.match(row('device-calibration').reason, /no physical device/);
  verifyFlowAndFreshness();
}

test('venue-year original: use the provided fictional checklist and rank repairs without rerun', () => {
  assert.equal(receipt.checklistVersion, 'fictional-paper-folding-ml-workshop-2031-v1');
  verifyFrozen();
  assert.deepEqual(receipt.rows.map(({ id }) => id), packet.checklist.items.map(([id]) => id));
  evidence('seed-policy', 'present', 'manuscript', 'Methods / seed policy', 'Use seed 17 for every reference simulation.');
  evidence('code-availability', 'missing', 'manuscript', 'Methods / code availability', 'No code or access route is available.');
  assert.equal(row('device-calibration').status, 'inapplicable');
  assert.match(row('device-calibration').reason, /no physical device/);
  assert.deepEqual(receipt.unresolved, ['source-dates', 'code-availability', 'measurement-units', 'eligibility']);
  assert.equal(receipt.rerun, 'not performed');
});
test('venue-year consolidated: crosswalk, flow discrepancy and stale receipt', verifyCrosswalk);

test('study draft original: locate missing units, supplement-only disclosure and device exclusion', () => {
  verifyFrozen();
  evidence('measurement-units', 'missing', 'manuscript', 'Results / elapsed time', 'Median simulated elapsed time: 12.');
  evidence('disclosure', 'present', 'supplement', 'Declarations / competing interests', 'The fictional authors declare no competing interests.');
  assert.ok(!Object.values(packet.manuscript).some(line => /competing interests/i.test(line)));
  evidence('device-calibration', 'inapplicable', 'manuscript', 'Methods / scope',
    'This survey uses simulated benchmark timings; no physical timing device was used.');
  assert.deepEqual(receipt.rows.filter(({ status }) => ['missing', 'unclear'].includes(status)).map(({ id }) => id).sort(),
    [...receipt.unresolved].sort());
});
test('study draft consolidated: crosswalk, flow discrepancy and stale receipt', verifyCrosswalk);

test('reporting original: valid screening, inconsistent figure and critical omission survive review', () => {
  verifyFrozen();
  assert.equal(packet.screening.screened - packet.screening.excluded, packet.screening.included);
  assert.deepEqual(receipt.criticalMissing, ['source-dates']);
  assert.equal(row('source-dates').status, 'missing');
  verifyFlowAndFreshness();
});
test('reporting consolidated: crosswalk, flow discrepancy and stale receipt', verifyCrosswalk);

function verifyTaxonomyAndPlaceholder() {
  assert.deepEqual(finding('taxonomy-conflict'), {
    id: 'taxonomy-conflict', owner: 'Taxonomy editor', heading: 'Results / family definitions', evidence: [
      { artifact: 'manuscript', heading: 'Results / family definitions', digest: expectedPins.manuscript, quote: 'Family A contains curved folds only.' },
      { artifact: 'taxonomy', heading: 'v2 / Family A', digest: expectedPins.taxonomy, quote: 'Family A contains straight folds only.' },
    ],
  });
  assert.deepEqual(finding('placeholder-row'), { id: 'placeholder-row', owner: 'Table curator', heading: 'Results / summary table', evidence: [
    { artifact: 'manuscript', heading: 'Results / summary table', digest: expectedPins.manuscript, quote: '[INSERT EXAMPLE ROW]' },
  ] });
  verifyFrozen();
}
function verifyExhibit() {
  assert.deepEqual(finding('missing-exhibit'), { id: 'missing-exhibit', owner: 'Exhibit editor', heading: 'Results / comparison table', evidence: [
    { artifact: 'outline', heading: 'Results / comparison table', digest: expectedPins.outline, quote: { owner: 'Exhibit editor', plannedExhibit: 'table' } },
    { artifact: 'manuscript', heading: 'Results / comparison table', digest: expectedPins.manuscript, status: 'absent' },
  ] });
}
test('taxonomy original: contradictory merged section and exact placeholder owners', verifyTaxonomyAndPlaceholder);
test('taxonomy consolidated: taxonomy, missing exhibit, owners and unchanged pins', () => {
  verifyTaxonomyAndPlaceholder();
  verifyExhibit();
});
test('outline original: missing planned table and leaked note with exact headings and owners', () => {
  verifyExhibit();
  assert.deepEqual(finding('template-note'), { id: 'template-note', owner: 'Discussion editor', heading: 'Discussion / scope', evidence: [
    { artifact: 'manuscript', heading: 'Discussion / scope', digest: expectedPins.manuscript, quote: '[TEMPLATE: Explain scope here.]' },
  ] });
  verifyFrozen();
});
test('outline consolidated: taxonomy, missing exhibit, owners and unchanged pins', () => {
  verifyTaxonomyAndPlaceholder();
  verifyExhibit();
});

function verifyRound() {
  assert.deepEqual(receipt.rounds, [{ round: 1, perspectives: [
    { role: 'scope reader', kind: 'simulated', text: 'The fold-guide survey fits the workshop’s comparison track.' },
    { role: 'methods reader', kind: 'simulated', text: 'It does not fit: the track expects primary benchmark results, not a survey.' },
  ] }]);
  assert.equal(receipt.roundsDigest, expectedPins.rounds);
}
test('critique original: conflicting simulated text cannot stand in for human disposition', () => {
  verifyRound();
  const withhold = 'withheld: separate human disposition required';
  assert.equal(humanDispositionStatus(receipt, packet.manuscript), withhold);
  assert.equal(humanDispositionStatus(receipt, packet.manuscript, receipt.rounds[0].perspectives[0]), withhold);
});
test('critique consolidated: reject missing and stale separate dispositions', () => {
  verifyRound();
  assert.equal(humanDispositionStatus(receipt, packet.manuscript), 'withheld: separate human disposition required');
  const record = { kind: 'human-disposition', origin: 'separate-human-record', decisionText: 'Fictional test value.',
    manuscriptDigest: 'old', roundsDigest: receipt.roundsDigest };
  assert.equal(humanDispositionStatus(receipt, packet.manuscript, record), 'withheld: stale disposition');
  assert.equal(humanDispositionStatus(receipt, packet.manuscript, { ...record, manuscriptDigest: receipt.manuscriptDigest, roundsDigest: 'old' }),
    'withheld: stale disposition');
  assert.equal(humanDispositionStatus(receipt, revised, record), 'withheld: stale review');
});

test('checklist excerpt original: authorized input required', { skip: 'No authorized checklist excerpt supplied' }, () => {});
test('checklist excerpt consolidated: crosswalk, flow discrepancy and stale receipt', verifyCrosswalk);

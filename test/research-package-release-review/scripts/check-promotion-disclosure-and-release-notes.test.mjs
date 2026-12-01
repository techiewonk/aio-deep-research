import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { reviewDisclosure, reviewPromotion, reviewReleaseNotes } from '../../../skills/research-package-release-review/scripts/check-promotion-disclosure-and-release-notes.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');
const fixture = () => {
  const instructions = 'Sort paper squares by color before storing.\n';
  const dependenciesSha256 = digest('toy color key v1');
  return {
    candidate: { instructions, dependenciesSha256 },
    evaluated: { instructionsSha256: digest(instructions), dependenciesSha256 },
    archives: [{ instructions: Buffer.from(instructions) }],
    replay: { passed: true, beforeMisses: 3, afterMisses: 1, itemIds: ['practice-1'] },
    validation: { passed: true, frozen: true, itemIds: ['frozen-1'] },
    priorDigest: digest('prior toy release'),
  };
};
const first = (name, cb) => test(`F-366b3e1384d22f84 ${name}`, cb);

function rejectArchive(instructions) {
  const input = fixture();
  assert.equal(input.replay.passed, true);
  assert.equal(reviewPromotion(input).verdict, 'eligible-for-review');
  const result = reviewPromotion({ ...input, archives: [...input.archives, { instructions }] });
  assert.equal(result.verdict, 'withheld');
  assert.deepEqual(result.issues, [{ code: 'archive-instructions-mismatch', index: 1 }]);
  return result;
}

first('0d67191c original: lower misses do not excuse one build with old instructions', () => {
  const receipt = rejectArchive('Store paper squares in any order.\n');
  assert.equal(receipt.missesDeclined, true);
  assert.equal(receipt.maintenanceVerdict, 'withheld');
});
first('0d67191c consolidated: archive mismatch blocks passing replay', () => rejectArchive('Use the old color key.\n'));

first('1ad5c26a original: dependency-only change stales passing evidence', () => {
  const input = fixture();
  assert.equal(reviewPromotion(input).verdict, 'eligible-for-review');
  input.candidate.dependenciesSha256 = digest('toy color key v2');
  const receipt = reviewPromotion(input);
  assert.equal(receipt.verdict, 'withheld');
  assert.deepEqual(receipt.issues, [{ code: 'dependency-evidence-stale' }]);
});
first('1ad5c26a consolidated: archive mismatch blocks passing replay', () => rejectArchive('Group by size.\n'));

first('5ba8a067 original: passing replay and failed frozen validation retain prior digest', () => {
  const input = fixture();
  assert.equal(input.replay.passed, true);
  const receipt = reviewPromotion({ ...input, validation: { ...input.validation, passed: false } });
  assert.equal(receipt.verdict, 'withheld');
  assert.equal(receipt.retainedPriorDigest, input.priorDigest);
  assert.deepEqual(receipt.issues, [{ code: 'frozen-validation-not-passing' }]);
});
first('5ba8a067 consolidated: passing replay still cannot clear changed archive bytes', () => rejectArchive('Store before sorting.\n'));

first('80177809 original: draft A clears the comparison, archive B does not', () => {
  const input = fixture();
  assert.equal(reviewPromotion(input).verdict, 'eligible-for-review');
  const result = reviewPromotion({ ...input, archives: [{ instructions: 'Sort by size before storing.\n' }] });
  assert.equal(result.verdict, 'withheld');
  assert.deepEqual(result.issues, [{ code: 'archive-instructions-mismatch', index: 0 }]);
});
first('80177809 consolidated: a byte-only difference is still a mismatch despite passing replay', () => {
  rejectArchive(fixture().candidate.instructions.replace('\n', '\r\n'));
});

const second = (name, cb) => test(`F-0b5596915e17e5f2 ${name}`, cb);

second('de742738 original: a reused frozen item holds eligibility without editing the candidate', () => {
  const input = fixture();
  Object.freeze(input.candidate);
  assert.equal(reviewPromotion(input).verdict, 'eligible-for-review');
  const before = structuredClone(input.candidate);
  const receipt = reviewPromotion({ ...input, replay: { ...input.replay, itemIds: ['practice-1', 'frozen-1'] } });
  assert.equal(receipt.verdict, 'withheld');
  assert.deepEqual(receipt.issues, [{ code: 'validation-item-reused' }]);
  assert.deepEqual(input.candidate, before);
});
second('de742738 consolidated: disjoint passing trials cannot clear a mismatched archive', () => rejectArchive('Leave the squares unfiled.\n'));

const bundlePin = ({ prose, metadata }) => digest(JSON.stringify(['bundle', prose, metadata]));
function disclosureFixture(tree = ['Current record'], history = [['Past record']]) {
  const bundle = { prose: ['Use labeled trays.'], metadata: ['title=Toy tray guide'] };
  return { tree, history, bundle, expectedBundleRevision: bundlePin(bundle) };
}
const treeMarker = 'TOY_SECRET_LILAC';
const historyMarker = 'TOY_SECRET_AMBER';
const labMarker = 'TOY_LAB_COPPER';

second('01ca32dd original: separate scoped findings, one historical-only, and no mutation', () => {
  const input = disclosureFixture(['Current record', treeMarker], [['Past record'], [historyMarker]]);
  const before = structuredClone(input);
  const receipt = reviewDisclosure(input);
  assert.equal(receipt.readiness, 'blocked');
  assert.deepEqual(receipt.findings, {
    tree: [{ scope: 'tree', revision: digest(JSON.stringify(['tree', input.tree])), snapshotIndex: 0, entryIndex: 1, code: 'dummy-marker' }],
    history: [{ scope: 'history', revision: digest(JSON.stringify(['history', input.history[1]])), snapshotIndex: 1, entryIndex: 0, code: 'dummy-marker' }],
    prose: [], metadata: [],
  });
  assert.deepEqual(receipt.issues, ['dummy-markers-present']);
  assert.deepEqual(input, before);
  assert.ok(!JSON.stringify(receipt).includes(treeMarker));
  assert.ok(!JSON.stringify(receipt).includes(historyMarker));
});
second('01ca32dd consolidated: either snapshot scope independently blocks readiness without raw text', () => {
  for (const [scope, input, marker] of [
    ['tree', disclosureFixture([treeMarker]), treeMarker],
    ['history', disclosureFixture(undefined, [[historyMarker]]), historyMarker],
  ]) {
    const receipt = reviewDisclosure(input);
    assert.equal(receipt.readiness, 'blocked');
    assert.deepEqual(Object.keys(receipt.findings).filter(key => receipt.findings[key].length), [scope]);
    assert.ok(!JSON.stringify(receipt).includes(marker));
  }
});

function rescanFixture() {
  const input = disclosureFixture();
  const contaminated = { prose: [`Guide for ${labMarker}`], metadata: [`owner=${labMarker}`] };
  const metadataOnly = { ...contaminated, prose: input.bundle.prose };
  return { input, contaminated, metadataOnly };
}
second('5693b012 original: removing the lab name from prose alone does not clear metadata', () => {
  const { input, contaminated, metadataOnly } = rescanFixture();
  const scan = bundle => reviewDisclosure({ ...input, bundle, expectedBundleRevision: bundlePin(bundle) });
  const before = scan(contaminated);
  assert.equal(before.findings.prose.length, 1);
  assert.equal(before.findings.metadata.length, 1);
  const after = scan(metadataOnly);
  assert.equal(after.readiness, 'blocked');
  assert.deepEqual(after.findings.prose, []);
  assert.deepEqual(after.findings.metadata, [{ scope: 'metadata', revision: bundlePin(metadataOnly), snapshotIndex: 0, entryIndex: 0, code: 'dummy-marker' }]);
  assert.ok(!JSON.stringify(after).includes(labMarker));
});
second('5693b012 consolidated: only the rescanned clean candidate at its exact revision clears the hold', () => {
  const { input, metadataOnly } = rescanFixture();
  const dirtyPin = bundlePin(metadataOnly);
  const dirty = reviewDisclosure({ ...input, bundle: metadataOnly, expectedBundleRevision: dirtyPin });
  assert.equal(dirty.bundleRevision, dirtyPin);
  assert.deepEqual(dirty.issues, ['dummy-markers-present']);
  const stale = reviewDisclosure({ ...input, expectedBundleRevision: dirtyPin });
  assert.equal(stale.readiness, 'blocked');
  assert.deepEqual(stale.issues, ['bundle-revision-unverified']);
  const clean = reviewDisclosure(input);
  assert.equal(clean.bundleRevision, input.expectedBundleRevision);
  assert.equal(clean.readiness, 'fixture-clean');
  assert.deepEqual(clean.findings, { tree: [], history: [], prose: [], metadata: [] });
});

function rangeFixture() {
  const base = digest('toy base');
  const middle = digest('toy breaking change');
  const head = digest('toy docs change');
  return { base, head, changes: [
    { revision: middle, parent: base, kind: 'breaking', summary: 'Remove support for unlabeled trays.' },
    { revision: head, parent: middle, kind: 'docs', summary: 'Add a tray-label example to the guide.' },
  ], proposedBump: 'minor' };
}
second('38a056a2 original: propose a release note and flag the insufficient minor bump', () => {
  const input = rangeFixture();
  const before = structuredClone(input);
  const report = reviewReleaseNotes(input);
  assert.equal(report.status, 'draft-only');
  assert.equal(report.underreported, true);
  assert.equal(report.recommendation, 'major');
  assert.deepEqual(report.draft.map(row => row.note), ['Remove support for unlabeled trays.', 'Add a tray-label example to the guide.']);
  assert.deepEqual(input, before);
});
second('38a056a2 consolidated: trace the major recommendation to the range and reject a disconnected range', () => {
  const input = rangeFixture();
  const report = reviewReleaseNotes({ ...input, proposedBump: 'major' });
  assert.deepEqual(report, {
    status: 'draft-only', range: { base: input.base, head: input.head }, recommendation: 'major', underreported: false,
    draft: input.changes.map(({ revision, kind, summary }) => ({ revision, kind, note: summary })),
  });
  assert.equal(reviewReleaseNotes({ ...input, changes: input.changes.slice(1) }).status, 'range-unverified');
});

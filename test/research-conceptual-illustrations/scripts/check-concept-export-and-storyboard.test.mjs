import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkConceptFidelity, checkConceptStoryboard, retainCueCorrection } from
  '../../../skills/research-conceptual-illustrations/scripts/check-concept-export-and-storyboard.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = record => {
  const bytes = Buffer.from(JSON.stringify(record));
  return { bytes, sha256: sha(bytes) };
};
const reference = {
  kind: 'fixture-concept-reference', revision: 'brief-r1',
  components: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [],
};
const referencePin = pin(reference);
const inspect = draft => {
  const exportPin = pin(draft);
  const receipt = checkConceptFidelity({ referencePin, exportPin });
  assert.equal(receipt.referenceSha256, referencePin.sha256);
  assert.equal(receipt.referenceRevision, 'brief-r1');
  assert.equal(receipt.exportSha256, exportPin.sha256);
  assert.equal(receipt.disclosureMatches, true);
  return receipt;
};
const exported = {
  kind: 'fixture-concept-export', referenceSha256: referencePin.sha256,
  disclosure: 'Conceptual illustration — not empirical imagery',
  components: reference.components, edges: [],
};

test('fidelity receipt rejects a directed link where no direction or edge was approved', () => {
  assert.equal(inspect(exported).disposition, 'fixture-match');
  const edges = [{ from: 'a', to: 'b', directed: true }];
  const receipt = inspect({ ...exported, edges });
  assert.equal(receipt.disposition, 'rejected');
  assert.deepEqual(receipt.issues, [{ code: 'invented-edge', from: 'a', to: 'b', directed: true }]);
  const undirected = pin({ ...reference, edges: [{ from: 'b', to: 'a', directed: false }] });
  const changedDirection = checkConceptFidelity({ referencePin: undirected,
    exportPin: pin({ ...exported, edges, referenceSha256: undirected.sha256 }) });
  assert.deepEqual(changedDirection.issues.map(issue => issue.code), ['invented-edge', 'missing-edge']);
});

test('correct disclosure does not excuse an altered label, added component, or added link', () => {
  const components = [{ id: 'a', label: 'Alternate A' }, reference.components[1], { id: 'c', label: 'C' }];
  const receipt = inspect({ ...exported, components });
  assert.equal(receipt.disposition, 'rejected');
  assert.deepEqual(receipt.issues, [
    { code: 'altered-label', component: 'a', expected: 'A', actual: 'Alternate A' },
    { code: 'invented-component', component: 'c', label: 'C' },
  ]);
  const both = inspect({ ...exported, components, edges: [{ from: 'a', to: 'b', directed: true }] });
  assert.equal(both.disposition, 'rejected');
  assert.deepEqual(both.issues.map(issue => issue.code), ['altered-label', 'invented-component', 'invented-edge']);
});

const excerpts = {
  setup: 'Two trays hold tokens.', compare: 'Tray A holds fewer tokens than tray B.', end: 'The count is recorded.',
};
const sourcePin = pin({ revision: 'tokens-r1', excerpts });
const assets = Object.keys(excerpts).map((name, index) => ({
  sha256: sha(`fictional thumbnail ${name}`), locator: `panels:${index + 1}`, status: 'cleared',
}));
const clearance = entries => pin({ kind: 'fixture-scene-clearance', assets: entries });
const clearancePin = clearance(assets);
const sourcePins = [sourcePin];
const storyboard = (duration, compareText = excerpts.compare) => {
  const boundaries = duration === 45 ? [0, 20, 35, 45] : [0, 20, 60, 90];
  return { kind: 'fixture-concept-storyboard', duration, primarySha256: sourcePin.sha256,
    scenes: Object.entries(excerpts).map(([id, wording], index) => {
      const [from, to] = boundaries.slice(index, index + 2);
      const text = id === 'compare' ? compareText : wording;
      return { id, from, to, narration: { text, excerpt: id, sourceSha256: sourcePin.sha256 },
        caption: { text, from, to }, visual: { locator: assets[index].locator, assetSha256: assets[index].sha256 } };
    }) };
};
const check = (plan, pinForAssets = clearancePin) => checkConceptStoryboard({
  planPin: pin(plan), sourcePins, clearancePin: pinForAssets,
});
const unsupported = 'Tray A holds more tokens than tray B.';
const finding = { code: 'unsupported-narration', scene: 'compare', at: 20 };

test('45-second storyboard checks planned cues and rejects a reversed comparison at 00:20', () => {
  const receipt = check(storyboard(45, unsupported));
  assert.equal(receipt.timing, 'planned-only');
  assert.equal(receipt.duration, 45);
  assert.equal(receipt.disposition, 'rejected');
  assert.deepEqual(receipt.issues, [finding]);
  assert.deepEqual(receipt.cues.map(cue => [cue.from, cue.to, cue.visual.locator]),
    [[0, 20, 'panels:1'], [20, 35, 'panels:2'], [35, 45, 'panels:3']]);
  assert.deepEqual(receipt.cues.map(cue => cue.caption.text), [excerpts.setup, unsupported, excerpts.end]);
  assert.ok(receipt.cues.every(cue => cue.narration.sourceSha256 === sourcePin.sha256));
  assert.equal(check(storyboard(45)).disposition, 'fixture-checks-clear');
});

test('90-second handoff blocks independent comparison, caption gap, and asset issues', () => {
  const valid = check(storyboard(90));
  assert.equal(valid.duration, 90);
  assert.equal(valid.disposition, 'fixture-checks-clear');
  assert.deepEqual(valid.cues.map(({ caption }) => [caption.from, caption.to]), [[0, 20], [20, 60], [60, 90]]);
  const wrong = check(storyboard(90, unsupported));
  assert.equal(wrong.disposition, 'rejected');
  assert.deepEqual(wrong.issues, [finding]);

  const gap = storyboard(90);
  gap.scenes[1].caption.to -= 1;
  const gapReceipt = check(gap);
  assert.equal(gapReceipt.disposition, 'rejected');
  assert.deepEqual(gapReceipt.issues, [{ code: 'caption-coverage', scene: 'compare', at: 20 }]);

  const heldPin = clearance(assets.map((asset, index) => index === 2 ? { ...asset, status: 'held' } : asset));
  const held = check(storyboard(90), heldPin);
  assert.equal(held.clearanceSha256, heldPin.sha256);
  assert.equal(held.duration, 90);
  assert.equal(held.disposition, 'rejected');
  assert.deepEqual(held.issues, [{ code: 'uncleared-scene-asset', scene: 'end', at: 60 }]);

  const wrongLocator = storyboard(90);
  wrongLocator.scenes[2].visual.locator = assets[0].locator;
  assert.deepEqual(check(wrongLocator).issues, held.issues);
  const short = storyboard(90);
  short.scenes[2].to = short.scenes[2].caption.to = 89;
  assert.deepEqual(check(short).issues, [{ code: 'duration-mismatch', expected: 90, actual: 89 }]);
});

test('revised 00:20 cue retains rejection and correction against exact plan pins', () => {
  const draftPin = pin(storyboard(90, unsupported));
  const revised = { ...storyboard(90), revisesSha256: draftPin.sha256 };
  const revisedPin = pin(revised);
  const correct = current => retainCueCorrection({
    draftPin, revisedPin: current, sourcePins, clearancePin, sceneId: 'compare',
  });
  const receipt = correct(revisedPin);
  assert.equal(receipt.draftSha256, draftPin.sha256);
  assert.equal(receipt.revisedSha256, revisedPin.sha256);
  assert.equal(receipt.draftDisposition, 'rejected');
  assert.deepEqual(receipt.finding, finding);
  assert.equal(receipt.before.narration.text, unsupported);
  assert.equal(receipt.after.narration.text, excerpts.compare);
  assert.deepEqual(receipt.after.caption, { text: excerpts.compare, from: 20, to: 60 });
  assert.equal(receipt.revised.duration, 90);
  assert.equal(receipt.revised.disposition, 'fixture-checks-clear');
  assert.throws(() => correct(pin({ ...revised, revisesSha256: revisedPin.sha256 })), /linked, supported cue correction/);
  const moved = structuredClone(revised);
  moved.scenes[0].to = moved.scenes[0].caption.to = moved.scenes[1].from = moved.scenes[1].caption.from = 21;
  assert.equal(check(moved).disposition, 'fixture-checks-clear');
  assert.throws(() => correct(pin(moved)), /unchanged scene timing/);
});

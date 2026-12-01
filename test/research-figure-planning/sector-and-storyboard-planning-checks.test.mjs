import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkSectorTracks, checkStoryboard } from '../../skills/research-figure-planning/scripts/check-sector-track-and-storyboard-planning.mjs';

function pin(value) {
  const bytes = Buffer.from(JSON.stringify(value));
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}
const frozen = (sha256, value) => ({ sha256, bytes: Buffer.from(JSON.stringify(value)) });
const linked = (source, excerpt, text) => ({ sourceSha256: source.sha256, excerpt, text });
function storyboard(source, rows, ...otherSources) {
  const scenes = rows.map(([id, narration], i) => ({ id, from: i * 2, to: i * 2 + 2,
    narration, caption: { text: narration.text, from: i * 2, to: i * 2 + 2 } }));
  return { scenes, run: () => checkStoryboard({ planPin: pin({ primarySha256: source.sha256, scenes }),
    sourcePins: [source, ...otherSources] }) };
}
function assertConsolidated(draft) {
  const { scenes, run } = draft;
  assert.deepEqual(run().issues, []);
  scenes[0].frame ??= { statement: { ...scenes[0].narration } };
  scenes[0].narration.text += ' Always.';
  scenes[2].caption.to++;
  assert.deepEqual(run().issues, [
    { scene: scenes[0].id, code: 'unsupported-narration' },
    { scene: scenes[2].id, code: 'caption-outside-scene' },
  ]);
}

function trackPlan() {
  const sectors = [{ id: 'amber', length: 12 }, { id: 'birch', length: 7 }, { id: 'cedar', length: 4 }];
  const intervals = sectors.map(({ id, length }) => ({ id, start: 1, end: length }));
  return { basis: 'zero-based-half-open', sectors, tracks: [
    { id: 'outer', intervals }, { id: 'inner', intervals: structuredClone(intervals).reverse() },
  ] };
}
function motionDraft() {
  const line = 'The toy cart moves two meters each second.';
  const source = frozen('9f3501c3f98411f4b24d838b8f54ab51059e5fe87bf81036a3b89e40f8c19beb',
    { motion: { x0: 1, v: 2 }, excerpts: { motion: line } });
  const draft = storyboard(source, ['start', 'middle', 'end'].map(id => [id, linked(source, 'motion', line)]));
  for (const [i, scene] of draft.scenes.entries()) {
    const t = i * 2, position = [1, 5, 9][i];
    scene.frame = { t, position };
    Object.assign(scene.caption, { t, position, text: `At ${t} s: ${position} m.` });
  }
  return draft;
}
function processDraft() {
  const excerpts = { fold: 'Fold the toy card.', mark: 'Mark the fold.', file: 'File the marked card.' };
  const source = frozen('d9fc000b156e951d8d223f91a115861b5d0688d354f64ba5cce694bd0441c621',
    { order: ['fold', 'mark', 'file'], excerpts });
  return storyboard(source, Object.entries(excerpts).map(([id, value]) => [id, linked(source, id, value)]));
}
function lightDraft() {
  // Fictional comparison, not health guidance or a claim about actual products.
  const excerpts = { setup: 'In the toy model, two cards sit under the same lamp.',
    comparison: 'The card marked sunscreen has a lower toy light reading than the unmarked card.',
    limit: 'Only these two toy readings are compared.' };
  const source = frozen('fa50b2faa94d8b5285d287589f7aa83c001918d860d601f8ee292f958c627a2b', { excerpts });
  return storyboard(source, Object.entries(excerpts).map(([id, value]) => [id, linked(source, id, value)]));
}

test('F-3a0dadc952ff77db sectors original: align three and reject overflow', () => {
  const plan = trackPlan();
  assert.deepEqual(checkSectorTracks(pin(plan)).aligned, [
    { sector: 'amber', start: 1, end: 12, tracks: ['outer', 'inner'] },
    { sector: 'birch', start: 1, end: 7, tracks: ['outer', 'inner'] },
    { sector: 'cedar', start: 1, end: 4, tracks: ['outer', 'inner'] },
  ]);
  plan.tracks[1].intervals[0].end = 5;
  assert.throws(() => checkSectorTracks(pin(plan)), /outside sector cedar on inner/);
});

test('F-3a0dadc952ff77db sectors consolidated: basis, exact match, no wrapping', () => {
  const plan = trackPlan(), record = pin(plan);
  const receipt = checkSectorTracks(record);
  assert.equal(receipt.basis, 'zero-based-half-open');
  assert.equal(receipt.planSha256, record.sha256);
  plan.tracks[1].intervals[0].start = 0;
  assert.throws(() => checkSectorTracks(pin(plan)), /coordinates differ in cedar/);
  plan.tracks[1].intervals[0].end = 8;
  assert.throws(() => checkSectorTracks(pin(plan)), /outside sector cedar/);
  plan.basis = 'one-based';
  assert.throws(() => checkSectorTracks(pin(plan)), /coordinate basis/);
});

test('F-3a0dadc952ff77db motion original: equation positions and subtitle sync', () => {
  const draft = motionDraft();
  const baseline = draft.run();
  assert.deepEqual(baseline.issues, []);
  assert.deepEqual(baseline.timeline.map(({ t, position, expectedPosition }) => [t, position, expectedPosition]),
    [[0, 1, 1], [2, 5, 5], [4, 9, 9]]);
  draft.scenes[1].caption.text = 'At 4 s: 9 m.';
  assert.deepEqual(draft.run().issues, [{ scene: 'middle', code: 'motion-subtitle-mismatch' }]);
  draft.scenes[2].frame.position = 8;
  assert.deepEqual(draft.run().issues.at(-1), { scene: 'end', code: 'motion-position-mismatch' });
});

test('F-3a0dadc952ff77db motion consolidated: narration and caption span', () => assertConsolidated(motionDraft()));

test('F-3a0dadc952ff77db process original: reverse two captioned steps', () => {
  const draft = processDraft();
  assert.deepEqual(draft.run().issues, []);
  const { id, narration, caption } = draft.scenes[1];
  for (const [dest, src] of [[1, draft.scenes[2]], [2, { id, narration, caption }]]) {
    const scene = draft.scenes[dest];
    Object.assign(scene, { id: src.id, narration: src.narration, caption: { ...src.caption, from: scene.from, to: scene.to } });
  }
  assert.deepEqual(draft.run().issues, [{ scene: 'file', code: 'source-order-mismatch' },
    { scene: 'mark', code: 'source-order-mismatch' }]);
});

test('F-3a0dadc952ff77db process consolidated: narration and caption span', () => assertConsolidated(processDraft()));

test('F-3a0dadc952ff77db light original: linked comparison versus an absolute', () => {
  const draft = lightDraft();
  assert.deepEqual(draft.run().issues, []);
  draft.scenes[2].narration = { ...draft.scenes[1].narration, text: 'Sunscreen always blocks all light.' };
  assert.deepEqual(draft.run().issues, [{ scene: 'limit', code: 'unsupported-narration' }]);
});

test('F-3a0dadc952ff77db light consolidated: narration and caption span', () => assertConsolidated(lightDraft()));

function excerptDraft() {
  const setup = frozen('faa1e72245e5e5e6166be5c7425dcba076e5d5769a37fa67d9c791b45495d222',
    { excerpts: { setup: 'The toy tray starts with two blue tiles.' } });
  const observation = frozen('6830c4ecd3b0b036aaa078d4362ebd50d344ee5d98dbbcd8b364a820037fe2fb',
    { excerpts: { method: 'Move one blue tile to the second tray.', result: 'The first tray then holds one blue tile.' } });
  return { setup, observation, ...storyboard(setup, [
    ['setup', linked(setup, 'setup', 'The toy tray starts with two blue tiles.')],
    ['move', linked(observation, 'method', 'Move one blue tile to the second tray.')],
    ['result', linked(observation, 'result', 'The first tray then holds one blue tile.')],
  ], observation) };
}
function derivationDraft() {
  const excerpts = { start: 'Start with a*x = a*3.', divide: 'Divide both sides by a.', finish: 'Conclude x = 3.',
    nonzero: 'This division requires a != 0.' };
  const source = frozen('01cf11029011a1394e33e783ad0b7e9239152b1244d711fdbd52fc0eacc01148',
    { order: ['start', 'divide', 'finish'], requiredCaveat: { before: 'divide', excerpt: 'nonzero' }, excerpts });
  const draft = storyboard(source, ['start', 'divide', 'finish'].map(id => [id, linked(source, id, excerpts[id])]));
  return { ...draft, caveat: linked(source, 'nonzero', excerpts.nonzero) };
}

test('F-4d2c7fe9fd43ddda excerpts original: two sources, timed draft and uncited result', () => {
  const draft = excerptDraft();
  const receipt = draft.run();
  assert.deepEqual(receipt.issues, []);
  assert.equal(receipt.timing, 'planned-only');
  assert.deepEqual(receipt.timeline.map(({ scene, caption }) => [scene, caption.from, caption.to, caption.text]), [
    ['setup', 0, 2, 'The toy tray starts with two blue tiles.'],
    ['move', 2, 4, 'Move one blue tile to the second tray.'],
    ['result', 4, 6, 'The first tray then holds one blue tile.'],
  ]);
  assert.deepEqual(receipt.timeline.map(({ narration }) => narration.sourceSha256),
    [draft.setup.sha256, draft.observation.sha256, draft.observation.sha256]);
  const revisedBytes = pin({ excerpts: { result: 'No tiles remain.' } }).bytes;
  const staleSource = { ...draft.observation, bytes: revisedBytes };
  assert.throws(() => checkStoryboard({ planPin: pin({ primarySha256: draft.setup.sha256, scenes: draft.scenes }),
    sourcePins: [draft.setup, staleSource] }), /pin mismatch/);
  delete draft.scenes[2].narration.sourceSha256;
  draft.scenes[1].caption.to = 5;
  assert.deepEqual(draft.run().issues, [{ scene: 'move', code: 'caption-outside-scene' },
    { scene: 'result', code: 'unsupported-narration' }]);
});

test('F-4d2c7fe9fd43ddda excerpts consolidated: narration and caption span', () => assertConsolidated(excerptDraft()));

test('F-4d2c7fe9fd43ddda derivation original: require linked steps and nonzero caveat before division', () => {
  const draft = derivationDraft();
  assert.deepEqual(draft.run().issues, [{ scene: 'divide', code: 'missing-prior-caveat' }]);
  draft.scenes[1].frame = { caveat: draft.caveat };
  assert.deepEqual(draft.run().issues, [{ scene: 'divide', code: 'missing-prior-caveat' }]);
  draft.scenes[0].frame = { caveat: draft.caveat };
  assert.deepEqual(draft.run().issues, []);
  draft.scenes[1].narration = { ...draft.scenes[2].narration };
  assert.deepEqual(draft.run().issues, [{ scene: 'divide', code: 'missing-linked-step' }]);
  draft.scenes[1].frame.statement = linked({ sha256: '0'.repeat(64) }, 'divide', 'Divide both sides by a.');
  // The frame must cite the same pinned source, not just repeat the right sentence.
  assert.deepEqual(draft.run().issues, [{ scene: 'divide', code: 'missing-linked-step' }]);
  draft.scenes[1].frame.statement.sourceSha256 = draft.caveat.sourceSha256;
  assert.deepEqual(draft.run().issues, []);
});

test('F-4d2c7fe9fd43ddda derivation consolidated: narration and caption span', () => {
  const draft = derivationDraft();
  draft.scenes[0].frame = { caveat: draft.caveat, statement: { ...draft.scenes[0].narration } };
  assertConsolidated(draft);
});

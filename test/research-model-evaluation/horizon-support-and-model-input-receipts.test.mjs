import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { evaluateEventHorizons, auditTokenPair, auditCommunityLabels, prepareCohort, scoreHeldOutCohort,
  evaluateExtraction, auditEmbedding, recordDigest } from '../../skills/research-model-evaluation/scripts/check-horizon-support-and-model-input-receipts.mjs';
import { replayClauseRetrieval } from '../../skills/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.mjs';
import { survivalReplay as evalSurvivalReplay } from '../../skills/research-model-evaluation/scripts/survival-risk-ledger.mjs';
import { survivalReplay as statsSurvivalReplay, fixtures as survivalFixtures } from '../../skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

const origin = 'fixture enrollment day zero';
const eventFixture = {
  origin, horizons: [5, 8], forecastHorizon: 5,
  rows: [
    ['A', 1, 1, 8, [0.5, 0.125]], ['C', 2, 0, 6, [0.125, 0.25]],
    ['B', 3, 2, 9, [0.125, 0.5]], ['D', 4, 1, 3, [0.25, 0.25]],
    ['E', 6, 0, 5, [0.125, 0.125]], ['F', 7, 0, 2, [0.25, 0.125]],
  ].map(([id, exit, code, score, forecast]) => ({ id, origin, entry: 0, exit, code, score, forecast })),
};

test('Censoring-aware horizon labels, separate cause forecasts and reproducible ROC/AUC', () => {
  const bad = structuredClone(eventFixture);
  bad.rows[1].code = 99;
  assert.throws(() => evaluateEventHorizons(bad), /Invalid event code/);
  bad.rows[1].code = 0;
  bad.rows[1].origin = 'incompatible origin';
  assert.throws(() => evaluateEventHorizons(bad), /Inconsistent time origin/);
  bad.rows[1].origin = origin;
  const receipt = evaluateEventHorizons(bad);
  assert.equal(receipt.origin, origin);
  assert.match(receipt.calibration.rankScore, /calibration withheld/);
  const [supported, withheld] = receipt.horizons;
  assert.equal(supported.status, 'scored');
  assert.deepEqual(supported.earlyCensoring, ['C']);
  assert.deepEqual(supported.competingEvents, ['B']);
  assert.deepEqual(supported.causeOfInterest.cases.map(({ id, weight }) => [id, weight]), [['A', 1], ['D', 1.25]]);
  assert.deepEqual(supported.causeOfInterest.controls.map(r => r.id), ['E', 'F']);
  assert.deepEqual(supported.allEvents.cases.map(r => r.id), ['A', 'D', 'B']);
  assert.deepEqual(supported.causeOfInterest.points.map(p => p.threshold), [null, 8, 5, 3, 2]);
  supported.causeOfInterest.points.forEach(({ fpr, tpr }, i) => {
    const [x, y] = [[0, 0], [0, 4 / 9], [1 / 2, 4 / 9], [1 / 2, 1], [1, 1]][i];
    near(fpr, x); near(tpr, y);
  });
  near(supported.causeOfInterest.auc, 13 / 18);
  near(supported.allEvents.auc, 23 / 28);
  for (const { cases, controls, auc } of [supported.causeOfInterest, supported.allEvents]) {
    const pairs = cases.flatMap(a => controls.map(b => ({ weight: a.weight * b.weight,
      win: a.score === b.score ? 0.5 : Number(a.score > b.score) })));
    near(auc, pairs.reduce((s, p) => s + p.weight * p.win, 0) / pairs.reduce((s, p) => s + p.weight, 0));
  }
  near(supported.observed.cause1, 3 / 8);
  near(supported.observed.cause2, 5 / 24);
  near(supported.observed.allEvents, 7 / 12);
  assert.deepEqual(supported.forecasts.find(r => r.id === 'B'), { id: 'B', cause1: 0.125, cause2: 0.5, allEvents: 0.625 });
  assert.deepEqual([withheld.status, withheld.reason, withheld.causeOfInterest, withheld.allEvents, withheld.observed, withheld.forecasts],
    ['withheld', 'no usable follow-up at horizon', null, null, null, null]);
  const tie = structuredClone(eventFixture);
  tie.rows[0].score = 5;
  const [scoredTie] = evaluateEventHorizons(tie).horizons;
  near(scoredTie.causeOfInterest.auc, 11 / 18);
});

test('Fictional tokenizer/model receipt rejects stale pair and binds truncation and shuffled outputs', () => {
  const contract = { modelRevision: 'toy-paired-r2', tokenizerRevision: 'toy-lexical-r3', maxTokens: 3, width: 2 };
  const pair = { modelRevision: 'toy-paired-r2', tokenizerRevision: 'toy-lexical-r3' };
  const rows = [{ id: 'short', source: ' blue   tag ' }, { id: 'long', source: 'round green box near wall' }];
  const outputs = [
    { id: 'long', inputSha256: recordDigest(['toy-paired-r2', 'toy-lexical-r3', 'long', rows[1].source, 3, ['round', 'green', 'box']]), values: [0.2, 0.8] },
    { id: 'short', inputSha256: recordDigest(['toy-paired-r2', 'toy-lexical-r3', 'short', rows[0].source, 3, ['blue', 'tag']]), values: [0.9, 0.1] },
  ];
  assert.throws(() => auditTokenPair({ pair: { ...pair, tokenizerRevision: 'toy-lexical-r2' }, contract, rows, outputs }), /revision pair mismatch/);
  const receipt = auditTokenPair({ pair, contract, rows, outputs });
  assert.equal(receipt.kind, 'frozen fictional records; no inference');
  assert.deepEqual([receipt.modelRevision, receipt.tokenizerRevision], [pair.modelRevision, pair.tokenizerRevision]);
  assert.deepEqual(receipt.policy, { segmentation: 'trim then split on whitespace', maxTokens: 3,
    overlength: 'keep first maxTokens; discard suffix', padding: 'none' });
  assert.deepEqual(receipt.inputs.map(({ id, tokens, originalLength, removed }) => [id, tokens, originalLength, removed]),
    [['short', ['blue', 'tag'], 2, 0], ['long', ['round', 'green', 'box'], 5, 2]]);
  assert.deepEqual(receipt.outputShape, [2, 2]);
  assert.deepEqual(receipt.outputRows.map(r => [r.id, r.sourceOutputIndex, r.outputSha256]),
    [['short', 1, recordDigest(outputs[1].values)], ['long', 0, recordDigest(outputs[0].values)]]);
  assert.throws(() => auditTokenPair({ pair, contract, rows, outputs: [{ ...outputs[0], values: [2] }, outputs[1]] }), /row shape/);
  assert.throws(() => auditTokenPair({ pair, contract, rows, outputs: [{ ...outputs[0], inputSha256: outputs[1].inputSha256 }, outputs[1]] }), /binding mismatch/);
});

test('Invented catalog labels: split at study level and count two distinct coverage defects', () => {
  const vocabulary = [{ label: 'tilefolk', rank: 'group' }, { label: 'balcony-blue', rank: 'variant' }];
  const rows = [{ id: 'a', study: 'rack-study', split: 'train', label: 'tilefolk', rank: 'group' },
    { id: 'b', study: 'shelf-study', split: 'held-out', label: 'painted-frame', rank: 'variant' },
    { id: 'c', study: 'shelf-study', split: 'held-out', label: 'balcony-blue', rank: 'group' }];
  assert.throws(() => auditCommunityLabels([...rows, { ...rows[1], study: 'rack-study', id: 'dup' }], vocabulary), /study overlaps/);
  assert.deepEqual(auditCommunityLabels(rows, vocabulary), { total: 3, unmatchedCount: 1, rankMismatchCount: 1,
    unmatched: [{ id: 'b', label: 'painted-frame' }],
    rankMismatches: [{ id: 'c', label: 'balcony-blue', expected: 'variant', observed: 'group' }] });
});

const cohort = {
  encounters: [
    { id: 'train-one', patient: 'patient-a', split: 'train', cutoff: 5, outcome: 1 },
    { id: 'train-two', patient: 'patient-a', split: 'train', cutoff: 7, outcome: 0 },
    { id: 'held-one', patient: 'patient-b', split: 'held-out', cutoff: 5, outcome: 1 },
    { id: 'held-two', patient: 'patient-c', split: 'held-out', cutoff: 5, outcome: 0 },
  ],
  mapping: { revision: 'mapping-r2', codes: [{ code: 'TAG', field: 'tile-count' }] },
  features: [
    { id: 'kept', encounter: 'held-one', code: 'TAG', occurred: 3, available: 4, mappingRevision: 'mapping-r2', value: 3 },
    { id: 'late', encounter: 'held-one', code: 'TAG', occurred: 6, available: 6, mappingRevision: 'mapping-r2', value: 50 },
    { id: 'late-arrival', encounter: 'held-one', code: 'TAG', occurred: 4, available: 6, mappingRevision: 'mapping-r2', value: 60 },
    { id: 'stale', encounter: 'held-two', code: 'TAG', occurred: 3, available: 4, mappingRevision: 'mapping-r1', value: 100 },
  ],
};

test('Synthetic encounter overlap and stale or late features do not contribute to held-out calibration', () => {
  const duplicate = { ...cohort, encounters: [...cohort.encounters, { ...cohort.encounters[2], patient: 'patient-a', id: 'crossed' }] };
  assert.throws(() => prepareCohort(duplicate), /patient overlaps/);
  const heldOne = ['held-one', 'patient-b', 'held-out', 5, 'mapping-r2',
    [{ id: 'kept', field: 'tile-count', occurred: 3, available: 4, value: 3 }]];
  const heldTwo = ['held-two', 'patient-c', 'held-out', 5, 'mapping-r2', []];
  const predictions = [{ id: 'held-two', inputsSha256: recordDigest(heldTwo), probability: 0.25 },
    { id: 'train-one', probability: 0.1 }, { id: 'held-one', inputsSha256: recordDigest(heldOne), probability: 0.875 }];
  const stale = { ...predictions[0], inputsSha256: recordDigest([...heldTwo.slice(0, 4), 'mapping-r1', []]) };
  assert.throws(() => scoreHeldOutCohort(cohort, [stale, ...predictions.slice(1)]), /corrected held-out inputs/);
  const staleTiming = { ...predictions[2], inputsSha256: recordDigest([...heldOne.slice(0, 5),
    [...heldOne[5], { id: 'late', field: 'tile-count', occurred: 6, available: 6, value: 50 }]]) };
  assert.throws(() => scoreHeldOutCohort(cohort, [...predictions.slice(0, 2), staleTiming]), /corrected held-out inputs/);
  const receipt = scoreHeldOutCohort(cohort, predictions);
  assert.deepEqual(receipt.rejected, [{ id: 'late', reason: 'after prediction cutoff' },
    { id: 'late-arrival', reason: 'after prediction cutoff' }, { id: 'stale', reason: 'stale mapping cache' }]);
  assert.deepEqual(receipt.bins.map(r => [r.ids, r.n, r.averagePrediction, r.observedFraction]),
    [[['held-two'], 1, 0.25, 0], [['held-one'], 1, 0.875, 1]]);
  near(receipt.brier, (0.25 ** 2 + 0.125 ** 2) / 2);
});

test('Reuse frozen retrieval/grounding errors and add separate required-field validation', () => {
  const prior = replayClauseRetrieval();
  assert.deepEqual(prior.retrieval.find(r => r.id === 'q-lantern').missing, ['L2']);
  assert.equal(prior.retrieval.find(r => r.id === 'q-tray').recallAtK, 1);
  assert.equal(prior.answerSupport.rows.find(r => r.id === 'q-tray').reason, 'answer text not supported by cited clause');
  const result = evaluateExtraction([
    { id: 'q-lantern', fields: { item: 'lantern', day: 'Monday' } },
    { id: 'q-tray', fields: { item: 'tray' } },
  ], ['item', 'day'], { queryId: 'q-lantern', highestJudgedIds: ['L2'] });
  assert.deepEqual(result.query, { id: 'q-lantern', cutoff: 2, missingInTopK: ['L2'], highestJudgedIds: ['L2'], highestMisses: ['L2'] });
  assert.deepEqual(result.extraction, [{ id: 'q-lantern', missing: [], validShape: true },
    { id: 'q-tray', missing: ['day'], validShape: false }]);
});

// Deterministic point generator: the fixture seed selects the sign of the planted offsets.
// The two point clouds overlap; generation labels are never passed to the mapper.
const pointSeed = 42;
const centers = { red: [1, 1], blue: [1, 0.5] };
const heldPoints = [['A', 'red', [-1, -1]], ['B', 'blue', [1, -0.5]],
  ['C', 'blue', [-1, 0.5]], ['D', 'red', [1, 0]], ['E', 'red', [0, 2]]];
const heldVectors = heldPoints.map(([id, cloud, offset]) => ({ id,
  values: centers[cloud].map((c, j) => c + (pointSeed % 2 === 0 ? 1 : -1) * offset[j]) }));
const vectors = [{ id: 'train-left', values: [-2, -2] }, { id: 'train-right', values: [2, 2] }, ...heldVectors];
const embedding = {
  expectedRows: vectors.map(({ id }, i) => ({ id, split: i < 2 ? 'train' : 'held-out' })), vectors,
  declared: { extractorRevision: 'toy-meter-r1' }, expected: { extractorRevision: 'toy-meter-r1', pooling: 'toy-mean' },
  fitIds: ['train-left', 'train-right'], k: 1, seeds: [20, 11], tilts: [0.25, 2],
};

test('Precomputed non-biological vectors are ID-bound and provenance claims are checked, not inferred', () => {
  const swapped = [vectors[1], vectors[0], ...vectors.slice(2)];
  assert.throws(() => auditEmbedding({ ...embedding, vectors: swapped }), /Vector ID mismatch/);
  assert.throws(() => auditEmbedding({ ...embedding, declared: { pooling: 'toy-max' } }), /provenance mismatch/);
  assert.deepEqual(auditEmbedding({ ...embedding, declared: {} }).provenance, [
    { field: 'extractorRevision', status: 'unknown' }, { field: 'pooling', status: 'unknown' }]);
  assert.equal(auditEmbedding(embedding).provenance[1].status, 'unknown');
});

test('Train-only projection compares seeds, settings and baseline by held-out neighbor preservation', () => {
  assert.throws(() => auditEmbedding({ ...embedding, fitIds: ['train-left', 'A'] }), /exactly the training rows/);
  const result = auditEmbedding(embedding);
  const fit = { ids: ['train-left', 'train-right'], means: [0, 0], scales: [2, 2] };
  assert.deepEqual(result.fit, fit);
  const perturbed = { ...embedding, vectors: [...vectors.slice(0, -1), { id: 'E', values: [100, -100] }] };
  assert.deepEqual(auditEmbedding(perturbed).fit, fit);
  assert.deepEqual(result.reference.map(r => r.neighbors[0]), ['C', 'D', 'A', 'B', 'C']);
  assert.deepEqual(result.baseline.neighbors.map(r => r.neighbors[0]), ['C', 'D', 'A', 'B', 'A']);
  near(result.baseline.preservation.fraction, 4 / 5);
  assert.deepEqual(result.settings.map(s => [s.tilt, s.runs.map(r => r.seed)]), [[0.25, [20, 11]], [2, [20, 11]]]);
  assert.deepEqual(result.settings[1].runs[0].neighbors.map(r => r.neighbors[0]), ['B', 'C', 'B', 'B', 'D']);
  assert.deepEqual(result.settings[1].runs[1].neighbors.map(r => r.neighbors[0]), ['D', 'A', 'A', 'A', 'C']);
  assert.deepEqual(result.settings.map(s => s.runs.map(r => r.preservation.fraction)), [[4 / 5, 4 / 5], [1 / 5, 2 / 5]]);
  assert.deepEqual(result.settings.map(s => s.seedAgreement.fraction), [4 / 5, 0]);
  assert.equal(result.clustering.status, 'withheld');
});

test('Local survival-risk-ledger matches statistical-analysis survival contract and error behavior', () => {
  const inputs = [
    survivalFixtures.tied,
    survivalFixtures.multiTie,
    survivalFixtures.competing,
    survivalFixtures.delayed,
    { origin: eventFixture.origin, rows: eventFixture.rows.map(({ id, origin: rowOrigin, entry, exit, code }) => ({ id, origin: rowOrigin, entry, exit, code })) },
  ];
  for (const input of inputs) {
    for (const method of ['cumulative-incidence', 'km-all-events']) {
      const local = evalSurvivalReplay(input, method);
      const upstream = statsSurvivalReplay(input, method);
      assert.equal(local.ledgerSha256, upstream.ledgerSha256);
      assert.deepEqual(local.riskTable, upstream.riskTable);
      assert.deepEqual(local.curve, upstream.curve);
      assert.deepEqual(local, upstream);
    }
  }
  const invalidCases = [
    [{ origin: '', rows: survivalFixtures.tied.rows }, 'cumulative-incidence'],
    [survivalFixtures.competing, 'cause-specific-km-complement'],
    [{ origin: 'day-0', rows: [] }, 'cumulative-incidence'],
    [{ origin: survivalFixtures.tied.origin, rows: [survivalFixtures.tied.rows[0], survivalFixtures.tied.rows[0]] }, 'cumulative-incidence'],
    [{ origin: survivalFixtures.tied.origin, rows: [{ ...survivalFixtures.tied.rows[0], origin: 'other' }] }, 'cumulative-incidence'],
    [{ origin: survivalFixtures.tied.origin, rows: [{ ...survivalFixtures.tied.rows[0], entry: 3, exit: 2 }] }, 'cumulative-incidence'],
    [{ origin: survivalFixtures.tied.origin, rows: [{ ...survivalFixtures.tied.rows[0], code: 9 }] }, 'cumulative-incidence'],
    [{ origin: 'day-0', rows: [{ id: 'a', origin: 'day-0', entry: 1, exit: 3, code: 1 }] }, 'cumulative-incidence'],
  ];
  for (const [badInput, method] of invalidCases) {
    let localErr;
    let upstreamErr;
    assert.throws(() => evalSurvivalReplay(badInput, method), err => { localErr = err; return true; });
    assert.throws(() => statsSurvivalReplay(badInput, method), err => { upstreamErr = err; return true; });
    assert.equal(localErr.message, upstreamErr.message);
  }
});

test('Installed research-model-evaluation bundle executes evaluateEventHorizons offline without cross-skill imports', async () => {
  const projectDir = mkdtempSync(join(tmpdir(), 'aio-deep-research-eval-smoke-'));
  try {
    const cliPath = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));
    execFileSync(process.execPath, [cliPath, 'install', '--project', projectDir, 'research-model-evaluation'], {
      encoding: 'utf8',
    });
    const installedEntry = join(projectDir, '.agents', 'skills', 'research-model-evaluation', 'scripts', 'check-horizon-support-and-model-input-receipts.mjs');
    const mod = await import(pathToFileURL(installedEntry).href);
    const receipt = mod.evaluateEventHorizons(eventFixture);
    assert.equal(receipt.origin, origin);
    assert.equal(receipt.horizons[0].status, 'scored');
    near(receipt.horizons[0].causeOfInterest.auc, 13 / 18);
  } finally {
    rmSync(projectDir, { recursive: true, force: true });
  }
});

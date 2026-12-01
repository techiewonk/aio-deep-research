import { createHash } from 'node:crypto';
import { survivalReplay } from './survival-risk-ledger.mjs';
import { replayClauseRetrieval } from './check-subgroup-leakage-and-retrieval-evaluation-replays.mjs';

const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };
const text = x => typeof x === 'string' && x.trim().length > 0;
const tick = x => Number.isSafeInteger(x) && x >= 0;
const probability = x => Number.isFinite(x) && x >= 0 && x <= 1;
const sum = xs => xs.reduce((a, b) => a + b, 0);
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const recordDigest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function index(rows, key = 'id') {
  requireThat(Array.isArray(rows) && rows.length <= 256, 'Expected a bounded record list');
  const result = new Map();
  for (const row of rows) {
    const id = row?.[key];
    requireThat(text(id) && !result.has(id), `Invalid or duplicate ${key}`);
    result.set(id, row);
  }
  return result;
}

function checkGroups(rows, key) {
  const splits = new Map();
  for (const row of rows) {
    const id = row[key];
    requireThat(text(id) && ['train', 'held-out'].includes(row.split), `Invalid ${key} split record`);
    requireThat(!splits.has(id) || splits.get(id) === row.split, `${key} overlaps splits: ${id}`);
    splits.set(id, row.split);
  }
  requireThat(new Set(splits.values()).size === 2, 'Both splits are required');
}

function weightedRoc(cases, controls) {
  const caseWeight = sum(cases.map(r => r.weight));
  const controlWeight = sum(controls.map(r => r.weight));
  const selected = (rows, t) => sum(rows.filter(r => r.score >= t).map(r => r.weight));
  const thresholds = [...new Set([...cases, ...controls].map(r => r.score))].sort((a, b) => b - a);
  const points = [{ threshold: null, fpr: 0, tpr: 0 }, ...thresholds.map(threshold => ({ threshold,
    fpr: selected(controls, threshold) / controlWeight, tpr: selected(cases, threshold) / caseWeight }))];
  const auc = sum(points.slice(1).map((p, i) => (p.fpr - points[i].fpr) * (p.tpr + points[i].tpr) / 2));
  return { cases, controls, points, auc };
}

export function evaluateEventHorizons({ origin, rows, horizons, forecastHorizon }) {
  const subjects = index(rows);
  requireThat(rows.length > 0 && rows.every(r => r.entry === 0), 'Expected a fixed-origin cohort without delayed entry');
  // Reuse the owner-adjacent event encoding, time-origin checks and cumulative incidence.
  const incidence = survivalReplay({ origin, rows }, 'cumulative-incidence');
  requireThat(tick(forecastHorizon) && Array.isArray(horizons) && horizons.length > 0 && horizons.length <= 32 &&
    horizons.every(t => tick(t) && t > 0) && new Set(horizons).size === horizons.length, 'Invalid horizon contract');
  requireThat(rows.every(r => Number.isFinite(r.score) && Array.isArray(r.forecast) && r.forecast.length === 2 &&
    [...r.forecast].every(probability) && sum(r.forecast) <= 1), 'Expected rank scores and separate coherent cause forecasts');
  // Reverse KM: at tied times remove observed events before counting right censors.
  let g = 1;
  const censoringSteps = incidence.riskTable.map(({ time, atRisk, censored, cause1, cause2 }) => {
    const before = g;
    if (censored) g *= 1 - censored / (atRisk - cause1 - cause2);
    return { time, before, after: g };
  });
  const gAt = t => censoringSteps.findLast(step => step.time <= t)?.after ?? 1;
  const gBefore = new Map(censoringSteps.map(step => [step.time, step.before]));
  return { origin, ledgerSha256: incidence.ledgerSha256, censoringSteps,
    calibration: { rankScore: 'not a probability; calibration withheld', forecast: 'declared probabilities; not calibrated here' },
    horizons: horizons.map(horizon => {
      const earlyCensoring = rows.filter(r => r.exit <= horizon && r.code === 0).map(r => r.id);
      const competingEvents = rows.filter(r => r.exit <= horizon && r.code === 2).map(r => r.id);
      const withheld = reason => ({ horizon, status: 'withheld', reason, earlyCensoring, competingEvents,
        causeOfInterest: null, allEvents: null, observed: null, forecasts: null });
      const ctl = rows.filter(r => r.exit > horizon);
      if (!ctl.length || gAt(horizon) <= 0) return withheld('no usable follow-up at horizon');
      const interest = rows.filter(r => r.exit <= horizon && r.code === 1);
      if (!interest.length) return withheld('no observed cases of interest by horizon');
      const controls = ctl.map(({ id, score }) => ({ id, score, weight: 1 / gAt(horizon) }));
      const asCase = ({ id, score, exit }) => ({ id, score, weight: 1 / gBefore.get(exit) });
      const { incidence: [cause1, cause2] } = incidence.curve.findLast(s => s.time <= horizon);
      return { horizon, status: 'scored', earlyCensoring, competingEvents,
        causeOfInterest: weightedRoc(interest.map(asCase), controls),
        allEvents: weightedRoc([...interest, ...competingEvents.map(id => subjects.get(id))].map(asCase), controls),
        observed: { cause1, cause2, allEvents: cause1 + cause2 },
        forecasts: horizon === forecastHorizon ? rows.map(({ id, forecast: [cause1, cause2] }) =>
          ({ id, cause1, cause2, allEvents: cause1 + cause2 })) : null };
    }) };
}

export function tokenPairInputs(pair, contract, rows) {
  const { modelRevision, tokenizerRevision, maxTokens, width } = contract;
  requireThat(text(modelRevision) && text(tokenizerRevision) && pair.modelRevision === modelRevision &&
    pair.tokenizerRevision === tokenizerRevision, 'Tokenizer/model revision pair mismatch');
  requireThat(tick(maxTokens) && maxTokens > 0 && maxTokens <= 64 && tick(width) && width > 0 && width <= 64,
    'Invalid token or output bound');
  const inputs = [...index(rows).values()].map(({ id, source }) => {
    requireThat(text(source) && source.length <= 1024, 'Expected bounded fictional text');
    const original = source.trim().split(/\s+/u);
    const tokens = original.slice(0, maxTokens);
    return { id, originalLength: original.length, tokens, removed: original.length - tokens.length,
      inputSha256: recordDigest([modelRevision, tokenizerRevision, id, source, maxTokens, tokens]) };
  });
  requireThat(inputs.length > 0, 'No input records');
  return { modelRevision, tokenizerRevision, policy: { segmentation: 'trim then split on whitespace',
    maxTokens, overlength: 'keep first maxTokens; discard suffix', padding: 'none' }, inputs };
}

export function auditTokenPair({ pair, contract, rows, outputs }) {
  const receipt = tokenPairInputs(pair, contract, rows);
  const byId = index(outputs);
  requireThat(byId.size === rows.length, 'Output row count mismatch');
  const outputRows = receipt.inputs.map(({ id, inputSha256 }) => {
    const row = byId.get(id);
    requireThat(row?.inputSha256 === inputSha256, 'Output-to-input binding mismatch');
    requireThat(Array.isArray(row.values) && row.values.length === contract.width && [...row.values].every(Number.isFinite),
      'Output row shape mismatch');
    return { id, sourceOutputIndex: outputs.indexOf(row), inputSha256, outputSha256: recordDigest(row.values) };
  });
  return { kind: 'frozen fictional records; no inference', ...receipt, outputShape: [rows.length, contract.width], outputRows };
}

export function auditCommunityLabels(rows, vocabulary) {
  index(rows);
  checkGroups(rows, 'study');
  const byLabel = index(vocabulary, 'label');
  requireThat(vocabulary.length > 0 && vocabulary.every(r => text(r.rank)), 'Invalid vocabulary rank');
  const unmatched = [], rankMismatches = [];
  for (const { id, label, rank } of rows) {
    requireThat(text(label) && text(rank), 'Invalid declared label or rank');
    const known = byLabel.get(label);
    if (!known) unmatched.push({ id, label });
    else if (known.rank !== rank) rankMismatches.push({ id, label, expected: known.rank, observed: rank });
  }
  return { total: rows.length, unmatchedCount: unmatched.length, rankMismatchCount: rankMismatches.length, unmatched, rankMismatches };
}

export function prepareCohort({ encounters, features, mapping }) {
  const byEncounter = index(encounters);
  index(features);
  checkGroups(encounters, 'patient');
  requireThat(text(mapping.revision), 'A current mapping revision is required');
  const mapped = index(mapping.codes, 'code');
  requireThat(mapping.codes.every(r => text(r.field)), 'Missing mapped field');
  const states = new Map(encounters.map(r => {
    requireThat(tick(r.cutoff) && [0, 1].includes(r.outcome), 'Invalid encounter cutoff or label');
    return [r.id, []];
  }));
  const rejected = [];
  for (const r of features) {
    const e = byEncounter.get(r.encounter);
    requireThat(e && tick(r.occurred) && tick(r.available) && r.available >= r.occurred && Number.isFinite(r.value),
      'Invalid feature lineage');
    if (r.mappingRevision !== mapping.revision) rejected.push({ id: r.id, reason: 'stale mapping cache' });
    else if (r.occurred > e.cutoff || r.available > e.cutoff) rejected.push({ id: r.id, reason: 'after prediction cutoff' });
    else {
      requireThat(mapped.has(r.code), 'Unmapped feature code');
      states.get(e.id).push({ id: r.id, field: mapped.get(r.code).field, occurred: r.occurred, available: r.available, value: r.value });
    }
  }
  return { rejected, rows: encounters.map(({ id, patient, split, cutoff, outcome }) => {
    const kept = states.get(id).sort((a, b) => compareId(a.id, b.id));
    return { id, patient, split, cutoff, outcome, kept,
      inputsSha256: recordDigest([id, patient, split, cutoff, mapping.revision, kept]) };
  }) };
}

export function scoreHeldOutCohort(cohort, predictions) {
  const prepared = prepareCohort(cohort);
  const predictionsById = index(predictions);
  const encountered = new Set(prepared.rows.map(r => r.id));
  requireThat(predictions.every(p => encountered.has(p.id)), 'Prediction has no encounter');
  const eligible = prepared.rows.filter(r => r.split === 'held-out').map(({ id, outcome, inputsSha256 }) => {
    const p = predictionsById.get(id);
    requireThat(p?.inputsSha256 === inputsSha256, 'Prediction does not bind corrected held-out inputs');
    requireThat(probability(p.probability), 'Expected a probability');
    return { id, outcome, probability: p.probability };
  });
  const bins = [[0, 0.5], [0.5, 1]].map(([lo, hi]) => {
    const rows = eligible.filter(r => r.probability >= lo && (hi === 1 ? r.probability <= hi : r.probability < hi));
    return { lo, hi, n: rows.length, ids: rows.map(r => r.id),
      averagePrediction: rows.length ? sum(rows.map(r => r.probability)) / rows.length : null,
      observedFraction: rows.length ? sum(rows.map(r => r.outcome)) / rows.length : null };
  });
  return { ...prepared, eligible, bins, brier: sum(eligible.map(r => (r.probability - r.outcome) ** 2)) / eligible.length };
}

export function evaluateExtraction(extractions, requiredFields, { queryId, highestJudgedIds }) {
  const replay = replayClauseRetrieval();
  const query = replay.retrieval.find(r => r.id === queryId);
  const shapeIds = new Set(replay.retrieval.map(r => r.id));
  const supplied = index(extractions);
  requireThat(query && supplied.size > 0 && Array.isArray(requiredFields) && requiredFields.length > 0 &&
    requiredFields.length <= 32 && requiredFields.every(text) && new Set(requiredFields).size === requiredFields.length &&
    Array.isArray(highestJudgedIds) && highestJudgedIds.length > 0 && new Set(highestJudgedIds).size === highestJudgedIds.length &&
    highestJudgedIds.every(id => query.gold.includes(id)), 'Invalid frozen retrieval/shape contract');
  const extraction = extractions.map(({ id, fields }) => {
    requireThat(shapeIds.has(id) && fields && typeof fields === 'object' && !Array.isArray(fields), 'Invalid extraction record');
    const missing = requiredFields.filter(k => !Object.hasOwn(fields, k) || !text(fields[k]));
    return { id, missing, validShape: missing.length === 0 };
  });
  return { query: { id: query.id, cutoff: replay.k, missingInTopK: query.missing, highestJudgedIds,
    highestMisses: highestJudgedIds.filter(id => query.missing.includes(id)) }, extraction };
}

function embedRows(expectedRows, vectors, declared, expected) {
  index(expectedRows);
  index(vectors);
  requireThat(expectedRows.length === vectors.length && expectedRows.length > 0 &&
    vectors.every((r, i) => r.id === expectedRows[i].id), 'Vector ID mismatch in pinned row order');
  const fields = ['extractorRevision', 'pooling'];
  requireThat(fields.every(k => text(expected[k])), 'Missing pinned provenance contract');
  const provenance = fields.map(field => ({ field, status: !text(declared[field]) ? 'unknown' :
    declared[field] === expected[field] ? 'matches declaration' : 'mismatch' }));
  requireThat(!provenance.some(r => r.status === 'mismatch'), 'Extractor or pooling provenance mismatch');
  const rows = vectors.map(({ id, values }, i) => {
    requireThat(Array.isArray(values) && values.length === 2 && [...values].every(x => Number.isFinite(x) && Math.abs(x) <= 1e6),
      'Expected bounded two-coordinate vectors');
    return { id, values, split: expectedRows[i].split };
  });
  checkGroups(rows, 'id');
  return { rows, provenance, vectorsSha256: recordDigest(vectors.map(({ id, values }) => [id, values])) };
}

function neighbors(rows, transform, k) {
  const coords = rows.map(r => ({ id: r.id, coords: transform(r.values) }));
  const distance = (a, b) => sum(a.map((x, i) => (x - b[i]) ** 2));
  return coords.map(row => ({ id: row.id, neighbors: coords.filter(other => row.id !== other.id)
    .map(other => ({ id: other.id, distance: distance(row.coords, other.coords) }))
    .sort((a, b) => a.distance - b.distance || compareId(a.id, b.id)).slice(0, k).map(r => r.id) }));
}

function overlap(a, b, k) {
  const rows = a.map((r, i) => ({ id: r.id, shared: r.neighbors.filter(id => b[i].neighbors.includes(id)) }));
  return { rows, fraction: sum(rows.map(r => r.shared.length)) / (k * rows.length) };
}

export function auditEmbedding({ expectedRows, vectors, declared, expected, fitIds, k, seeds, tilts }) {
  const input = embedRows(expectedRows, vectors, declared, expected);
  const train = input.rows.filter(r => r.split === 'train');
  const held = input.rows.filter(r => r.split === 'held-out');
  requireThat(Array.isArray(fitIds) && fitIds.length === train.length && new Set(fitIds).size === train.length &&
    train.every(r => fitIds.includes(r.id)), 'Mapper fit must use exactly the training rows');
  requireThat(tick(k) && k > 0 && k < held.length, 'Invalid held-out neighbor count');
  requireThat(Array.isArray(seeds) && seeds.length === 2 && seeds.every(tick) && seeds[0] % 2 !== seeds[1] % 2 &&
    Array.isArray(tilts) && tilts.length === 2 && tilts.every(t => Number.isFinite(t) && t >= 0.01 && t <= 10) &&
    tilts[0] !== tilts[1], 'Expected two distinct toy settings and opposite-parity seeds');
  const means = [0, 1].map(j => sum(train.map(r => r.values[j])) / train.length);
  const scales = means.map((m, j) => Math.sqrt(sum(train.map(r => (r.values[j] - m) ** 2)) / train.length));
  requireThat(scales.every(x => x > 0), 'Constant training coordinate');
  const standardize = values => values.map((x, j) => (x - means[j]) / scales[j]);
  const reference = neighbors(held, standardize, k);
  const baseline = neighbors(held, values => [values[0]], k);
  const settings = tilts.map(tilt => {
    const runs = seeds.map(seed => {
      const signedTilt = seed % 2 === 0 ? tilt : -tilt;
      const projected = neighbors(held, values => {
        const [x, y] = standardize(values);
        return [x + signedTilt * y];
      }, k);
      return { seed, signedTilt, neighbors: projected, preservation: overlap(reference, projected, k) };
    });
    return { tilt, runs, seedAgreement: overlap(runs[0].neighbors, runs[1].neighbors, k) };
  });
  return { provenance: input.provenance, vectorsSha256: input.vectorsSha256, k, fit: { ids: train.map(r => r.id), means, scales },
    reference, baseline: { neighbors: baseline, preservation: overlap(reference, baseline, k) }, settings,
    clustering: { status: 'withheld', reason: 'no independent clustering evidence' } };
}

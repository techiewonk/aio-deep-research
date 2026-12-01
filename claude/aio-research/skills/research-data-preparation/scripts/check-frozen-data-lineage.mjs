import { sampleMatrixReceipt } from './check-workbook-join-climate-and-csv-lock.mjs';
import { annotationCrosswalk } from './check-projected-overlay-and-data-comparability.mjs';
import { codebook } from './check-codebook-matrix-and-semantic-round-trip.mjs';

const pinned = value => typeof value === 'string' && value.trim().length > 0;
const uniqueIndex = (rows, key) => {
  const index = new Map(rows.map(row => [row[key], row]));
  if (index.size !== rows.length || [...index.keys()].some(id => !pinned(id))) throw new Error(`Invalid or duplicate ${key}`);
  return index;
};

// One-row fictional park strips on the same unit grid; no resampling or real imagery.
export function compareStrips(before, after) {
  for (const scene of [before, after]) {
    if (!pinned(scene.revision) || scene.grid !== 'park-unit-v1' || !Number.isSafeInteger(scene.origin) ||
        !Number.isSafeInteger(scene.origin + scene.pixels.length) || !scene.pixels.every(({ red, nir, cloud }) =>
          [red, nir].every(n => Number.isFinite(n) && n >= 0 && n <= 1) && red + nir > 0 && typeof cloud === 'boolean')) {
      throw new Error('Invalid scene pin, grid, or spectral inputs');
    }
  }
  const rows = new Map();
  [before, after].forEach((scene, side) => scene.pixels.forEach((pixel, i) => {
    const x = scene.origin + i;
    if (!rows.has(x)) rows.set(x, [null, null]);
    const { red, nir, cloud } = pixel;
    rows.get(x)[side] = { column: i, red, nir, cloud };
  }));
  const index = ({ nir, red }) => (nir - red) / (nir + red);
  return { revisions: [before.revision, after.revision], grid: before.grid, origins: [before.origin, after.origin],
    index: '(nir-red)/(nir+red)', pixels: [...rows].sort(([a], [b]) => a - b).map(([x, [left, right]]) => {
      const status = !left || !right ? 'outside-overlap' : left.cloud || right.cloud ? 'cloud' : 'compared';
      return { x, left, right, status, delta: status === 'compared' ? index(right) - index(left) : null };
    }) };
}

export function pairedCodebook(inputs) {
  const base = codebook(inputs);
  const { receipt, fields } = JSON.parse(base.json);
  const markdown = [
    '# Toy codebook', '', `Output SHA-256: ${receipt.outputSha256}`,
    ...Object.entries(receipt.sources).map(([name, digest]) => `Source ${name} SHA-256: ${digest}`), '',
    '| Field ID | Field SHA-256 | Inputs | Unresolved codes | Derivation |', '| --- | --- | --- | --- | --- |',
    ...fields.map(f => `| ${f.id} | ${f.fieldSha256} | ${f.locators.join(', ')} | ${f.unresolved.join(', ') || 'none'} | ${f.expression ?? 'none'} |`), '',
    '## Output lineage', '',
    `Eligibility: ${receipt.filters[0].inputRows} input, ${receipt.filters[0].outputRows} retained.`,
    ...receipt.joins.map((j, i) => `Join ${i + 1}: ${j.matchedLeft} matched, ${j.unmatchedLeft} unmatched of ${j.worklist.leftRows}; ${j.worklist.outputRows} output rows.`),
    `Join export SHA-256: ${receipt.joinedExportSha256}`, '',
  ].join('\n');
  return { ...base, markdown };
}

export function traceReceipt(events, traces) {
  const byEvent = uniqueIndex(events, 'eventId');
  uniqueIndex(traces, 'locator');
  return traces.map(trace => {
    const event = byEvent.get(trace.eventId);
    if (!pinned(event?.locator)) throw new Error('Unpinned event link');
    const link = { eventId: trace.eventId, eventLocator: event.locator, waveformLocator: trace.locator,
      responseRevision: trace.responseRevision ?? null };
    if (!pinned(trace.responseRevision)) return { ...link, status: 'quarantined', reason: 'missing-response-revision', history: [] };
    if (!Number.isFinite(trace.gain) || trace.gain <= 0 || !trace.samples.length || !trace.samples.every(Number.isFinite)) {
      throw new Error('Invalid toy samples or gain');
    }
    const scaled = trace.samples.map(value => value * trace.gain);
    const samples = scaled.map(value => value - scaled[0]);
    if (!samples.every(Number.isFinite)) throw new Error('Invalid transformed samples');
    return { ...link, status: 'retained', history: [{ operation: 'scale', gain: trace.gain },
      { operation: 'subtract-first-scaled-sample', value: scaled[0] }], samples };
  });
}

// Timing fields are declared fixture values, not clock measurements. No correction or imputation is inferred.
export function waveformWindows({ revision, rateHz, expectedRateHz, expectedTrigger, trigger, samples, artifacts, windows }) {
  if (!pinned(revision) || ![rateHz, expectedRateHz].every(n => Number.isFinite(n) && n > 0) ||
      ![expectedTrigger, trigger].every(n => Number.isSafeInteger(n) && n >= 0 && n < samples.length) ||
      !Array.from(samples).every(n => n === null || Number.isFinite(n)) ||
      artifacts.some(i => !Number.isSafeInteger(i) || i < 0 || i >= samples.length)) throw new Error('Invalid signal metadata');
  uniqueIndex(windows, 'id');
  const errorSamples = trigger - expectedTrigger;
  const blockers = [...(rateHz !== expectedRateHz ? ['sample-rate-mismatch'] : []), ...(errorSamples ? ['event-offset'] : [])];
  const artifactSet = new Set(artifacts);
  const ledger = [];
  samples.forEach((value, index) => {
    const reasons = [...(value === null ? ['missing'] : []), ...(artifactSet.has(index) ? ['artifact'] : [])];
    if (reasons.length) ledger.push({ index, reasons });
  });
  const coverage = windows.map(({ id, start, end }) => {
    if (![start, end].every(Number.isSafeInteger) || start < 0 || start >= end || end > samples.length) throw new Error('Invalid window');
    const maskedIndices = ledger.filter(row => row.index >= start && row.index < end).map(row => row.index);
    return { id, start, end, maskedIndices };
  });
  return { revision, rateHz, expectedRateHz, trigger, expectedTrigger, errorSamples, errorSecondsOnDeclaredGrid: errorSamples / rateHz, blockers,
    missingCoverage: { missing: ledger.filter(row => row.reasons.includes('missing')).length, total: samples.length }, ledger, coverage,
    features: blockers.length ? [] : coverage.filter(w => !w.maskedIndices.length).map(w => ({ window: w.id,
      mean: samples.slice(w.start, w.end).reduce((a, b) => a + b, 0) / (w.end - w.start) })) };
}

const axes = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const periodicDistance = (a, b) => Math.abs((a - b) - Math.round(a - b));
const samePosition = (a, b, tolerance) => a.every((n, i) => periodicDistance(n, b[i]) <= tolerance);

// Only a unit cubic metric and a single periodically repeated site in each representation.
export function toyCrystalAudit(left, right, tolerance) {
  if (!(tolerance > 0 && tolerance < 0.01)) throw new Error('Invalid symmetry tolerance');
  const sites = [left, right].map(cell => {
    if (cell.metric !== 'unit-cubic' || cell.sites.length !== 1) throw new Error('Unsupported toy cell');
    const [site] = cell.sites;
    if (!pinned(site.species) || site.fractional.length !== 3 || !site.fractional.every(Number.isFinite)) throw new Error('Invalid site');
    return site;
  });
  const symmetry = sites.map(({ fractional }) => axes.reduce((count, order) => {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const transformed = [x, y, z].map((sign, i) => sign * fractional[order[i]]);
      if (samePosition(fractional, transformed, tolerance)) count++;
    }
    return count;
  }, 0));
  const [a, b] = sites;
  const occupancyIssue = sites.some(site => !Number.isFinite(site.occupancy) || site.occupancy <= 0 || site.occupancy > 1) || a.occupancy !== b.occupancy;
  return { sites, tolerance, symmetry, declaredSymmetryMatches: symmetry.every((count, i) => count === [left, right][i].declaredOperations),
    speciesMatch: a.species === b.species, positionsMatch: samePosition(a.fractional, b.fractional, tolerance), occupancyIssue };
}

export function accessionReceipt({ study, samples, platforms, matrix, catalog, term, date }) {
  if (!pinned(term) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Missing catalog receipt fields');
  uniqueIndex(catalog, 'id');
  const receipt = sampleMatrixReceipt({ study, samples, platforms, matrix });
  const bySample = uniqueIndex(samples, 'sample');
  const linked = receipt.linked.flatMap(link => {
    const sample = bySample.get(link.sample);
    const attemptedLabel = matrix[link.index].label;
    if (!pinned(sample.label) || sample.label !== attemptedLabel) {
      receipt.issues.push({ kind: 'label-mismatch', sample: sample.sample, expected: sample.label, actual: attemptedLabel });
      return [];
    }
    return [{ ...link, series: study.id, seriesRevision: study.revision, label: sample.label }];
  });
  return { query: { term, recordType: 'series', date }, seriesIds: catalog.filter(row => row.kind === 'series' && row.term === term).map(row => row.id),
    ...receipt, linked, counts: { ...receipt.counts, linked: linked.length, flaggedRows: matrix.length - linked.length } };
}

// Fictional metadata only: no sequences, organism-directed analysis, or external database access.
export function referenceReceipt({ release, source, organism, background, mappings, inputs, terms, usage }) {
  if (![release, source, organism].every(pinned)) throw new Error('Unpinned reference');
  const decisions = inputs.map(input => {
    const matches = mappings.filter(row => row.alias === input && row.release === release && row.source === source);
    const candidates = [...new Set(matches.filter(row => row.organism === organism).map(row => row.id))];
    if (candidates.some(id => !pinned(id))) throw new Error('Missing stable ID');
    const status = candidates.length > 1 ? 'ambiguous' : candidates.length === 1 ? 'mapped' : matches.length ? 'species-mismatch' : 'unmapped';
    return { input, status, candidates, organism, release, source };
  });
  const exportStatus = usage === 'fictional-fixture-only' ? 'fixture-only' : 'blocked-unrecorded-terms';
  if (!Array.isArray(background) || !background.length) return { release, source, organism, decisions, exportStatus, summary: null, reason: 'missing-background' };
  const universe = new Set(background);
  if (universe.size !== background.length || !background.every(pinned)) throw new Error('Invalid reference universe');
  for (const row of decisions) if (row.status === 'mapped' && !universe.has(row.candidates[0])) row.status = 'outside-background';
  const accepted = [...new Set(decisions.filter(row => row.status === 'mapped').map(row => row.candidates[0]))];
  const counts = terms.map(({ organismId, referenceId, members }) => {
    if (![organismId, referenceId].every(pinned) || organismId === referenceId) throw new Error('Missing distinct term identities');
    const eligible = new Set(members.filter(id => universe.has(id)));
    return { organismId, referenceId, acceptedInTerm: accepted.filter(id => eligible.has(id)).length,
      termDenominator: eligible.size, acceptedDenominator: accepted.length, universeDenominator: universe.size };
  });
  return { release, source, organism, decisions, exportStatus, summary: { background: [...universe], accepted,
    distinctAccepted: accepted.length, counts } };
}

export function retiredAliasReceipt(records, plan) {
  const result = annotationCrosswalk(records, plan);
  return { ...result, status: result.candidateState === 'multiple' ? 'ambiguous' : result.candidateState === 'one' ? 'single-candidate' : 'unmapped' };
}

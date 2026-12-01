import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Two fictional school transport surveys. Rules are item- and release-specific.
const releases = {
  'A@2040': { country: 'A', wave: 1, year: 2040, design: ['w1', 'zone', 'school'], items: {
    commute: { field: 'bus_now', vintage: 2040, match: 'exact', sentinel: { '-9': 'refusal' }, provenance: 'A@2040/codebook#bus_now' },
    duration: { field: 'trip_min', vintage: 2040, match: 'exact', sentinel: {}, provenance: 'A@2040/codebook#trip_min' },
    clubs: { field: 'clubs', vintage: 2040, match: 'exact', sentinel: {}, provenance: 'A@2040/codebook#clubs' },
  } },
  'B@2041': { country: 'B', wave: 2, year: 2041, design: ['weightB', 'region', 'campus'], items: {
    commute: { field: 'bus_typical', vintage: 2041, match: 'exact', sentinel: { '-9': 'inapplicable', '-8': 'refusal' }, provenance: 'B@2041/codebook#bus_typical' },
    duration: { field: 'all_trips_min', vintage: 2041, match: 'approximate', sentinel: {}, provenance: 'B@2041/codebook#all_trips_min' },
    clubs: { field: null, vintage: 2041, match: 'unavailable', sentinel: {}, provenance: 'B@2041/codebook#coverage' },
  } },
};
const surveyRows = [
  { release: 'A@2040', id: 'p1', wave: 1, bus_now: 1, w1: 2, zone: 'z', school: 's1' },
  { release: 'A@2040', id: 'p2', wave: 1, bus_now: 0, w1: 1, zone: 'z', school: 's2' },
  { release: 'A@2040', id: 'p3', wave: 1, bus_now: -9, w1: 5, zone: 'z', school: 's2' },
  { release: 'B@2041', id: 'p1', wave: 2, bus_typical: 1, weightB: 1, region: 'r', campus: 'c1' },
  { release: 'B@2041', id: 'p2', wave: 2, bus_typical: 0, weightB: 3, region: 'r', campus: 'c2' },
  { release: 'B@2041', id: 'p3', wave: 2, bus_typical: -9, weightB: 4, region: 'r', campus: 'c2' },
  { release: 'B@2041', id: 'p4', wave: 2, bus_typical: -8, weightB: 1, region: 'r', campus: 'c2' },
];

export function surveyHandoff({ item = 'commute', duplicate = false, staleVintage = false } = {}) {
  const crosswalk = Object.entries(releases).map(([release, def]) => ({ release, ...def.items[item] }));
  if (crosswalk.some(entry => !entry.provenance)) throw new Error('missing crosswalk provenance');
  const rows = duplicate ? [...surveyRows, surveyRows[0]] : surveyRows;
  const seen = new Set();
  for (const row of rows) {
    const def = releases[row.release];
    if (def.wave !== row.wave) throw new Error('wrong wave');
    const key = JSON.stringify([def.country, row.id, row.wave]);
    if (seen.has(key)) throw new Error('duplicate respondent-wave key');
    seen.add(key);
  }
  if (staleVintage) crosswalk[1].vintage -= 1;
  if (crosswalk.some(entry => entry.vintage !== releases[entry.release].year)) {
    return { crosswalk, compared: false, reason: 'vintage-mismatch', estimates: [] };
  }
  if (crosswalk.some(entry => entry.match !== 'exact')) {
    return { crosswalk, compared: false, reason: 'non-equivalent-item', estimates: [] };
  }
  const estimates = crosswalk.map(entry => {
    const def = releases[entry.release];
    const [weight, strata, cluster] = def.design;
    const records = rows.filter(row => row.release === entry.release).map(row => {
      const raw = row[entry.field];
      const missing = entry.sentinel[raw] ?? null;
      if (!missing && raw !== 0 && raw !== 1) throw new Error('unmapped item response');
      if (!Number.isFinite(row[weight]) || row[weight] <= 0 || !row[strata] || !row[cluster]) {
        throw new Error('invalid design fields');
      }
      return { id: row.id, wave: row.wave, raw, missing, value: missing ? null : raw,
        weight: row[weight], stratum: row[strata], cluster: row[cluster] };
    });
    const included = records.filter(row => row.value !== null);
    const weightedN = included.reduce((sum, row) => sum + row.weight, 0);
    const weightedYes = included.reduce((sum, row) => sum + row.weight * row.value, 0);
    return { release: entry.release, design: { weight, strata, cluster }, records,
      presented: records.length, n: included.length, weightedN, weightedYes,
      estimate: weightedN ? weightedYes / weightedN : null };
  });
  return { crosswalk, compared: false, reason: 'different-collection-years', estimates };
}

const instrument = { revision: 'toy-transport-questionnaire@1', prompts: [
  ['A', 'The bus stop is easy to find.'], ['B', 'The bus instructions are hard to follow.'],
  ['C', 'The bus times are easy to read.'],
] };

// Only the fictional scoringReport fields consumed by this handoff, not a scoring or diagnostics engine.
const scoringFixture = Object.freeze({
  scoring: Object.freeze({
    revision: '1.0.0', min: 1, max: 5, minAnswered: 2, reverseItem: 'B',
    items: Object.freeze(['A', 'B', 'C']), method: 'mean-of-answered-keyed-items',
  }),
  rules: Object.freeze({ alphaFloor: 0.70, minPairs: 5, discriminationFloor: 0.20 }),
  scored: Object.freeze([
    ['p1', 5, [1, 1, 5], 3, 7 / 3],
    ['p2', 4, [2, 2, 4], 3, 8 / 3],
    ['p3', 3, [3, 3, 3], 3, 3],
    ['p4', 2, [4, 4, 2], 3, 10 / 3],
    ['p5', 1, [5, 5, 1], 3, 11 / 3],
    ['p6', 2, [4, 4, 2], 3, 10 / 3],
    ['p7', 4, [2, 2, null], 2, 2],
    ['p8', null, [3, null, null], 1, null],
  ].map(([id, rawReverse, keyed, answered, score]) =>
    Object.freeze({ id, rawReverse, keyed: Object.freeze(keyed), answered, score }))),
  excludedIds: Object.freeze(['p8']),
  reliability: Object.freeze({
    n: 6, ids: Object.freeze(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']), cronbachAlpha: -3,
    status: 'unreliable-in-fixture', withoutC: 1,
    suspect: Object.freeze({ item: 'C', exposed: 8, paired: 6, discrimination: -1, status: 'negative-discrimination' }),
  }),
});

export function scoringHandoff() {
  const base = scoringFixture;
  const flagged = base.scored.find(row => row.id === 'p7');
  if (flagged.score === null || base.reliability.ids.includes(flagged.id)) throw new Error('fixture changed');
  const excluded = [...base.excludedIds.map(id => ({ id, reason: 'too-few-answered' })),
    { id: flagged.id, reason: 'fixture quality flag' }];
  const instrumentDigest = digest({ instrument, scoring: base.scoring, diagnosticRules: base.rules });
  const inputDigest = digest({ instrumentDigest, rows: base.scored, excluded });
  const eligible = base.scored.filter(row => !excluded.some(decision => decision.id === row.id));
  return { instrumentDigest, inputDigest, excluded, reversed: base.scored.map(row => [row.id, row.rawReverse, row.keyed[1]]),
    reliability: { ...base.reliability, ids: [...base.reliability.ids], suspect: { ...base.reliability.suspect },
      instrumentDigest, inputDigest },
    sampleTable: { instrumentDigest, inputDigest, presented: base.scored.length, scored: eligible.length,
      excluded: excluded.length, reliabilityN: base.reliability.n, scoreSum: eligible.reduce((acc, row) => acc + row.score, 0) } };
}

export function verifySampleTable(candidate, expected) {
  for (const key of ['instrumentDigest', 'inputDigest', 'presented', 'scored', 'excluded', 'reliabilityN', 'scoreSum']) {
    if (candidate[key] !== expected[key]) throw new Error(`sample table mismatch: ${key}`);
  }
  if (candidate.scored + candidate.excluded !== candidate.presented) throw new Error('denominator mismatch');
}

// A frozen administrative table. Missing group, empty string and unmatched lookup are distinct.
const entries = [
  ['a', 4], ['a', 8], ['a', null], ['a', 1], ['a', 10], ['a', 2],
  ['b', 6], ['b', null], [null, 8], ['', 10], ['unknown', 12],
];
const labels = { a: 'standard', b: 'special', '': 'blank-tag' };

export function materialize({ partitions = 1, faultyMerge = false } = {}) {
  if (![1, 2, 3].includes(partitions)) throw new Error('unsupported fixture partition count');
  const kept = entries.flatMap(([key, raw], index) => raw === null || raw >= 4 ? [{
    index, key, derived: raw === null ? null : raw / 2,
    label: key !== null && Object.hasOwn(labels, key) ? labels[key] : null,
  }] : []);
  const aggregate = (map, key, delta) => {
    const prev = map.get(key) ?? { key, rows: 0, valid: 0, sum: 0 };
    map.set(key, { key, rows: prev.rows + delta.rows, sum: prev.sum + delta.sum,
      valid: faultyMerge && delta.valid > 0 && prev.valid > 0 ? delta.valid : prev.valid + delta.valid });
  };
  const combined = new Map();
  for (let part = 0; part < partitions; part += 1) {
    const partial = new Map();
    for (const row of kept.filter(row => row.index % partitions === part)) {
      // Local aggregation must be correct even in the faulty-merge control.
      const prev = partial.get(row.key) ?? { rows: 0, valid: 0, sum: 0 };
      partial.set(row.key, { rows: prev.rows + 1, valid: prev.valid + Number(row.derived !== null),
        sum: prev.sum + (row.derived ?? 0) });
    }
    for (const [key, delta] of partial) aggregate(combined, key, delta);
  }
  const groups = [...new Set(kept.map(row => row.key))].map(key => {
    const group = combined.get(key);
    return { ...group, mean: group.valid ? group.sum / group.valid : null };
  });
  return { mode: { partitions, runtime: process.versions.node, ruleRevision: 'administrative-totals@1',
    inputDigest: digest({ entries, labels }) },
  output: { kept, groups, unmatched: kept.filter(row => row.key !== null && row.label === null).map(row => row.key) } };
}

export function checkMaterializations(serial, candidate) {
  if (serial.mode.inputDigest !== candidate.mode.inputDigest || serial.mode.ruleRevision !== candidate.mode.ruleRevision) {
    throw new Error('materialization input or rule revision mismatch');
  }
  if (digest(serial.output.groups.map(row => [row.key, row.valid])) !==
      digest(candidate.output.groups.map(row => [row.key, row.valid]))) throw new Error('group denominator mismatch');
  if (digest(serial.output) !== digest(candidate.output)) throw new Error('materialized output mismatch');
}

export function observedPeak(capKiB) {
  const peakKiB = process.resourceUsage().maxRSS;
  if (!(Number.isFinite(peakKiB) && peakKiB > 0 && Number.isFinite(capKiB) && capKiB > 0)) {
    throw new Error('missing peak reading or invalid cap');
  }
  return { peakKiB, capKiB, scope: 'test-process-lifetime', overCap: peakKiB > capKiB };
}

export function rankToyReferences() {
  const query = [40, 30, 30];
  const references = [
    { accession: 'pattern-01', revision: '2', evidence: 'observed', bins: [40, 31, 29] },
    { accession: 'pattern-02', revision: '4', evidence: 'predicted', bins: [40, 31, 28] },
  ];
  const normalized = bins => {
    const sum = bins.reduce((acc, bin) => acc + bin, 0);
    return bins.map(bin => bin / sum);
  };
  const target = normalized(query);
  const ranked = references.map(ref => ({ ...ref, score: 1 - normalized(ref.bins).reduce((distance, bin, i) =>
    distance + Math.abs(bin - target[i]), 0) / 2 })).sort((a, b) => b.score - a.score || a.accession.localeCompare(b.accession));
  const margin = ranked[0].score - ranked[1].score;
  return { preprocessing: 'fixed-bin-sum-normalization@1', scoring: '1-total-variation@1', margin,
    ambiguityMargin: 0.01, assignment: margin <= 0.01 ? null : ranked[0].accession, ranked };
}

const manifest = { 'source-1.json': 'sample-1', 'source-2.json': 'sample-2' };
const numericFiles = [
  { source: 'source-1.json', sample: 'sample-1', id: 'f1', retention: 2, retentionUnit: 'min', massAxis: 10, confidence: 'unreviewed' },
  { source: 'source-2.json', sample: 'sample-2', id: 'f2', retention: 45, retentionUnit: 's', massAxis: 11, confidence: 'tentative' },
];

export function featureExport(scenario = 'valid') {
  const files = numericFiles.map(file => ({ ...file }));
  if (scenario === 'collision') files[1].sample = files[0].sample;
  if (scenario === 'swap') [files[0].sample, files[1].sample] = [files[1].sample, files[0].sample];
  const collisions = files.filter((file, i) => files.some((other, j) => i !== j && other.sample === file.sample))
    .map(file => file.source);
  const mismatches = files.filter(file => file.sample !== manifest[file.source]).map(file => file.source);
  const accepted = collisions.length || mismatches.length ? [] : files.map(file => ({ ...file,
    massAxisUnit: 'toy mass-axis unit', retentionSeconds: file.retention * (file.retentionUnit === 'min' ? 60 : 1),
    normalizedRetentionUnit: 's', sourceDigest: digest(file) }));
  return { collisions, mismatches, serialized: accepted.length ? JSON.stringify(accepted) : null };
}

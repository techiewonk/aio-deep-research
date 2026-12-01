// Synthetic, in-memory discovery receipts. No retrieval or authorization logic.
import { createHash } from 'node:crypto';

const requireThat = (condition, reason) => { if (!condition) throw new TypeError(reason); };
const text = value => typeof value === 'string' && value.trim().length > 0;

function isoDay(value) {
  requireThat(typeof value === 'string', 'day must be a string');
  const day = value.replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, '$3-$2-$1');
  const ms = Date.parse(day);
  requireThat(/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(ms) &&
    new Date(ms).toISOString().slice(0, 10) === day, 'invalid day');
  return day;
}

export function coverageReceipt(query, records) {
  requireThat(text(query?.id) && text(query?.expression), 'query provenance required');
  return records.map(({ doi, source, metadata }) => {
    requireThat(/^10\.\d{4,9}\/\S+$/.test(doi) && text(source), 'identifier and source required');
    const [bbox, dates] = metadata.format === 'named' ? [
      ['west', 'south', 'east', 'north'].map(key => metadata.bounds[key]), metadata.dates,
    ] : metadata.format === 'delimited' ? [
      metadata.bounds.split(';').map(token => token.trim() === '' ? NaN : Number(token)),
      metadata.dates.split('/'),
    ] : [];
    requireThat(bbox?.length === 4 && bbox.every(Number.isFinite) && dates?.length === 2, 'invalid extent');
    const [w, s, e, n] = bbox;
    requireThat(w >= -180 && e <= 180 && w <= e && s >= -90 && n <= 90 && s <= n, 'unsupported bounds');
    const [start, end] = dates.map(isoDay);
    requireThat(start <= end, 'inverted date range');
    return { doi, source, query: { ...query }, original: structuredClone(metadata), normalized: { bbox, start, end } };
  });
}

const states = new Set(['reported', 'suppressed', 'unreported', 'out-of-coverage']);
const count = value => Number.isSafeInteger(value) && value >= 0;
function cell(row) {
  requireThat(states.has(row.state) && (row.state === 'reported' ? count(row.value) : row.value === null),
    'numeric values are allowed only for reported cells');
  return { ...row };
}

export function cohortRate(enrollment, completion) {
  for (const row of [enrollment, completion]) {
    requireThat(count(row.denominator) && text(row.eligibility) && text(row.cohort), 'missing cohort definition');
  }
  requireThat(count(completion.numerator) && completion.numerator <= completion.denominator, 'invalid completion count');
  const comparable = enrollment.cohort === completion.cohort && enrollment.eligibility === completion.eligibility &&
    enrollment.denominator === completion.denominator;
  return { enrollment: { ...enrollment }, completion: { ...completion },
    commonRate: comparable && completion.denominator > 0 ? completion.numerator / completion.denominator : null,
    reason: !comparable ? 'different-cohort-or-denominator' : completion.denominator === 0 ? 'zero-denominator' : null };
}

export function campusCoverage(rows, { mirror, primary, regimes, mirrorLimits }) {
  const keys = new Set();
  requireThat(text(mirror) && text(primary) && text(mirrorLimits) && regimes.length === 2 &&
    regimes.every(r => text(r.id) && Number.isSafeInteger(r.from)) &&
    regimes[0].from < regimes[1].from && regimes[0].id !== regimes[1].id, 'invalid coverage regime');
  return { mirror, primary, mirrorLimits, break: { year: regimes[1].from, before: regimes[0].id, after: regimes[1].id },
    rows: rows.map(row => {
      const key = JSON.stringify([row.branch, row.year]);
      requireThat(text(row.branch) && Number.isSafeInteger(row.year) && row.year >= regimes[0].from && !keys.has(key),
        'invalid or duplicate branch-period');
      keys.add(key);
      return { ...cell(row), regime: row.year >= regimes[1].from ? regimes[1].id : regimes[0].id };
    }) };
}

export function earningsCrosswalk(rows) {
  return rows.map(row => {
    requireThat(text(row.field) && text(row.cohort) && text(row.anchor) && text(row.unit) &&
      Number.isSafeInteger(row.horizonYears) && row.horizonYears > 0, 'incomplete earnings definition');
    return cell(row); // Never aggregate on the display label.
  });
}

export function reportedCoverage(rows) {
  const preserved = rows.map(cell);
  return { rows: preserved, denominator: { cells: preserved.filter(row => row.state === 'reported').length,
    scope: 'reported cells only, including reported zero; not all eligible cohorts or people' } };
}

function fixedId(id, width) {
  requireThat(typeof id === 'string' && Number.isSafeInteger(width) && id.length === width && /^\d+$/.test(id),
    'expected fixed-width string identifier');
  return id;
}

export function schoolRelease(row, dictionaries) {
  requireThat(row.grain === 'school', 'not school grain');
  const dictionary = dictionaries.find(d => d.year === row.year);
  requireThat(dictionary && text(dictionary.revision) && Object.hasOwn(dictionary.aliases, row.field), 'field not declared for year');
  return { ...row, id: fixedId(row.id, dictionary.idWidth), canonicalField: dictionary.aliases[row.field],
    dictionary: dictionary.revision };
}

export function mirrorGrade({ source, release, grain, payload }, { release: expected, grain: expectedGrain, sha256, codebook }) {
  requireThat(text(source) && text(expected) && release === expected, 'different release');
  requireThat(text(expectedGrain) && grain === expectedGrain, 'different grain');
  const digest = createHash('sha256').update(payload, 'utf8').digest('hex');
  requireThat(digest === sha256, 'different file identity');
  const { grade } = JSON.parse(payload);
  requireThat(codebook.release === release && text(codebook.revision) && typeof grade === 'string' &&
    Object.hasOwn(codebook.grades, grade), 'grade not declared for release');
  return { source, release, grain, sha256: digest, grade: { original: grade, normalized: codebook.grades[grade],
    codebook: codebook.revision } };
}

export function proficiency(rows) {
  const preserved = rows.map(row => {
    requireThat(text(row.jurisdiction) && text(row.definition) && text(row.regime) && text(row.population) && count(row.tested),
      'incomplete assessment metadata');
    const result = cell(row);
    requireThat(result.state !== 'reported' || result.value <= result.tested, 'count exceeds tested');
    return result;
  });
  requireThat(preserved.length > 0, 'no assessment rows');
  const compatibilityKey = ({ definition, regime, population }) => JSON.stringify([definition, regime, population]);
  const issues = [];
  if (new Set(preserved.map(compatibilityKey)).size > 1) issues.push('incompatible-assessments');
  if (preserved.some(row => row.state !== 'reported')) issues.push('incomplete-counts');
  // This preflight does not establish non-overlapping populations, even for matching definitions.
  return { rows: preserved, issues, pooledRate: null };
}

export function waveRates(rows, idWidth) {
  return rows.map(row => {
    requireThat(text(row.wave) && text(row.subgroup) && ['universe', 'sampled'].includes(row.frame) && count(row.numerator),
      'invalid wave metadata');
    const id = fixedId(row.id, idWidth);
    const denominator = cell(row.denominator);
    requireThat(denominator.state !== 'reported' || row.numerator <= denominator.value, 'count exceeds denominator');
    return { ...row, id, denominator, rate: denominator.state === 'reported' && denominator.value > 0
      ? row.numerator / denominator.value : null };
  });
}

export function catalogLinks({ project, outputs, links, evidence }) {
  const matches = (link, proof) => proof.id === link.evidenceId && text(proof.id) && text(proof.source) &&
    ['project', 'output', 'type'].every(key => proof[key] === link[key]);
  const found = new Set(outputs.map(row => row.id));
  return { project, outputs: outputs.map(row => ({ ...row, discovered: true, obtained: false })),
    links: links.map(link => {
      const matching = evidence.filter(proof => matches(link, proof));
      const proof = link.project === project && found.has(link.output) && text(link.type) && matching.length === 1
        ? matching[0] : null;
      return { ...link, status: proof ? 'supported-in-fixture' : 'unresolved', evidence: proof ? { ...proof } : null };
    }) };
}

export function studyAssociations(studies, associations) {
  const ids = new Set(studies.map(row => row.id));
  requireThat(ids.size === studies.length && associations.every(row => ids.has(row.study)), 'ambiguous or orphan study reference');
  return studies.map(study => {
    requireThat(['available', 'unavailable'].includes(study.statistics) && text(study.source), 'unknown statistics status');
    const linked = associations.filter(row => row.study === study.id).map(row => ({ ...row }));
    return { ...study, associations: linked, observedCount: study.statistics === 'unavailable' ? null : linked.length };
  });
}

export function climateLedger({ model, scenario, calendar, baseline, grid, choices }) {
  requireThat([model, scenario, baseline].every(text) && calendar === '360_day' && choices.length === 2 &&
    new Set(choices.map(row => row.method)).size === 2 && grid.length > 0, 'incomplete paired design');
  const ids = new Set(grid.map(cell => cell.id));
  requireThat(ids.size === grid.length && grid.every(({ id, latitude, area }) => text(id) && Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 && Number.isFinite(area) && area > 0), 'invalid grid');
  const totalArea = grid.reduce((sum, cell) => sum + cell.area, 0);
  requireThat(Number.isFinite(totalArea), 'invalid total area');
  return { model, scenario, calendar, baseline, grid: grid.map(row => ({ ...row })), choices: choices.map(({ method, values }) => {
    requireThat(text(method) && Object.keys(values).length === grid.length && grid.every(({ id }) =>
      Object.hasOwn(values, id) && Number.isFinite(values[id])), 'unpaired grid values');
    const mean = grid.reduce((sum, { id, area }) => sum + area / totalArea * values[id], 0);
    requireThat(Number.isFinite(mean), 'nonfinite weighted result');
    return { method, values: { ...values }, mean };
  }) };
}

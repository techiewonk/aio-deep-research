const label = value => typeof value === 'string' && value.length > 0 && value.length <= 80;
const periods = new Map([
  ['annual', /^[1-9]\d{3}$/],
  ['quarterly', /^[1-9]\d{3}-Q[1-4]$/],
  ['monthly', /^[1-9]\d{3}-(0[1-9]|1[0-2])$/],
]);
const frequency = value => periods.has(value);
const vintage = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

export function compareSeries(left, right) {
  const dimensions = ['label', 'basis', 'adjustment', 'currency', 'asOf'];
  const series = [left, right].map(row => {
    requireThat(label(row?.label) && ['nominal', 'real'].includes(row.basis) &&
      ['unadjusted', 'seasonally-adjusted'].includes(row.adjustment) && label(row.currency) &&
      vintage(row.asOf), 'Invalid synthetic series metadata.');
    return Object.fromEntries(dimensions.map(key => [key, row[key]]));
  });
  const mismatches = dimensions.filter(key => series[0][key] !== series[1][key]);
  return { series, mismatches, status: mismatches.length ? 'comparison-withheld' : 'compatible-as-recorded' };
}

export function partitionObservations(rows, metadata) {
  requireThat(Array.isArray(rows) && rows.length <= 64 && Array.isArray(metadata) &&
    metadata.length <= 64, 'Expected bounded synthetic observations and entity metadata.');
  const entityKinds = new Map();
  for (const record of metadata) {
    requireThat(label(record?.entity) && ['country', 'aggregate'].includes(record.kind) &&
      !entityKinds.has(record.entity), 'Invalid or duplicate entity metadata.');
    entityKinds.set(record.entity, record.kind);
  }
  const countries = [], aggregates = [], countryTotalInputs = [];
  for (const row of rows) {
    const kind = entityKinds.get(row?.entity);
    requireThat(kind && label(row.period) && vintage(row.asOf) &&
      (row.value === null || Number.isFinite(row.value)) &&
      (row.aggregate === undefined || row.aggregate === (kind === 'aggregate')) &&
      (row.status === undefined || (row.status === 'suppressed' && row.value === null)),
    'Invalid observation or conflicting entity metadata.');
    if (kind === 'aggregate') aggregates.push(row);
    else {
      countries.push(row);
      if (row.value !== null) countryTotalInputs.push(row);
    }
  }
  return { countries, aggregates, countryTotalInputs };
}

export function recordProviderChoices(requestedFrequency, primary, fallback) {
  requireThat(frequency(requestedFrequency) && label(primary?.provider) &&
    primary.status === 'unavailable' && label(fallback?.provider) && fallback.provider !== primary.provider &&
    fallback.status === 'available-local' && frequency(fallback.frequency) &&
    Array.isArray(fallback.observations) && fallback.observations.length > 0 &&
    fallback.observations.length <= 32, 'Invalid synthetic provider choices.');
  const seen = new Set();
  for (const row of fallback.observations) {
    requireThat(typeof row?.period === 'string' && periods.get(fallback.frequency).test(row.period) &&
      Number.isFinite(row.value) && !seen.has(row.period), 'Invalid or duplicate fallback observation.');
    seen.add(row.period);
  }
  const matches = fallback.frequency === requestedFrequency;
  return {
    requestedFrequency,
    choices: [
      { provider: primary.provider, outcome: 'unavailable' },
      { provider: fallback.provider, offeredFrequency: fallback.frequency, observations: fallback.observations.length,
        outcome: matches ? 'frequency-matches-not-selected' : 'rejected-frequency-mismatch' },
    ],
    selectedProvider: null,
    resampling: 'not-performed',
  };
}

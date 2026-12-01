// In-memory checker for fictional fixture metadata only. No source access or I/O.
const shape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const label = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);
const list = value => Array.isArray(value) && value.length <= 64 && Object.keys(value).length === value.length &&
  Array.from(value.keys()).every(key => Object.hasOwn(value, key));

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

function cohort({ pair, groups }) {
  requireThat(list(pair) && pair.length === 2 && pair.every(row =>
    shape(row, ['name', 'role', 'source', 'release', 'build', 'license']) &&
    [row.name, row.source, row.release, row.build].every(label) &&
    shape(row.license, ['status', 'label']) && (
      row.license.status === 'recorded' && label(row.license.label) ||
      row.license.status === 'unknown' && row.license.label === null
    )) && pair[0].role === 'catalog' && pair[1].role === 'proxy', 'Invalid catalog/proxy pair.');
  requireThat(list(groups), 'Invalid group list.');
  const seen = new Set();
  const profiles = groups.map(group => {
    requireThat(shape(group, ['group', 'eligible', 'profiled', 'observations']) && label(group.group) &&
      !seen.has(group.group) && count(group.eligible) && group.eligible > 0 &&
      count(group.profiled) && group.profiled <= group.eligible && (group.profiled === 0
        ? group.observations === null
        : count(group.observations) && group.observations <= group.profiled), 'Invalid group counts.');
    seen.add(group.group);
    return { ...group, state: group.profiled === 0 ? 'unprofiled' : group.observations === 0 ? 'profiled-zero' : 'profiled-observed' };
  });
  const mismatches = ['build', 'name'].filter(key => pair[0][key] !== pair[1][key]);
  const unknownLicenseRoles = pair.filter(row => row.license.status === 'unknown').map(row => row.role);
  return {
    pair: pair.map(row => ({ ...row, license: { ...row.license } })), profiles,
    comparison: { status: mismatches.length ? 'withheld' : 'labels-aligned-only', mismatches, equivalence: null },
    handoff: { status: unknownLicenseRoles.length ? 'withheld' : 'license-recorded-only', unknownLicenseRoles },
    access: 'not-verified',
  };
}

function annotations({ rows }) {
  requireThat(list(rows), 'Invalid assertion list.');
  return { assertions: rows.map(row => {
    requireThat(shape(row, ['term', 'source', 'release', 'evidenceCode', 'channel', 'score', 'deprecated']) &&
      [row.term, row.source, row.release, row.evidenceCode, row.channel].every(label) &&
      (row.score === null || typeof row.score === 'number' && Number.isFinite(row.score)) &&
      typeof row.deprecated === 'boolean', 'Invalid assertion.');
    return { ...row, termStatus: row.deprecated ? 'deprecated' : 'as-recorded', equivalentTerm: null, validatedInteraction: null };
  }) };
}

function offsets({ rows, query }) {
  requireThat(list(rows) && rows.every(row => shape(row, ['accession', 'release', 'build', 'offset']) &&
    [row.accession, row.release, row.build].every(label) && count(row.offset)), 'Invalid offset rows.');
  requireThat((shape(query, ['accession']) || shape(query, ['accession', 'build'])) && label(query.accession) &&
    (!Object.hasOwn(query, 'build') || query.build === null || label(query.build)), 'Invalid offset query.');
  const records = rows.filter(row => row.accession === query.accession).map(row => ({ ...row }));
  const matches = records.filter(row => row.build === query.build);
  const status = !query.build ? 'explicit-build-required' : matches.length > 1 ? 'ambiguous' : matches.length ? 'matched' : 'unmapped';
  return { records, join: { status, row: status === 'matched' ? matches[0] : null } };
}

function crosswalk({ release, scope, items }) {
  requireThat(label(release) && label(scope) && list(items), 'Invalid crosswalk context.');
  return { release, scope, results: items.map(item => {
    requireThat(shape(item, ['original', 'attempt', 'candidates']) && label(item.original) &&
      ['recorded', 'unavailable'].includes(item.attempt) && list(item.candidates) &&
      (item.attempt === 'recorded' || item.candidates.length === 0), 'Invalid lookup item.');
    const seen = new Set();
    const candidates = item.candidates.map(candidate => {
      requireThat(shape(candidate, ['accession', 'scope', 'source', 'release', 'state', 'replacement']) &&
        [candidate.accession, candidate.scope, candidate.source, candidate.release].every(label) &&
        (candidate.state === 'current' && candidate.replacement === null || candidate.state === 'retired' &&
          label(candidate.replacement) && candidate.replacement !== candidate.accession), 'Invalid candidate.');
      const key = [candidate.accession, candidate.scope, candidate.source, candidate.release].join(':');
      requireThat(!seen.has(key), 'Duplicate candidate.');
      seen.add(key);
      return { ...candidate };
    });
    const local = candidates.filter(candidate => candidate.scope === scope);
    let status;
    if (item.attempt === 'unavailable') status = 'unavailable';
    else if (!candidates.length) status = 'unmapped';
    else if (!local.length) status = 'out-of-scope';
    else if (local.length > 1) status = 'ambiguous';
    else status = local[0].state === 'retired' ? 'retired-with-replacement' : 'matched';
    return { original: item.original, status, candidates, match: status === 'matched' ? local[0].accession : null,
      replacement: status === 'retired-with-replacement' ? local[0].replacement : null };
  }) };
}

const modes = new Map([
  ['cohort', [['pair', 'groups'], cohort]],
  ['annotations', [['rows'], annotations]],
  ['offsets', [['rows', 'query'], offsets]],
  ['crosswalk', [['release', 'scope', 'items'], crosswalk]],
]);

export function checkHeldMetadata(fixture) {
  requireThat(shape(fixture, ['schemaVersion', 'kind', 'data']) && fixture.schemaVersion === 1 && modes.has(fixture.kind),
    'Invalid fixture envelope.');
  const [keys, run] = modes.get(fixture.kind);
  requireThat(shape(fixture.data, keys), 'Invalid fixture data.');
  return { schemaVersion: 1, kind: fixture.kind, ...run(fixture.data) };
}

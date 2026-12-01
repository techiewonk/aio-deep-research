import { parsePinnedRecord } from './check-revision-bound-slice-evidence.mjs';

const require = (ok, message) => { if (!ok) throw new Error(message); };
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const identifier = value => typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,31}$/.test(value);
const file = value => typeof value === 'string' && value.length <= 120 &&
  /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.mjs$/.test(value);
const dimensions = value => Array.isArray(value) && value.length >= 1 && value.length <= 4 &&
  value.every(axis => axis === 'n' || (Number.isInteger(axis) && axis > 0 && axis <= 1024));

function fields(row, ...keys) {
  require(row && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key)), 'Unexpected record fields.');
}

function rows(value) {
  require(Array.isArray(value) && value.length <= 32, 'Expected at most 32 records per list.');
  return value;
}

// Reads declarations only; module paths and signatures are inert labels.
export function checkExperimentInterfacePlan(bytes, expectedSha256) {
  const plan = parsePinnedRecord(bytes, expectedSha256);
  fields(plan, 'schemaVersion', 'slices', 'modules', 'experiments', 'edges', 'environment');
  require(plan.schemaVersion === 1, 'Unsupported schema version.');
  const slices = new Map();
  for (const slice of rows(plan.slices)) {
    require(id(slice) && !slices.has(slice), 'Invalid or duplicate slice ID.');
    slices.set(slice, []);
  }
  const modules = new Map();
  for (const row of rows(plan.modules)) {
    fields(row, 'file', 'name', 'slice', 'parameter', 'inputShape', 'returnShape');
    require(file(row.file) && identifier(row.name) && slices.has(row.slice) && identifier(row.parameter) &&
      dimensions(row.inputShape) && dimensions(row.returnShape), 'Invalid module signature.');
    const key = `${row.file}#${row.name}`;
    require(!modules.has(key), 'Duplicate module function.');
    modules.set(key, row);
  }
  const experiments = new Set();
  const mappings = [];
  for (const row of rows(plan.experiments)) {
    fields(row, 'id', 'kind', 'slice', 'modules');
    require(id(row.id) && !experiments.has(row.id) && slices.has(row.slice) &&
      ['adaptation', 'new-code'].includes(row.kind), 'Invalid or duplicate experiment.');
    experiments.add(row.id);
    const refs = rows(row.modules);
    require(new Set(refs).size === refs.length && refs.every(ref => modules.get(ref)?.slice === row.slice),
      'Invalid, duplicate or out-of-slice experiment module.');
    if (!refs.length) slices.get(row.slice).push({ code: 'unmapped-experiment', experiment: row.id });
    mappings.push({ experiment: row.id, kind: row.kind, slice: row.slice, modules: refs.map(ref => modules.get(ref)) });
  }
  const destinations = new Set();
  for (const edge of rows(plan.edges)) {
    fields(edge, 'from', 'to');
    const from = modules.get(edge.from);
    const to = modules.get(edge.to);
    require(from && to && from !== to && !destinations.has(edge.to), 'Invalid edge or multiple producers for one parameter.');
    destinations.add(edge.to);
    if (from.returnShape.length !== to.inputShape.length ||
      from.returnShape.some((axis, index) => axis !== to.inputShape[index])) {
      slices.get(to.slice).push({ code: 'shape-mismatch', from: edge.from, to: edge.to,
        parameter: to.parameter, actual: from.returnShape, expected: to.inputShape });
    }
  }
  const checks = new Set();
  for (const row of rows(plan.environment)) {
    fields(row, 'id', 'slice', 'status');
    require(id(row.id) && !checks.has(row.id) && slices.has(row.slice) &&
      ['approved', 'pending'].includes(row.status), 'Invalid or duplicate environment check.');
    checks.add(row.id);
    if (row.status !== 'approved') slices.get(row.slice).push({ code: 'unapproved-environment', check: row.id });
  }
  return {
    mappings,
    slices: [...slices].map(([slice, blockers]) => ({ slice, state: blockers.length ? 'blocked' : 'clear-by-declaration', blockers })),
  };
}

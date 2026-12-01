// Offline replay over caller-pinned, reviewed derivatives, not a paper parser.
import { createHash } from 'node:crypto';

const token = value => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const statuses = ['unreported', 'unavailable', 'not-applicable'];
const scalar = value => Number.isFinite(value) ||
  (typeof value === 'string' && value.trim().length > 0 && value.length <= 256);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function open({ bytes, sha256 }) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length <= 65536 &&
    createHash('sha256').update(bytes).digest('hex') === sha256, 'held derivative digest or size mismatch');
  const source = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  requireThat(source.schemaVersion === 1 && token(source.id) && token(source.revision) &&
    ['full-text', 'abstract-only'].includes(source.depth) && Array.isArray(source.sections) &&
    source.sections.length > 0 && source.sections.length <= 32, 'invalid held derivative');
  const sections = new Map();
  for (const section of source.sections) {
    requireThat(token(section?.id) && !sections.has(section.id) && token(section.experiment) &&
      ['abstract', 'methods', 'results'].includes(section.kind) &&
      (source.depth !== 'abstract-only' || section.kind === 'abstract') &&
      Number.isSafeInteger(section.page) && section.page > 0 && token(section.label) &&
      object(section.fields) && Object.keys(section.fields).length <= 32, 'invalid section');
    sections.set(section.id, section);
  }
  return { sections, pin: { sourceId: source.id, revision: source.revision, sha256 }, depth: source.depth };
}

function locate({ sections, depth, pin }, { experiment, section, field }) {
  requireThat([experiment, section, field].every(token), 'invalid field request');
  const found = sections.get(section);
  requireThat(found?.experiment === experiment && Object.hasOwn(found.fields, field), 'no field in requested experiment and section');
  const entry = found.fields[field];
  requireThat(object(entry) && (entry.status === 'reported' ? scalar(entry.value) :
    statuses.includes(entry.status) && !Object.hasOwn(entry, 'value')) &&
    (!Object.hasOwn(entry, 'unit') || (entry.status === 'reported' && Number.isFinite(entry.value) && token(entry.unit))),
  'invalid field state');
  requireThat(!(depth === 'abstract-only' && entry.status === 'unreported'),
    'abstract-only capture cannot establish full-text nonreporting');
  return {
    depth, experiment, field, status: entry.status,
    ...(entry.status === 'reported' ? { value: entry.value } : {}),
    ...(Object.hasOwn(entry, 'unit') ? { unit: entry.unit } : {}),
    locator: { ...pin, page: found.page, label: found.label, section, kind: found.kind, field },
  };
}

export function extractFields(artifact, requests) {
  requireThat(Array.isArray(requests) && requests.length <= 64, 'invalid requests');
  const held = open(artifact);
  return requests.map(request => locate(held, request));
}

export function extractEstimate(artifact, { experiment, section, comparator }) {
  const held = open(artifact);
  const result = held.sections.get(section);
  const methods = held.sections.get(result?.comparisonSection);
  requireThat(result?.kind === 'results' && result.experiment === experiment &&
    methods?.kind === 'methods' && methods.experiment === experiment, 'no linked comparison methods');
  const comparison = locate(held, { experiment, section: methods.id, field: 'comparator' });
  requireThat(comparison.status === 'reported' && token(comparator) && comparison.value === comparator, 'comparator mismatch');
  const [estimate, variance] = ['estimate', 'variance'].map(field => locate(held, { experiment, section, field }));
  return { estimate, comparison, variance };
}

export function indexEvidence(artifact, requests) {
  const fields = extractFields(artifact, requests);
  return {
    bank: fields.filter(field => field.status === 'reported'),
    gaps: fields.filter(field => field.status !== 'reported').map(field => ({ ...field,
      ...(field.depth === 'abstract-only' && field.status === 'unavailable' ? { limitation: 'depth-limited' } : {}),
    })),
  };
}

export function normalizeLength(field) {
  const factor = field.unit === 'mm' ? 1 : field.unit === 'cm' ? 10 : undefined;
  requireThat(field.status === 'reported' && factor !== undefined && Number.isFinite(field.value) &&
    Number.isFinite(field.value * factor), 'length conversion unsupported');
  return { reported: field, normalized: { value: field.value * factor, unit: 'mm', factor } };
}

const outcomeFields = new Map([
  ['binary', ['followUp', 'arm', 'events', 'denominator']],
  ['continuous', ['followUp', 'arm', 'n', 'mean', 'sd']],
  ['time-to-event', ['followUp', 'contrast', 'hazardRatio']],
]);

export function extractOutcomes(artifact, requests) {
  requireThat(Array.isArray(requests) && requests.length > 0 && requests.length <= 16, 'invalid outcome requests');
  const held = open(artifact);
  return requests.map(({ experiment, section, kind }) => {
    const keys = outcomeFields.get(kind);
    const source = held.sections.get(section);
    requireThat(keys && source?.kind === 'results' && source.outcomeKind === kind, 'outcome kind mismatch');
    const fields = Object.fromEntries(keys.map(field => [field, locate(held, { experiment, section, field })]));
    return { kind, fields };
  });
}

function contextField(held, spec, section, kind, field) {
  requireThat(held.sections.get(section)?.kind === kind, `expected ${kind} section`);
  return locate(held, { experiment: spec.experiment, section, field });
}

export function compareSplitUnits(inputs) {
  requireThat(Array.isArray(inputs) && inputs.length >= 2 && inputs.length <= 16, 'invalid split inputs');
  const fields = inputs.map(({ artifact, ...spec }) =>
    contextField(open(artifact), spec, spec.methods, 'methods', 'splitUnit'));
  requireThat(fields.every(field => field.status !== 'reported' || token(field.value)), 'invalid split unit');
  const reportedUnits = new Set(fields.filter(field => field.status === 'reported').map(field => field.value));
  const reasons = [
    ...(reportedUnits.size > 1 ? ['different-split-units'] : []),
    ...(fields.some(field => field.status !== 'reported') ? ['missing-split-unit'] : []),
  ];
  return { fields, reasons, comparison: reasons.length ? 'blocked' : 'split-units-match' };
}

export function collectEstimates(inputs) {
  requireThat(Array.isArray(inputs) && inputs.length >= 2 && inputs.length <= 16, 'invalid estimate inputs');
  const records = inputs.map(({ artifact, ...spec }) => {
    const held = open(artifact);
    const field = (name, kind = 'methods') => contextField(held, spec,
      kind === 'methods' ? spec.methods : spec.results, kind, name);
    const record = { measure: field('measure', 'results'), estimate: field('estimate', 'results'),
      method: field('method'), population: field('population') };
    requireThat(held.sections.get(spec.results).comparisonSection === spec.methods &&
      Object.values(record).every(item => item.status === 'reported'), 'incomplete linked estimate context');
    return record;
  });
  requireThat(records.every(record => record.measure.value === records[0].measure.value), 'different measure names');
  return { records, status: new Set(records.map(record => record.estimate.value)).size > 1 ? 'distinct-estimates-retained' : 'same-value-retained' };
}

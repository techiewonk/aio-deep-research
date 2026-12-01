import { createHash } from 'node:crypto';

export const pin = text => createHash('sha256').update(text, 'utf8').digest('hex');

function requireRecord(ok, message) {
  if (!ok) throw new TypeError(message);
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
};

function index(rows) {
  const result = new Map();
  for (const row of rows) {
    requireRecord(text(row.id) && !result.has(row.id), 'Missing or duplicate record ID');
    result.set(row.id, row);
  }
  return result;
}

function located({ locator, passage, revisionSha256 }) {
  requireRecord(text(locator) && text(passage) && revisionSha256 === pin(passage), 'Invalid passage or revision pin');
}

function sourceIndex(rows) {
  for (const row of rows) {
    located(row);
    requireRecord(date(row.publishedOn), 'Invalid publication date');
  }
  return index(rows);
}

// An endpoint-existence claim is defeated by one eligible exact counterexample.
// A completed but negative search is not proof of absence.
export function auditEndpoints(endpoints) {
  return [...index(endpoints).values()].map(({ id, measure, records }) => {
    requireRecord(text(measure), 'Missing target measure');
    index(records);
    const matches = [], blocked = [], incompatible = [];
    for (const record of records) {
      if (record.access === 'blocked') {
        requireRecord(text(record.reason), 'Blocked retrieval needs a reason');
        blocked.push({ id: record.id, reason: record.reason });
        continue;
      }
      requireRecord(record.access === 'retrieved' && typeof record.eligible === 'boolean', 'Missing retrieval or screening status');
      sourceIndex([record]);
      if (!record.eligible) continue;
      requireRecord(text(record.measure), 'Missing screened measure');
      const { id, locator, passage, revisionSha256, publishedOn, measure: observed } = record;
      (observed === measure ? matches : incompatible).push({ id, locator, passage, revisionSha256, publishedOn, measure: observed });
    }
    return { id, measure, matches, blocked, incompatible,
      disposition: matches.length ? 'rejected' : incompatible.length ? 'reconcile-measures' : 'provisional',
      designPromotion: 'not-approved' };
  });
}

export function reviewOverlap({ asOf, sources, scenarios }) {
  requireRecord(date(asOf), 'Invalid review date');
  const refs = sourceIndex(sources);
  return [...index(scenarios).values()].map(({ id, overlap, sourceIds, assumptions, status, recheck }) => {
    requireRecord(text(overlap) && sourceIds.length > 0 && new Set(sourceIds).size === sourceIds.length &&
      assumptions.length > 0 && assumptions.every(text) && ['plausible', 'possible'].includes(status), 'Incomplete scenario');
    requireRecord(text(recheck.event) && date(recheck.checkOn) && recheck.checkOn >= asOf, 'Invalid recheck trigger');
    const evidence = sourceIds.map(id => {
      const source = refs.get(id);
      requireRecord(source && source.publishedOn <= asOf, 'Missing or future scenario source');
      return { ...source };
    });
    return { id, overlap, evidence, assumptions: [...assumptions], asOf,
      status: status === 'possible' ? 'uncertain' : 'plausible', recheck: { event: recheck.event, checkOn: recheck.checkOn } };
  });
}

export function chartPriorArt({ specification, references, alternatives }) {
  located(specification);
  const refs = sourceIndex(references);
  return {
    specification: { locator: specification.locator, revisionSha256: specification.revisionSha256 },
    jurisdiction: 'unverified', legalApplicability: 'unassessed', specialistReview: 'pending',
    alternatives: [...index(alternatives).values()].map(({ id, features }) => {
      requireRecord(features.length > 0, 'Missing features');
      const rows = [...index(features).values()].map(({ id, specLocator, implementation, evidence }) => {
        requireRecord(text(specLocator) && ['described-only', 'detailed'].includes(implementation), 'Missing specification finding');
        const links = evidence.map(({ sourceId, stance }) => {
          const source = refs.get(sourceId);
          requireRecord(source && ['supports', 'contradicts'].includes(stance), 'Unknown prior-art evidence');
          return { source: { ...source }, stance };
        });
        const supportIds = [...new Set(links.filter(link => link.stance === 'supports').map(link => link.source.id))];
        return { id, specLocator, implementation, links, supportIds,
          specificationFinding: implementation === 'described-only' ? 'open-missing-detail' : 'detail-recorded',
          mapping: supportIds.length ? 'mapped' : 'unmapped' };
      });
      const singleSourceIds = rows[0].supportIds.filter(id => rows.every(row => row.supportIds.includes(id)));
      return { id, rows, singleSourceIds,
        coverage: rows.some(row => row.mapping === 'unmapped') ? 'incomplete' : singleSourceIds.length ? 'single-source' : 'distributed' };
    }),
  };
}

// Produces a local inventory and a metadata-only candidate list, never a transfer.
export function inventoryDisclosure({ disclosure, core, variants, drawing, sources, fixtureClearedIds = [] }) {
  located(disclosure);
  const refs = sourceIndex(sources);
  const features = index([...core, ...variants]);
  const coreIds = new Set(core.map(({ id }) => id));
  const elements = index(drawing.elements);
  requireRecord(text(drawing.locator), 'Missing drawing locator');
  index([...features.values(), ...elements.values()]);
  const cleared = new Set(fixtureClearedIds);
  const handoffCandidates = [];
  const completed = new Map();
  const active = new Set();

  function missingDependencies(id) {
    if (coreIds.has(id)) return [];
    if (!features.has(id)) return [id];
    if (completed.has(id)) return completed.get(id);
    requireRecord(!active.has(id), 'Cyclic variant dependency');
    active.add(id);
    const { requires } = features.get(id);
    requireRecord(Array.isArray(requires) && requires.length > 0 && requires.every(text), 'Missing variant dependency list');
    const missing = [...new Set(requires.flatMap(missingDependencies))];
    active.delete(id);
    completed.set(id, missing);
    return missing;
  }

  for (const { id } of core) {
    if (cleared.has(id)) handoffCandidates.push({ kind: 'core', id });
  }
  const variantFindings = variants.map(({ id, requires }) => {
    const missing = missingDependencies(id);
    if (!missing.length && cleared.has(id) && requires.every(dependenciesCleared)) {
      handoffCandidates.push({ kind: 'variant', id });
    }
    return { id, requires: [...requires], undefinedDependencies: missing, status: missing.length ? 'open' : 'defined' };
  });

  function dependenciesCleared(id) {
    return cleared.has(id) && (coreIds.has(id) || features.get(id).requires.every(dependenciesCleared));
  }

  const drawingFindings = [...elements.values()].map(({ id, locator, sourceId }) => {
    requireRecord(text(locator), 'Missing drawing element locator');
    const source = refs.get(sourceId);
    if (source && cleared.has(id) && cleared.has(sourceId)) handoffCandidates.push({ kind: 'drawing-element', id });
    return { id, locator, sourceId, source: source ? { ...source } : null, status: source ? 'sourced' : 'open-unsourced' };
  });
  return {
    disclosure: { locator: disclosure.locator, revisionSha256: disclosure.revisionSha256, mode: 'local-only' },
    coreIds: [...coreIds], variants: variantFindings, drawing: { locator: drawing.locator, elements: drawingFindings },
    handoffCandidates, externalDisclosure: 'not-authorized',
  };
}

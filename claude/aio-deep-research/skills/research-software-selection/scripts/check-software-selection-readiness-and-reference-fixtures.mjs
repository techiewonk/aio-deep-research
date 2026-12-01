// Pure checks for small, supplied fictional records. No discovery or candidate execution.
import { isDeepStrictEqual as equal } from 'node:util';

export function dependencyReadiness(rule, graph) {
  if (!rule.accepted || rule.graphRevision !== graph.revision) {
    return { decision: 'unassessed', blockers: [] };
  }
  const layers = new Map(graph.modules.map(({ id, layer }) => [id, layer]));
  if (layers.size !== graph.modules.length || graph.imports.some(([a, b]) => !layers.has(a) || !layers.has(b))) {
    return { decision: 'unassessed', blockers: [] };
  }
  const blockers = graph.imports.flatMap(([from, to]) =>
    layers.get(from) === rule.fromLayer && layers.get(to) === rule.toLayer
      ? [{ rule: rule.id, from, to }] : []);
  return { decision: blockers.length ? 'blocked' : 'no-boundary-blocker', revision: graph.revision, blockers };
}

export function resourceShortlist(catalog) {
  const types = ['dataset', 'model', 'demo'];
  return {
    missingTypes: types.filter(type => !catalog.resources.some(r => r.type === type)),
    demos: catalog.resources.filter(r => r.type === 'demo').map(demo => {
      const missing = [];
      if (!demo.runtime || !catalog.runtimes.includes(demo.runtime)) missing.push('runtime');
      if (!demo.modelRevision || !catalog.resources.some(r => r.type === 'model' &&
        r.id === demo.model && r.revision === demo.modelRevision)) missing.push('model-revision');
      return { id: demo.id, missing, decision: missing.length ? 'reject' : 'review-only' };
    }),
  };
}

export function stageMigration(parity, plan) {
  const canStage = parity.decision === 'review-only' && plan.exportCompatible === true &&
    Boolean(plan.rollbackOwner && plan.noticeDate && plan.followUp);
  return { decision: canStage ? 'propose-staged-cutover' : 'hold', activeStudy: parity.activeStudy,
    activeStudyDisposition: 'defer', rollbackOwner: plan.rollbackOwner, noticeDate: plan.noticeDate,
    followUp: plan.followUp, executed: false };
}

const waterMass = 2 * 1.008 + 15.999;

export function massReference(input, expected, tolerance) {
  const definition = 'average formula mass using the fixture atomic weights';
  const unit = 'Da';
  // Deliberately limited to a single predeclared toy formula; not a general parser.
  if (!/^(?:[A-Z][a-z]?(?:[1-9][0-9]*)?)+$/.test(input)) return { input, parse: 'failed', definition, unit, tolerance };
  if (input !== 'H2O') return { input, parse: 'unsupported', definition, unit, tolerance };
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance) || tolerance < 0) throw new Error('Invalid mass reference');
  return { input, parse: 'ok', definition, unit, tolerance, expected, mass: waterMass,
    withinTolerance: Math.abs(waterMass - expected) <= tolerance };
}

export function libraryAudit(before, after) {
  const afterEntries = new Map(after.entries.map(row => [row.id, row]));
  const afterAttachments = new Map(after.attachments.map(row => [row.id, row]));
  const afterAnnotations = new Map(after.annotations.map(row => [row.id, row]));
  const moved = [], changed = [], missingAttachments = [];
  for (const old of before.attachments) {
    const next = afterAttachments.get(old.id);
    if (!next) missingAttachments.push(old.id);
    else if (next.digest !== old.digest) changed.push(old.id);
    else if (next.path !== old.path) moved.push(old.id);
  }
  return {
    equalIds: equal(before.entries.map(e => e.id).sort(), after.entries.map(e => e.id).sort()),
    equalCollectionCounts: before.collections.length === after.collections.length,
    missingGroups: before.collections.filter(id => !after.collections.includes(id)),
    changedKeys: before.entries.flatMap(({ id, key }) => {
      const next = afterEntries.get(id);
      return next && next.key !== key ? [{ id, before: key, after: next.key }] : [];
    }),
    moved, changed, missingAttachments,
    lostAnnotations: before.annotations.filter(a => !afterAnnotations.has(a.id)).map(a => a.id),
    annotationsOnChangedAttachments: before.annotations.filter(a => {
      const next = afterAnnotations.get(a.id);
      return next?.attachment === a.attachment && changed.includes(a.attachment);
    }).map(a => a.id),
  };
}

export function checkHeldLibrary(before, held) {
  const sorted = rows => [...rows].sort((a, b) => a.id.localeCompare(b.id));
  return {
    exportMatches: ['entries', 'attachments', 'annotations'].every(key => equal(sorted(before[key]), sorted(held[key]))) &&
      equal([...before.collections].sort(), [...held.collections].sort()),
    addOnMatches: before.addOnVersion === held.addOnVersion,
  };
}

export function literatureHandoff(hit, retrieved, extraction) {
  const base = { providerAvailability: 'untested', extractionHandedOff: false };
  if (hit.id !== retrieved.id || hit.version !== retrieved.version) return { ...base, reason: 'publication-pin-mismatch' };
  if (retrieved.kind !== extraction.accepts) return { ...base, reason: 'incompatible-artifact' };
  return { ...base, extractionHandedOff: true, artifact: { id: retrieved.id, version: retrieved.version, kind: retrieved.kind } };
}

export function measureToyMotion(first, second, region, intervalSeconds) {
  if (!Number.isFinite(intervalSeconds) || intervalSeconds <= 0) throw new Error('Positive frame spacing required');
  const windowAt = (image, x, y) => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 ||
        y + 1 >= image.length || x + 1 >= image[y].length || x + 1 >= image[y + 1].length) return null;
    return [image[y][x], image[y][x + 1], image[y + 1][x], image[y + 1][x + 1]];
  };
  const patch = windowAt(first, region.x, region.y);
  if (!patch) throw new Error('Region outside first frame');
  if (new Set(patch).size < 2) return { confidence: 'low', reason: 'flat-region' };
  const matches = [];
  for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
    if (equal(windowAt(second, region.x + dx, region.y + dy), patch)) matches.push([dx, dy]);
  }
  if (matches.length !== 1) return { confidence: 'low', reason: matches.length ? 'ambiguous-match' : 'no-match' };
  return { confidence: 'unique-exact-match', displacement: matches[0],
    velocity: matches[0].map(n => n / intervalSeconds), unit: 'px/s' };
}

export function provenanceTimeline(project, { tags, releases, uncovered }) {
  const names = new Set([project.name, ...project.aliases]);
  const events = new Map();
  for (const [kind, rows] of [['tag', tags], ['release', releases]]) {
    for (const row of rows) {
      if (!names.has(row.name)) continue;
      const event = events.get(row.version) ?? { project: project.name, version: row.version };
      if (event[kind] && !equal(event[kind], { date: row.date, name: row.name })) throw new Error('Conflicting event');
      event[kind] = { date: row.date, name: row.name };
      events.set(row.version, event);
    }
  }
  const date = event => [event.tag?.date, event.release?.date].filter(Boolean).sort()[0];
  return { events: [...events.values()].sort((a, b) => date(a).localeCompare(date(b))),
    uncovered: uncovered.map(({ from, to }) => ({ from, to, status: 'unknown' })) };
}

export function connectorContract(contract, declaration) {
  const failures = [];
  if (!equal(contract.returnFields, declaration.returnFields)) failures.push('return-shape');
  const undeclared = declaration.operations.filter(op => !contract.operations.includes(op));
  if (undeclared.length) failures.push('undeclared-operation');
  return { decision: failures.length ? 'reject' : 'contract-match', failures, undeclared };
}

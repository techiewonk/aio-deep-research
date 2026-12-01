import { isDeepStrictEqual as equal } from 'node:util';
import { sha } from './check-editorial-retests-and-protocol-closure.mjs';

const requireThat = (ok, message) => { if (!ok) throw new TypeError(message); };
const pin = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value) && value.length === 64;
const text = value => typeof value === 'string' && value.length <= 512 && !!value.trim() && !/[\x00-\x1f]/u.test(value);
const key = value => text(value) && /^[a-z0-9][a-z0-9-]{0,63}$/u.test(value);
const decimal = value => text(value) && /^-?\d{1,12}(?:\.\d{1,8})?%?$/u.test(value);
const shape = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
const list = (value, max, validate) => Array.isArray(value) && value.length <= max && Array.from(value).every(validate);
const distinct = values => new Set(values).size === values.length;
const byId = rows => new Map(rows.map(row => [row.id, row]));

// The caller supplies the independently frozen pin, not one computed from the report under review.
export function reconcileCampaign(index, frozenSha256, report) {
  requireThat(list(index, 64, row => shape(row, ['id', 'revisionSha256', 'findingKey']) &&
    key(row.id) && pin(row.revisionSha256) && key(row.findingKey)) && index.length > 0 &&
    distinct(index.map(row => row.id)), 'Invalid frozen change index.');
  requireThat(pin(frozenSha256) && sha(JSON.stringify(index)) === frozenSha256, 'Frozen change index differs.');
  const frozen = byId(index);
  requireThat(list(report, 64, row => {
    if (!shape(row, ['id', 'revisionSha256', 'outcome', 'reason', 'evidenceSha256', 'duplicateOf'])) return false;
    if (frozen.get(row.id)?.revisionSha256 !== row.revisionSha256 || !pin(row.revisionSha256) || !text(row.reason)) return false;
    if (row.outcome === 'uninspected') return row.evidenceSha256 === null && row.duplicateOf === null;
    if (!pin(row.evidenceSha256)) return false;
    if (row.outcome === 'duplicate') return key(row.duplicateOf) && row.duplicateOf !== row.id;
    return ['closed', 'unresolved'].includes(row.outcome) && row.duplicateOf === null;
  }) && distinct(report.map(row => row.id)), 'Invalid or repeated campaign report row.');
  const recorded = byId(report);
  const canonical = report.filter(row => ['closed', 'unresolved'].includes(row.outcome));
  requireThat(distinct(canonical.map(row => frozen.get(row.id).findingKey)), 'Repeated canonical finding.');
  for (const row of report.filter(item => item.outcome === 'duplicate')) {
    const target = recorded.get(row.duplicateOf);
    requireThat(['closed', 'unresolved'].includes(target?.outcome) &&
      frozen.get(row.id).findingKey === frozen.get(target.id).findingKey, 'Duplicate needs a matching direct canonical outcome.');
  }
  const rows = index.map(({ id, revisionSha256 }) => ({ ...(recorded.get(id) ?? {
    id, revisionSha256, outcome: 'uninspected', reason: 'No report row for frozen change.', evidenceSha256: null, duplicateOf: null
  }) }));
  const counts = { closed: 0, duplicate: 0, unresolved: 0, uninspected: 0 };
  for (const row of rows) counts[row.outcome]++;
  const blockers = rows.filter(row => ['unresolved', 'uninspected'].includes(row.outcome)).map(row => row.id);
  return { indexSha256: frozenSha256, reportStructure: 'valid', counts, blockers, rows,
    declaredCoverage: blockers.length ? 'blocked' : 'accounted-for', evidenceVerified: false, campaignCompletionVerified: false };
}

const claimFields = ['id', 'sourceId', 'revisionSha256', 'locator', 'framing', 'estimate', 'estimand', 'comparator'];
const claim = value => shape(value, claimFields) && key(value.id) && key(value.sourceId) && pin(value.revisionSha256) &&
  text(value.locator) && ['association', 'causal'].includes(value.framing) && decimal(value.estimate) &&
  text(value.estimand) && key(value.comparator);
const ids = values => list(values, 32, key) && distinct(values);
const slide = value => shape(value, ['id', 'number', 'defines', 'claims', 'notes', 'citations', 'evidenceIds']) && key(value.id) &&
  Number.isSafeInteger(value.number) && ids(value.defines) && ids(value.citations) && ids(value.evidenceIds) &&
  list(value.notes, 32, text) && list(value.claims, 32, claim) && distinct(value.claims.map(row => row.id));
const deck = value => shape(value, ['sha256', 'aspect', 'slides']) && pin(value.sha256) &&
  ['16:9', '4:3'].includes(value.aspect) && list(value.slides, 64, slide) && value.slides.length > 0 &&
  distinct(value.slides.map(row => row.id)) && value.slides.every((row, i) => row.number === i + 1);
const issueKinds = ['overflow', 'truncated-conclusion', 'clipped-axis-label', 'small-table', 'illegible-label', 'misplaced-visual'];
const view = value => shape(value, ['width', 'height']) && Number.isInteger(value.width) && Number.isInteger(value.height) &&
  value.width >= 320 && value.width <= 7680 && value.height >= 180 && value.height <= 4320;
const atAspect = (viewing, aspect) => aspect === '16:9' ? viewing.width * 9 === viewing.height * 16 : viewing.width * 3 === viewing.height * 4;
const layoutEntry = value => shape(value, ['id', 'deckSha256', 'slideId', 'number', 'scene', 'issue', 'verdict', 'evidenceSha256', 'view']) &&
  key(value.id) && pin(value.deckSha256) && key(value.slideId) && Number.isInteger(value.number) && value.number > 0 &&
  key(value.scene) && issueKinds.includes(value.issue) && ['issue-declared', 'clear-declared'].includes(value.verdict) &&
  pin(value.evidenceSha256) && view(value.view);
const anchor = (deck, row) => ({ deckSha256: deck.sha256, slideId: row.id, number: row.number, evidenceIds: [...row.evidenceIds] });
const sourceAnchor = ({ sourceId, revisionSha256, locator }) => ({ sourceId, revisionSha256, locator });

export function auditDeckRevision({ prior, candidate, sources, layout, intendedView }) {
  requireThat(deck(prior) && deck(candidate) && prior.sha256 !== candidate.sha256 && view(intendedView) &&
    atAspect(intendedView, candidate.aspect) && list(sources, 96, claim) && distinct(sources.map(row => row.id)) &&
    list(layout, 128, layoutEntry) && distinct(layout.map(row => JSON.stringify([row.deckSha256, row.id]))), 'Invalid deck audit records.');
  const expected = byId(sources);
  const current = byId(candidate.slides);
  const old = byId(prior.slides);
  const defined = new Set();
  const contentFindings = [];
  for (const row of candidate.slides) {
    const slide = anchor(candidate, row);
    for (const actual of row.claims) {
      const source = expected.get(actual.id);
      const add = (code, field) => contentFindings.push({ code, slide, claimId: actual.id,
        declaredSource: sourceAnchor(actual), expectedSource: source ? sourceAnchor(source) : null,
        ...(field ? { actual: actual[field], expected: source[field] } : {}) });
      if (!source) add('missing-source-record');
      else {
        if (!equal(sourceAnchor(actual), sourceAnchor(source))) add('wrong-source-locator-or-revision');
        if (actual.framing !== source.framing) add('framing-mismatch', 'framing');
        if (actual.estimate !== source.estimate) add('display-estimate-mismatch', 'estimate');
        if (actual.estimand !== source.estimand) add('estimand-mismatch', 'estimand');
        if (actual.comparator !== source.comparator) add('comparator-mismatch', 'comparator');
      }
      // The projection only records slide-level order. It cannot resolve order within a slide.
      if (!defined.has(actual.comparator) && !row.defines.includes(actual.comparator)) add('comparator-not-introduced');
    }
    for (const comparator of row.defines) defined.add(comparator);
  }
  const preservationFindings = [];
  for (const id of new Set([...old.keys(), ...current.keys()])) {
    const before = old.get(id), after = current.get(id);
    const add = field => preservationFindings.push({ field, prior: before ? anchor(prior, before) : null,
      candidate: after ? anchor(candidate, after) : null });
    if (!before || !after) add('slide-inventory');
    else for (const field of ['number', 'defines', 'claims', 'notes', 'citations', 'evidenceIds']) {
      if (!equal(before[field], after[field])) add(field);
    }
  }
  const isCurrent = (entry, version, slides) => entry.deckSha256 === version.sha256 &&
    entry.number === slides.get(entry.slideId)?.number && equal(entry.view, intendedView) && atAspect(entry.view, version.aspect);
  const priorIssues = layout.filter(entry => entry.verdict === 'issue-declared' && isCurrent(entry, prior, old));
  const candidateEntries = new Map(layout.filter(entry => isCurrent(entry, candidate, current)).map(entry => [entry.id, entry]));
  const layoutReplay = priorIssues.map(before => {
    const entry = candidateEntries.get(before.id);
    const after = entry && entry.evidenceSha256 !== before.evidenceSha256 &&
      ['slideId', 'scene', 'issue'].every(field => entry[field] === before[field]) ? entry : null;
    return { before, after, declaration: after?.verdict === 'clear-declared' ? 'correction-declared' :
      after ? 'issue-declared' : 'missing-matching-recheck', observationStatus: 'open' };
  });
  return { basis: 'supplied-records-only', priorSha256: prior.sha256, candidateSha256: candidate.sha256,
    intendedView, contentFindings, preservationFindings, layoutReplay, candidateLayoutDeclarations: [...candidateEntries.values()],
    disregardedLayoutDeclarations: layout.filter(entry => !isCurrent(entry, prior, old) && !isCurrent(entry, candidate, current)),
    layoutOnly: contentFindings.length || preservationFindings.length ? 'blocked' : 'unverified',
    renderObservation: 'not-performed', accessibilityReview: 'not-performed', scientificSupportVerified: false };
}

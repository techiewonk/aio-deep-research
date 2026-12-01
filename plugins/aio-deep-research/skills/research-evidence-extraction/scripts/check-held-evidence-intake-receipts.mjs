import { readingLedger } from './check-held-line-receipts.mjs';
import { referenceReceipt } from './check-revision-pinned-evidence-receipts.mjs';
import { documentReceipt } from './check-held-document-and-reading-receipts.mjs';

function need(ok, message) { if (!ok) throw new Error(message); }
const token = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 1000;
const page = x => Number.isSafeInteger(x) && x > 0;
const year = x => Number.isSafeInteger(x) && x >= 1000 && x <= 9999;
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
function rows(x) {
  need(Array.isArray(x) && x.length <= 64, 'Invalid or oversized list');
  return x;
}
function index(list) {
  const map = new Map();
  for (const row of rows(list)) {
    need(token(row?.id) && !map.has(row.id), 'Invalid or duplicate record ID');
    map.set(row.id, row);
  }
  return map;
}
function located({ source, at }) {
  const [{ fields }] = readingLedger([{ source, availability: 'full-text', fields: { theme: at } }]);
  need(fields.theme.locator, 'Unmatched source line');
  return fields.theme.locator;
}

// Administrative source roles, not a clinical evidence hierarchy or textual entailment check.
export function roleCrosswalk(records) {
  const roles = ['guideline', 'annotation', 'label'];
  const tiers = Object.fromEntries(roles.map(role => [role, []]));
  for (const row of index(records).values()) {
    const { id, role, field, value } = row;
    need(roles.includes(role) && token(field) && text(value), 'Invalid role assertion');
    const at = located(row);
    need(at.quote === `${field}: ${value}`, 'Unmatched field wording');
    tiers[role].push({ id, field, value, at });
  }
  const assertions = Object.values(tiers).flat();
  const conflicts = [...new Set(assertions.map(row => row.field))].flatMap(field => {
    const group = assertions.filter(row => row.field === field);
    return new Set(group.map(row => row.value)).size > 1
      ? [{ field, assertionIds: group.map(row => row.id), state: 'research-review' }] : [];
  });
  return { tiers, conflicts, recommendation: null };
}

// A neutral catalog identity lookup and a receipt for one explicitly requested pair.
export function identityReceipt(catalog, aliases, evidence) {
  const normalize = value => {
    need(text(value) && /^[A-Za-z0-9 -]+$/.test(value.trim()), 'Invalid toy alias');
    return value.trim().toLowerCase().replace(/ +/g, ' ');
  };
  need(token(catalog.sourceId) && token(catalog.release), 'Missing catalog identity');
  const identities = index(catalog.rows);
  const snapshot = { sourceId: catalog.sourceId, release: catalog.release, status: 'held',
    rows: [...identities.values()].map(({ id, aliases }) => ({ id, aliases: rows(aliases).map(normalize), properties: [] })) };
  const matches = rows(aliases).map(raw => {
    const normalized = normalize(raw);
    const { identity, id, candidateIds } = referenceReceipt(snapshot, normalized, null, null);
    return { raw, normalized, sourceId: catalog.sourceId, release: catalog.release, identity, id: id ?? null, candidateIds };
  });
  const ledger = index(evidence);
  const observations = [...ledger.values()].map(row => {
    const { id, subject, other, kind, state, derivedFrom } = row;
    need(identities.has(subject) && identities.has(other) && subject !== other &&
      ['label', 'annotation'].includes(kind), 'Invalid pair evidence');
    if (kind === 'label') {
      need(['current', 'withdrawn'].includes(state) && derivedFrom == null, 'Invalid label state');
    } else {
      const parent = ledger.get(derivedFrom);
      need(state === 'derived' && parent?.kind === 'label' && parent.subject === subject && parent.other === other,
        'Invalid annotation lineage');
    }
    return { id, subject, other, kind, state, derivedFrom: derivedFrom ?? null, at: located(row) };
  });
  const [left, right] = matches;
  const resolved = matches.length === 2 && left.identity === 'resolved' && right.identity === 'resolved' && left.id !== right.id;
  const pair = resolved ? observations.filter(row =>
    (row.subject === left.id && row.other === right.id) || (row.subject === right.id && row.other === left.id)) : [];
  const currentLabels = pair.filter(row => row.kind === 'label' && row.state === 'current');
  return { matches, labels: pair.filter(row => row.kind === 'label'), annotations: pair.filter(row => row.kind === 'annotation'),
    interaction: !resolved ? 'unresolved-identity' : currentLabels.length ? 'asserted-in-held-label' : 'unknown' };
}

// Page states describe supplied exports, not an independent lookup or a completeness guarantee.
export function exportIntake(exports) {
  const kinds = ['label', 'communication', 'recall', 'spontaneous-report', 'classification'];
  const bundles = [...index(exports).values()].map(entry => {
    const { id, kind, product, period, state, source } = entry;
    need(kinds.includes(kind) && token(product) && Array.isArray(period) && period.length === 2 &&
      period.every(date) && period[0] <= period[1] && ['complete', 'partial', 'failed'].includes(state), 'Invalid export');
    const [{ sourceId, version, sha256 }] = readingLedger([{ source, availability: 'full-text' }]);
    let incomplete = false;
    const records = new Map();
    const pages = rows(entry.pages).map(({ number, state: pageState, records: input }, i) => {
      need(number === i + 1 && ['held', 'missing', 'failed'].includes(pageState), 'Invalid page inventory');
      incomplete ||= pageState !== 'held';
      const ids = [];
      for (const row of index(input).values()) {
        const { id, revision, dated, submitter, value, supersedes } = row;
        need(pageState === 'held' && records.size < 64 && !records.has(id) && token(revision) && date(dated) &&
          dated >= period[0] && dated <= period[1] && (supersedes == null || (kind === 'classification' && token(supersedes))) &&
          (submitter == null || token(submitter)) && (value == null || text(value)) &&
          (kind !== 'spontaneous-report' || (submitter != null && value != null)), 'Invalid export record');
        records.set(id, { id, revision, dated, page: number, submitter: submitter ?? null, value: value ?? null,
          supersedes: supersedes ?? null, at: located({ source, at: row.at }) });
        ids.push(id);
      }
      return { number, state: pageState, ids };
    });
    need(pages.length > 0 && (state === 'failed' ? pages.every(p => p.state === 'failed') :
      state === 'partial' ? incomplete && pages.some(p => p.state === 'held') : !incomplete), 'Inconsistent export state');
    return { id, kind, product, period: [...period], source: { sourceId, version, sha256 }, pages, state,
      outcome: state === 'failed' ? 'failed' : state === 'partial' ? 'partial' : records.size ? 'returned' : 'empty',
      records: [...records.values()] };
  });
  const classifications = index(bundles.filter(x => x.kind === 'classification')
    .flatMap(x => x.records.map(row => ({ ...row, product: x.product }))));
  const superseded = new Set();
  for (const row of classifications.values()) {
    if (row.supersedes === null) continue;
    const prior = classifications.get(row.supersedes);
    need(prior?.product === row.product && prior.dated < row.dated, 'Unbound classification revision');
    superseded.add(prior.id);
  }
  const discordance = bundles.filter(x => x.kind === 'spontaneous-report').flatMap(({ id, product, records }) => {
    const differing = records.filter(a => records.some(b => b.submitter !== a.submitter && b.value !== a.value));
    return differing.length ? [{ exportId: id, product, recordIds: differing.map(row => row.id), state: 'research-review' }] : [];
  });
  return { exports: bundles, supersededClassifications: [...superseded], discordance,
    consensus: null, incidence: null, diagnosis: null, recommendation: null };
}

// Join a held source inventory to saved parser rows, not to suggestions from another document.
export function paperIntake(held, papers) {
  const position = at => [at.physical, at.line, at.start];
  const compare = (a, b) => position(a).reduce((order, point, i) => order || point - position(b)[i], 0);
  return [...index(papers).values()].map(({ id, sections, inventory, parsed }) => {
    const refs = [...index(inventory).values()];
    const parsedById = index(parsed);
    const bounds = rows(sections).flatMap(({ name, first, last }) => {
      need(text(name), 'Invalid section name');
      return [{ name, at: first }, { name, at: last }];
    });
    const receipt = documentReceipt(held, { sections: bounds, observations: [], references: refs.map(row => row.at) });
    need([...receipt.sections, ...receipt.references].every(row => row.at.source === id), 'Locator belongs to another paper');
    const sectionBounds = sections.map(({ name }, i) => {
      const first = receipt.sections[i * 2].at;
      const last = receipt.sections[i * 2 + 1].at;
      need(compare(first, last) <= 0, 'Reversed section bounds');
      return { name, first, last };
    });
    const references = refs.map(({ id }, i) => {
      const { at } = receipt.references[i];
      const match = /^(.+?) \| (\d{4})$/.exec(at.quote);
      need(match && text(match[1]) && year(Number(match[2])), 'Invalid source bibliography line');
      const source = { title: match[1].trim(), year: Number(match[2]) };
      const candidate = parsedById.get(id);
      parsedById.delete(id);
      if (!candidate) return { id, at, source, state: 'dropped', normalized: null };
      need(text(candidate.title) && year(candidate.year), 'Invalid parsed reference');
      const reported = { title: candidate.title.trim(), year: candidate.year };
      const flags = [source.year !== reported.year && 'year-conflict', source.title !== reported.title && 'title-conflict'].filter(Boolean);
      return { id, at, source, reported, state: flags.length ? 'unresolved' : 'accepted', flags,
        normalized: flags.length ? null : reported };
    });
    const coverage = held.coverage(id);
    const unexpected = [...parsedById.keys()];
    const incomplete = !coverage.complete || unexpected.length > 0 || references.some(row => row.state === 'dropped');
    return { id, sections: sectionBounds, references, coverage, unexpected,
      inventoryStatus: incomplete ? 'incomplete' : 'covered',
      reviewRequired: incomplete || references.some(row => row.state === 'unresolved') };
  });
}

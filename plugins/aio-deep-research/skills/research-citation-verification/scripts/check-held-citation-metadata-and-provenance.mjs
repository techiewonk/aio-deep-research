// Offline comparison of caller-held records. Does not perform lookups or inspect passages.
const text = (value, max = 512) => typeof value === 'string' && value.length > 0 &&
  value.length <= max && value === value.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const list = (value, min = 0) => Array.isArray(value) && value.length >= min && value.length <= 32 &&
  Array.from(value).every(item => item !== undefined);
const requireInput = condition => { if (!condition) throw new Error('Invalid held audit input.'); };
const year = value => Number.isInteger(value) && value >= 1000 && value <= 9999;
const validMetadata = data => text(data?.title) && year(data.year) &&
  list(data.authors, 1) && data.authors.every(author => text(author, 128));
const differences = (cited, held) => ['title', 'authors', 'year'].flatMap(field => {
  const a = cited[field], b = held[field];
  const same = field === 'authors' ? a.length === b.length && a.every((name, i) => name === b[i]) : a === b;
  return same ? [] : [{ field, cited: structuredClone(a), held: structuredClone(b) }];
});

export function auditHeldMetadata({ manifest, indexes, traces, claimedBlinded = false }) {
  requireInput(list(manifest, 1) && list(indexes, 1) && list(traces) && typeof claimedBlinded === 'boolean');
  const keys = new Set();
  for (const row of manifest) {
    requireInput(text(row?.key, 96) && !keys.has(row.key) && validMetadata(row) && text(row.passageSupport, 128));
    keys.add(row.key);
  }
  const required = new Set(indexes);
  requireInput(required.size === indexes.length && indexes.every(id => text(id, 96)));
  const byKey = new Map(manifest.map(({ key }) => [key, new Map()]));
  const receipts = new Set();
  for (const trace of traces) {
    requireInput(keys.has(trace?.key) && required.has(trace.index) && text(trace.receipt, 128) &&
      !receipts.has(trace.receipt) && !byKey.get(trace.key).has(trace.index) && list(trace.candidates));
    requireInput(trace.outcome === 'records' ? trace.candidates.length > 0 && trace.candidates.every(validMetadata) :
      ['no-match', 'unavailable'].includes(trace.outcome) && trace.candidates.length === 0);
    receipts.add(trace.receipt);
    byKey.get(trace.key).set(trace.index, trace);
  }
  const rows = manifest.map(cited => {
    const checks = indexes.map(index => {
      const trace = byKey.get(cited.key).get(index);
      if (!trace) return { index, state: 'unverifiable' };
      const receipt = { index, receipt: trace.receipt };
      if (trace.outcome !== 'records') return { ...receipt, state: trace.outcome };
      if (trace.candidates.length > 1) return { ...receipt, state: 'ambiguous', candidateCount: trace.candidates.length };
      const deltas = differences(cited, trace.candidates[0]);
      return { ...receipt, state: deltas.length ? 'conflict' : 'match', deltas };
    });
    return { key: cited.key, checks, metadataCleared: checks.every(check => check.state === 'match'),
      passageSupport: cited.passageSupport };
  });
  return { schemaVersion: 1, mode: 'held-only', auditDesignation: claimedBlinded ? 'isolation-unverified' : 'not-claimed-blinded',
    fullCoverage: rows.every(row => row.checks.every(check => check.state !== 'unverifiable' && check.state !== 'unavailable')),
    rows };
}

// Admission to a metadata worklist only; the caller supplies the separate decision receipt.
export function intakeHeldLeads({ leads, decisions = [] }) {
  requireInput(list(leads, 1) && list(decisions));
  const byId = new Map();
  const receipts = new Set();
  for (const lead of leads) {
    requireInput(text(lead?.id, 96) && !byId.has(lead.id) && text(lead.discoveryReceipt, 128) &&
      !receipts.has(lead.discoveryReceipt) && validMetadata(lead) && text(lead.recordId, 128));
    receipts.add(lead.discoveryReceipt);
    byId.set(lead.id, lead);
  }
  const byLead = new Map();
  for (const decision of decisions) {
    requireInput(byId.has(decision?.leadId) && !byLead.has(decision.leadId) && text(decision.reviewReceipt, 128) &&
      !receipts.has(decision.reviewReceipt));
    requireInput(decision.outcome === 'matched' ? validMetadata(decision.record) && text(decision.record.recordId, 128) :
      decision.outcome === 'unresolved' && decision.record === null);
    receipts.add(decision.reviewReceipt);
    byLead.set(decision.leadId, decision);
  }
  return leads.map(lead => {
    const initial = { leadId: lead.id, discoveryReceipt: lead.discoveryReceipt, state: 'unverified-lead' };
    const decision = byLead.get(lead.id);
    if (!decision) return initial;
    const { reviewReceipt, record } = decision;
    const deltas = record ? differences(lead, record) : [];
    if (!record || lead.recordId !== record.recordId || deltas.some(({ field }) => field !== 'year')) {
      return { ...initial, reviewReceipt, state: 'held-review-unresolved' };
    }
    const { recordId, title, authors, year } = record;
    return { ...initial, reviewReceipt, state: 'advance-to-metadata-worklist', deltas,
      record: { recordId, title, authors: [...authors], year } };
  });
}

const date = value => typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function editionReceipt(row) {
  requireInput(text(row?.editionId, 128) && date(row.datedOn) && text(row.language, 64) && text(row.locator) &&
    typeof row.revisionSha256 === 'string' && /^[a-f0-9]{64}$/.test(row.revisionSha256));
  const { editionId, datedOn, language, locator, revisionSha256 } = row;
  return { editionId, datedOn, language, locator, revisionSha256 };
}

// Labels supplied translation ambiguity; it does not evaluate language or philosophy.
export function recordHeldTranslation({ original, translation, inference }) {
  const from = editionReceipt(original), to = editionReceipt(translation);
  requireInput(from.editionId !== to.editionId && from.revisionSha256 !== to.revisionSha256 &&
    from.datedOn < to.datedOn && translation.originalEditionId === from.editionId &&
    text(inference?.statement) && text(inference.translationPhrase) && inference.translationEditionId === to.editionId &&
    typeof inference.dependsOnWording === 'boolean' && typeof inference.ambiguousWording === 'boolean');
  return { original: from, translation: { ...to, originalEditionId: from.editionId }, inference: {
    statement: inference.statement, translationPhrase: inference.translationPhrase, translationEditionId: to.editionId,
    dependsOnWording: inference.dependsOnWording, ambiguousWording: inference.ambiguousWording,
    state: inference.dependsOnWording && inference.ambiguousWording ? 'unresolved-translation-ambiguity' : 'not-assessed',
  } };
}

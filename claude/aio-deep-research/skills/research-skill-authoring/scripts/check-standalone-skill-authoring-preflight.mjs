import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
const report = issues => ({ ok: issues.length === 0, issues });
const duplicates = values => [...new Set(values.filter((value, i) => values.indexOf(value) !== i))];

export function reviewRole({ selectedSkills, registry, granted, requests, producer, reviewer }) {
  const registered = new Set(registry);
  const issues = selectedSkills.filter(id => !registered.has(id)).map(id => ({ code: 'stale-skill', id }));
  const access = requests.map(({ capability, requestedBy }) => {
    const isGranted = granted.includes(capability);
    if (!isGranted) issues.push({ code: 'ungranted-access', capability, requestedBy });
    return { capability, requestedBy, disposition: isGranted ? 'already-granted' : 'not-granted' };
  });
  if (producer === reviewer) issues.push({ code: 'producer-self-signoff', role: producer });
  return { ...report(issues), selectedSkills: [...selectedSkills], access };
}

export function lintBundle({ hub, hubBudgetBytes, documents }) {
  const issues = [];
  const byPath = new Map(documents.map(doc => [doc.path, doc]));
  for (const path of duplicates(documents.map(doc => doc.path))) issues.push({ code: 'duplicate-path', path });
  const reachable = new Set();
  const pending = [hub];
  while (pending.length > 0) {
    const path = pending.pop();
    if (reachable.has(path)) continue;
    reachable.add(path);
    const doc = byPath.get(path);
    if (!doc) issues.push({ code: 'unresolved-document', path });
    else pending.push(...doc.links);
  }
  if (byPath.has(hub)) {
    const bytes = Buffer.byteLength(byPath.get(hub).body, 'utf8');
    if (!Number.isSafeInteger(hubBudgetBytes) || hubBudgetBytes < 1) issues.push({ code: 'invalid-hub-budget', path: hub });
    else if (bytes > hubBudgetBytes) issues.push({ code: 'oversized-hub', path: hub, bytes, limit: hubBudgetBytes });
  }
  const descriptions = new Map();
  const rules = new Map();
  for (const doc of documents) {
    if (doc.description !== undefined) {
      const trigger = doc.description.trim().replace(/\s+/gu, ' ').toLowerCase();
      if (!trigger) issues.push({ code: 'empty-trigger-description', path: doc.path });
      else if (descriptions.has(trigger)) issues.push({ code: 'duplicate-trigger-description', paths: [descriptions.get(trigger), doc.path] });
      else descriptions.set(trigger, doc.path);
    }
    if (/\{\{\s*handoff\s*\}\}/iu.test(doc.body)) issues.push({ code: 'unfilled-handoff', path: doc.path });
    if (!reachable.has(doc.path)) continue;
    for (const { id, version } of doc.normative ?? []) {
      if (!rules.has(id)) rules.set(id, []);
      rules.get(id).push({ path: doc.path, version });
    }
  }
  for (const [id, declarations] of rules) {
    if (new Set(declarations.map(row => row.version)).size > 1) issues.push({ code: 'conflicting-normative-versions', id, declarations });
  }
  return report(issues);
}

// Canonicalize JSON records: keep array order but ignore object insertion order.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function entryKey({ sourceId, revision, excerptId }) {
  return JSON.stringify([sourceId, revision, excerptId]);
}

export function inspectAdaptation(bundle, review) {
  const issues = [];
  const excerpts = new Map();
  for (const excerpt of bundle.excerpts) {
    const key = entryKey(excerpt);
    if (excerpts.has(key)) issues.push({ code: 'duplicate-excerpt', key });
    if (!excerpt.sourceId || !excerpt.revision || !excerpt.excerptId || digest(excerpt.text) !== excerpt.sha256) {
      issues.push({ code: 'invalid-source-pin', key });
    }
    if (!['included', 'excluded'].includes(excerpt.disposition)) issues.push({ code: 'invalid-excerpt-disposition', key });
    excerpts.set(key, excerpt);
  }
  for (const draftId of duplicates(bundle.drafts.map(draft => draft.id))) issues.push({ code: 'duplicate-draft', draftId });
  for (const draft of bundle.drafts) {
    for (const [section, entries] of Object.entries({ index: draft.index, glossary: draft.glossary, decisions: draft.decisions })) {
      for (const entry of entries) {
        const location = { draftId: draft.id, section, entryId: entry.id };
        if (entry.anchors.length === 0) issues.push({ code: section === 'decisions' ? 'unanchored-decision' : 'unanchored-entry', ...location });
        for (const anchor of entry.anchors) {
          const key = entryKey(anchor);
          const excerpt = excerpts.get(key);
          if (!excerpt) issues.push({ code: 'unresolved-source-anchor', ...location, key });
          else if (excerpt.disposition === 'excluded') issues.push({ code: 'excluded-excerpt', ...location, key });
        }
      }
    }
  }
  const bundleDigest = digest(canonical(bundle));
  const reviewState = review == null ? 'not-recorded' : review.bundleDigest !== bundleDigest ? 'stale' : issues.length ? 'blocked' : 'matches-modeled-bundle';
  if (reviewState === 'stale') issues.push({ code: 'stale-adaptation-review' });
  return { ...report(issues), bundleDigest, reviewState };
}

export function checkTouchedInterface({ before, after, examples, regressions }) {
  const changedFields = [...new Set([...Object.keys(before.fields), ...Object.keys(after.fields)])]
    .sort().filter(field => !isDeepStrictEqual(before.fields[field], after.fields[field]) || Object.hasOwn(before.fields, field) !== Object.hasOwn(after.fields, field));
  const issues = [];
  if (changedFields.length > 0) {
    if (before.revision === after.revision) issues.push({ code: 'unchanged-interface-revision', revision: after.revision });
    for (const example of examples) {
      if (example.revision !== after.revision || !isDeepStrictEqual(example.fields, after.fields)) {
        issues.push({ code: 'stale-worked-example', id: example.id, expectedRevision: after.revision });
      }
    }
    for (const field of changedFields) {
      if (!regressions.some(check => check.revision === after.revision && check.fields.includes(field))) {
        issues.push({ code: 'missing-interface-regression', field, expectedRevision: after.revision });
      }
    }
  }
  return { ...report(issues), changedFields };
}

export function preflightCatalog({ draft, proposal }) {
  const issues = [];
  if (draft.id !== proposal.id) issues.push({ code: 'catalog-id-mismatch', draftId: draft.id, proposalId: proposal.id });
  if (proposal.summaryClauses.length === 0) issues.push({ code: 'missing-catalog-summary' });
  for (const { capability, text } of proposal.summaryClauses) {
    const unsupportedBy = [];
    if (!draft.triggerCapabilities.includes(capability)) unsupportedBy.push('trigger');
    if (!draft.acceptanceCapabilities.includes(capability)) unsupportedBy.push('acceptance');
    if (unsupportedBy.length > 0) issues.push({ code: 'overbroad-catalog-promise', capability, text, unsupportedBy });
  }
  return { ...report(issues), summary: proposal.summaryClauses.map(clause => clause.text).join(' ') };
}

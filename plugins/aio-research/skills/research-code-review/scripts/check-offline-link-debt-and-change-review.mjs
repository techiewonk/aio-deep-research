import { posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { coverage } from './check-revision-pinned-change-impact-and-coverage.mjs';

// The caller supplies a fixed package inventory. This is not a general Markdown parser.
export function auditLocalLinks(source, markdown, paths, notes = []) {
  const inventory = new Set(paths);
  if (!inventory.has(source)) throw new Error('Source must be in the supplied inventory');
  const directory = posix.dirname(source);
  const relative = path => {
    const dest = posix.relative(directory, path);
    return dest.startsWith('../') ? dest : `./${dest}`;
  };
  return markdown.split(/\r?\n/).flatMap((text, index) => {
    // One bare inline link or title reference per fixture line; ignore all other Markdown.
    const inline = text.match(/^\s*\[[^\[\]]+\]\(([^()\s]+)\)\s*$/);
    const wiki = text.match(/^\s*\[\[([^\[\]]+)\]\]\s*$/);
    if (!inline && !wiki) return [];
    const target = (inline ?? wiki)[1];
    const row = { source, line: index + 1, target };
    if (wiki) {
      const declared = [...new Set(notes.filter(note => note.title === target).map(note => note.path))];
      const candidates = declared.filter(path => inventory.has(path)).sort();
      return [{ ...row, status: candidates.length > 1 ? 'ambiguous-title' : candidates.length ? 'ok' : 'missing',
        alternatives: candidates.map(relative), absent: declared.filter(path => !inventory.has(path)).sort() }];
    }
    if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(target)) return [];
    const name = target.split(/[?#]/, 1)[0];
    // This bounded format excludes whitespace, escapes and encoded path components.
    if (!/^[\w./-]+$/.test(name)) return [];
    const resolved = posix.normalize(posix.join(directory, name));
    if (resolved === '..' || resolved.startsWith('../')) return [{ ...row, status: 'outside-package' }];
    if (inventory.has(resolved)) return [{ ...row, status: 'ok', resolved }];
    const candidates = [...inventory].filter(path => path.toLowerCase() === resolved.toLowerCase()).sort();
    return [{ ...row, status: candidates.length ? 'wrong-case' : 'missing', alternatives: candidates.map(relative) }];
  });
}

const priority = { 'reproducibility-blocker': 0, 'reproducibility-risk': 1, cosmetic: 2 };

// Root IDs are supplied by a reviewer; text similarity is not evidence of a shared cause.
export function registerDebt({ base, head, retirements = [] }) {
  if (!base.revision || !head.revision || base.revision === head.revision) throw new Error('Expected distinct revisions');
  function byRoot(snapshot) {
    const roots = new Map();
    for (const row of snapshot.items) {
      if (roots.has(row.id) || !row.id || !Object.hasOwn(priority, row.impact.level) || !row.impact.reason ||
          !row.impact.site || row.symptoms.some(s => !s.id || !s.site) ||
          row.consumers.some(c => !c.id || !c.site) ||
          (row.effort !== null && !(Number.isFinite(row.effort.hours) && row.effort.hours > 0 && row.effort.basis))) {
        throw new Error('Expected uniquely identified debt with located evidence and estimate or null');
      }
      roots.set(row.id, row);
    }
    return roots;
  }
  const before = byRoot(base);
  const after = byRoot(head);
  const current = [...after.values()].map(row => ({ ...row, revision: head.revision,
    status: before.has(row.id) ? 'persistent' : 'introduced', ...(before.has(row.id) ? { prior: before.get(row.id), priorRevision: base.revision } : {}),
    distinctConsumers: new Set(row.consumers.map(c => c.id)).size }));
  current.sort((a, b) => priority[a.impact.level] - priority[b.impact.level] || b.distinctConsumers - a.distinctConsumers ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const absent = [...before.values()].filter(row => !after.has(row.id)).map(row => {
    const receipts = retirements.filter(r => r.id === row.id && r.revision === head.revision &&
      r.status === 'passed' && row.retirementAssertion && r.assertion === row.retirementAssertion && r.site);
    return { prior: row, priorRevision: base.revision, status: receipts.length === 1 ? 'retirement-recorded' : 'open-unconfirmed',
      receipt: receipts.length === 1 ? receipts[0] : null };
  });
  return { current, absent };
}

export function lintMockManifests(contract, manifests) {
  const conflicts = manifests.flatMap(host => [
    ...(host.capabilities[contract.capability] !== 'read-only' ? [{ host: host.id,
      field: `capabilities.${contract.capability}`, expected: 'read-only', actual: host.capabilities[contract.capability] }] : []),
    ...Object.entries(contract.fields).flatMap(([field, expected]) => {
      const actual = Object.hasOwn(host.fields, field) ? host.fields[field] : 'missing';
      return actual === expected ? [] : [{ host: host.id, field: `fields.${field}`, expected, actual }];
    }),
  ]);
  return { evidenceKind: 'mock declarations', liveStatus: 'unknown', conflicts };
}

export function reviewImpact({ base, head, surfaces, observations, charter, proposed, ownerRecords }) {
  const changes = surfaces.map(row => {
    const renamed = row.before.name !== row.after.name;
    const exact = observations.filter(o => o.surface === row.id && o.revision === head);
    const hasAssertion = (kind, consumer, expected) => {
      const matches = exact.filter(o => o.kind === kind && o.consumer === consumer);
      return matches.length === 1 && matches[0].outcome === 'pass' && matches[0].fixture && matches[0].command &&
        isDeepStrictEqual(matches[0].expected, expected) && isDeepStrictEqual(matches[0].actual, expected);
    };
    const reuse = row.alternative?.kind === 'reuse' || row.alternative?.kind === 'no-change';
    const checks = row.consumers.map(({ id, site }) => ({ id, site, required: true }));
    const receipts = exact.filter(o => o.kind === 'consumer' && row.consumers.some(c => c.id === o.consumer &&
      hasAssertion('consumer', c.id, c.expected)));
    const consumerCoverage = coverage(head, checks, receipts);
    const issues = [];
    if (renamed && !hasAssertion('legacy', null, row.before.value)) issues.push('legacy-coverage-missing');
    if (!renamed && !isDeepStrictEqual(row.before.value, row.after.value)) issues.push('value-changed');
    if (!hasAssertion('current', null, row.after.value)) issues.push('current-assertion-missing');
    if (consumerCoverage.blockers.length) issues.push('consumer-coverage-missing');
    if (renamed && (!reuse || !row.alternative.tradeoff || !row.rollback?.trigger || !row.rollback?.restore)) {
      issues.push('alternative-or-rollback-missing');
    }
    return { id: row.id, before: row.before, after: row.after, consumers: row.consumers,
      alternative: row.alternative, rollback: row.rollback, consumerCoverage, issues };
  });
  const scope = proposed.map(({ id, site }) => {
    const permitted = charter.revision === base && [...charter.allowed, ...charter.exceptions].includes(id);
    const records = ownerRecords.filter(r => r.id === id && r.base === base && r.head === head && r.separate === true && r.site);
    return { id, site, charterSite: charter.site, status: permitted ? 'fits-base-charter'
      : records.length === 1 ? 'separate-record-present-needs-validation' : 'separate-owner-decision-required' };
  });
  return { changes, scope, authorization: 'not-established' };
}

export function retentionFlags(records) {
  return records.flatMap(({ id, site, dirty, unmerged }) => {
    if (!id || !site) throw new Error('Expected a located snapshot record');
    const reasons = [...(dirty === true ? ['dirty'] : []), ...(unmerged === true ? ['unmerged'] : [])];
    return reasons.length ? [{ id, site, reasons, disposition: 'retain' }] : [];
  });
}

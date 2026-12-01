import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function loadFixture() {
  const markdown = readFileSync(new URL('../assets/performance-architecture-and-change-triage.md', import.meta.url), 'utf8');
  const blocks = [...markdown.matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one fictional review fixture');
  return JSON.parse(blocks[0][1]);
}

// Deterministic replay of supplied fictional metadata, not a source analyzer or evidence verifier.
export function replay({ performance: p, architecture: a, change: c }) {
  const b = p.benchmark;
  const paths = p.paths.map(path => {
    if (path.coverage !== 'inspected') return { ...path, disposition: 'uninspected' };
    if (path.reachability === 'traced' && b?.pin && b.site === path.site &&
        ['revision', 'workload', 'environment', 'input'].every(key => p[key] && b[key] === p[key]) &&
        Number.isFinite(b.ms) && Number.isFinite(b.totalMs) && b.ms > b.totalMs / 2 && b.ms <= b.totalMs) {
      return { ...path, disposition: 'measured-in-receipt', benchmark: b.pin, ms: b.ms, totalMs: b.totalMs };
    }
    return { ...path, disposition: path.candidate ? 'static-candidate' : 'no-matching-hotspot-receipt' };
  });
  const edges = a.edges.map(edge => {
    if (!edge.to) return { ...edge, disposition: 'unknown' };
    const rule = a.rules.find(r => r.approved === true && r.locator && r.from === edge.from && r.to === edge.to);
    return rule ? { ...edge, disposition: 'prohibited', rule: rule.locator } : { ...edge, disposition: 'observed-only' };
  });
  const terms = a.terms.map(row => ({ ...row, disposition: !row.owner || !row.definition ? 'unknown' :
    a.terms.some(other => other.term === row.term && other.owner && other.definition && other.definition !== row.definition)
      ? 'conflicting-definition' : 'defined' }));

  function checkStatus(id) {
    const current = c.checks.filter(r => r.id === id && r.head === c.head);
    if (current.length > 1) return 'ambiguous';
    if (current.length === 1) {
      const [row] = current;
      if (row.status === 'not-run') return 'not-run';
      return row.pin && ['passed', 'failed'].includes(row.status) ? row.status : 'unverified';
    }
    return c.checks.some(r => r.id === id) ? 'stale' : 'missing';
  }
  const required = c.required?.head === c.head && c.required.ids.length > 0
    ? c.required.ids.map(id => ({ id, status: checkStatus(id), checked: checkStatus(id) === 'passed' })) : null;
  const threads = c.threads.map(t => ({ id: t.id, originalAnchor: t.anchor, discussion: t.movedDiscussion,
    status: t.resolution?.head === c.head && t.resolution.anchor && t.resolution.pin ? 'resolved' :
      t.head !== c.head || t.movedDiscussion ? 'stale' : 'open' }));
  const criteria = c.criteria.map(row => ({ ...row, status: checkStatus(row.check) === 'passed' ? 'closure-recorded' : 'open' }));
  const comparison = c.comparison;
  const regression = Boolean(comparison?.pin && comparison.base === c.base && comparison.head === c.head &&
    comparison.check && comparison.workload && comparison.before === 'passed' && comparison.after === 'failed');
  const estimator = c.estimator?.base === c.base && c.estimator.head === c.head && c.estimator.pin &&
    c.groups.some(g => g.kind === 'behavior' && g.evidence === c.estimator.pin) ? c.estimator : null;
  const ready = required !== null && required.every(r => r.checked) && threads.every(t => t.status === 'resolved') &&
    criteria.every(r => r.status === 'closure-recorded') && !regression && c.issue.closure === 'explicit' &&
    ['build', 'golden', 'seeded-error', 'manual-replay'].every(id => checkStatus(id) === 'passed') &&
    c.groups.every(g => !g.unchecked || checkStatus(g.unchecked) === 'passed');
  return {
    evidenceKind: 'fictional metadata replay',
    performance: { revision: p.revision, paths, profiler: p.profiler },
    architecture: { revision: a.revision, edges, terms },
    change: { base: c.base, head: c.head, diff: c.diff, template: c.template, dirty: c.dirty,
      disposition: c.dirty || !ready ? 'retain for follow-up' : 'request separate integration decision',
      status: ready ? 'checks-recorded' : 'not-ready', issue: c.issue, required, threads, criteria,
      regression, regressionReceipt: regression ? comparison.pin : null,
      groups: c.groups, estimator, migration: c.migration,
      checks: Object.fromEntries(c.checks.map(({ id }) => [id, checkStatus(id)])),
      actions: 'local draft only; no external or repository changes' }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(replay(loadFixture()), null, 2));
}

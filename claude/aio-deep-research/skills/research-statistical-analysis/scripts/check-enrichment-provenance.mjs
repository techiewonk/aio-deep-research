import { label, object, provenance, requireThat, revisioned, sha } from './reference-pinned-analysis-guards.mjs';

function ids(values, { unique = true, empty = false, limit = 32 } = {}) {
  return Array.isArray(values) && (empty || values.length > 0) && values.length <= limit &&
    values.every(label) && (!unique || new Set(values).size === values.length);
}

function choose(n, k) {
  let ways = 1;
  for (let i = 1; i <= Math.min(k, n - k); ++i) ways = (ways * (n - i + 1)) / i;
  return ways;
}

export function auditEnrichment({ list, mapping, library, background }) {
  requireThat(revisioned(list) && ids(list.ids, { unique: false, limit: 128 }), 'Invalid submitted list.');
  requireThat(revisioned(mapping) && object(mapping.aliases) &&
    Object.entries(mapping.aliases).every(([from, to]) => label(from) && label(to)), 'Invalid ID mapping.');
  requireThat(revisioned(background) && ids(background.ids), 'Invalid eligible background.');
  requireThat(revisioned(library) && object(library.terms), 'Invalid term library.');
  const terms = Object.entries(library.terms);
  requireThat(terms.length > 0 && terms.length <= 32 && terms.every(([term, members]) =>
    label(term) && ids(members, { empty: true })), 'Invalid term catalog.');

  const universe = new Set(background.ids);
  const submitted = new Set();
  const duplicates = [];
  for (const id of list.ids) {
    if (submitted.has(id)) duplicates.push(id);
    submitted.add(id);
  }
  const canonical = new Set();
  const unmapped = [], outsideBackground = [], aliasesCollapsed = [], eligible = [];
  for (const inputId of submitted) {
    if (!Object.hasOwn(mapping.aliases, inputId)) {
      unmapped.push(inputId);
      continue;
    }
    const row = { inputId, canonicalId: mapping.aliases[inputId] };
    if (!universe.has(row.canonicalId)) {
      outsideBackground.push(row);
      continue;
    }
    eligible.push(row);
    if (canonical.has(row.canonicalId)) aliasesCollapsed.push(row);
    canonical.add(row.canonicalId);
  }
  const lineage = { list: provenance(list), mapping: provenance(mapping), library: provenance(library),
    background: provenance(background) };
  const method = { raw: 'hypergeometric-upper-tail', adjustment: 'Holm', minimumCoverage: 0.75 };
  const coverage = { eligible: eligible.length, submitted: submitted.size,
    fraction: eligible.length / submitted.size, minimum: method.minimumCoverage };
  const passed = coverage.fraction >= coverage.minimum;
  const result = { lineage, method, coverage, status: passed ? 'computed' : 'failed-coverage',
    familySha256: sha({ mapping: lineage.mapping.sha256, library: lineage.library.sha256,
      background: lineage.background.sha256, method }),
    plannedTerms: terms.map(([term]) => term), eligibleUniverseSize: universe.size,
    eligible, duplicates, unmapped, outsideBackground, aliasesCollapsed, canonicalIds: [...canonical], results: [] };
  if (!passed) return result;

  const N = universe.size;
  const n = canonical.size;
  const denominator = choose(N, n);
  result.results = terms.map(([term, members]) => {
    const eligibleMembers = members.filter(id => universe.has(id));
    const K = eligibleMembers.length;
    const overlap = eligibleMembers.filter(id => canonical.has(id));
    let numerator = 0;
    for (let x = Math.max(overlap.length, n - (N - K)); x <= Math.min(K, n); ++x) {
      numerator += choose(K, x) * choose(N - K, n - x);
    }
    return { term, eligibleTermSize: K, overlap, rawTail: [numerator, denominator], rawP: numerator / denominator };
  });
  let adjusted = 0;
  const ranked = [...result.results].sort((a, b) => a.rawP - b.rawP);
  for (const [rank, row] of ranked.entries()) {
    adjusted = Math.max(adjusted, Math.min(1, (ranked.length - rank) * row.rawP));
    row.adjustedP = adjusted;
  }
  return result;
}

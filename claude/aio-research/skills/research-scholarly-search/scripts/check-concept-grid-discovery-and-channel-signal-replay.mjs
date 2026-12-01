// Pure replay helpers for held, fictional literature records. No retrieval.
export function signalLedger(channels, snapshots, outlier, event = null) {
  if (new Set(snapshots.map(row => row.channel)).size !== snapshots.length) throw new Error('Expected one snapshot per observed channel');
  const rows = channels.map(channel => {
    const snapshot = snapshots.find(row => row.channel === channel);
    if (!snapshot) return { channel, status: 'unobserved', date: null, denominator: null, rate: null };
    const { date, denominator, matches } = snapshot;
    if (!Number.isInteger(denominator) || denominator <= 0 || !Number.isInteger(matches) || matches < 0 || matches > denominator) {
      throw new Error('Invalid channel denominator or match count');
    }
    return { channel, status: 'observed', date, denominator, matches, rate: matches / denominator };
  });
  return { rows, outlier: outlier && { ...outlier, includedInRates: false }, event,
    trend: 'not established: no comparable time series',
    causalConclusion: event ? 'withheld: timing alone is not causal evidence' : null };
}

// Compare outcomes recorded with two exact toy submissions; do not evaluate provider syntax.
export function compareSentinel(correct, broken, sentinel) {
  return { sentinel, differingStrings: correct.query !== broken.query,
    runs: [correct, broken].map(({ query, ids }) => ({ query, missedSentinel: !ids.includes(sentinel) })) };
}

export function discoveryReceipt(grid, attempts, selectedIds) {
  const ranked = new Map();
  const identities = new Map();
  const coverage = [];
  const unresolved = [];
  const seen = new Set();
  let rawCount = 0;
  for (const attempt of attempts) {
    const { index, query, status, rows, reason } = attempt;
    const translation = grid.translations.find(entry => entry.index === index);
    if (!translation || translation.query !== query || seen.has(index)) throw new Error('Unbound or repeated index attempt');
    seen.add(index);
    const { language, kind } = translation;
    const binding = { index, query, gridId: grid.id, concepts: [...grid.concepts], language, kind };
    if (status === 'failed' || status === 'unsearched') {
      if (rows.length || !reason) throw new Error('Unexpected rows or missing reason');
      coverage.push({ ...binding, status, reason, rawCount: null, newUniqueCount: null, absence: 'unknown' });
      continue;
    }
    if (status !== 'held' && status !== 'partial') throw new Error('Invalid export status');
    if (status === 'partial' && !reason) throw new Error('Partial export requires reason');
    const entry = { ...binding, status, reason, rawCount: rows.length, newUniqueCount: 0 };
    coverage.push(entry);
    rawCount += rows.length;
    const nativeIds = new Set();
    for (const { nativeId, identity, version, aliasCandidates = [] } of rows) {
      if (!nativeId || nativeIds.has(nativeId)) throw new Error('Invalid or duplicate native ID');
      nativeIds.add(nativeId);
      const member = { ...binding, nativeId, version };
      const candidates = [...new Set(aliasCandidates)];
      const conflict = candidates.length > 1;
      const id = JSON.stringify([index, nativeId]);
      if (conflict) unresolved.push({ id, candidates });
      const key = !conflict && identity && version ? JSON.stringify([identity, version]) : JSON.stringify([index, nativeId, null]);
      if (!ranked.has(key)) {
        ranked.set(key, { id, members: [] });
        entry.newUniqueCount++;
      }
      const work = ranked.get(key);
      work.members.push(member);
      if (identity && !conflict) {
        if (!identities.has(identity)) identities.set(identity, new Set());
        identities.get(identity).add(work.id);
      }
    }
  }
  const indexCount = work => new Set(work.members.map(member => member.index)).size;
  const ranking = [...ranked.values()].sort((a, b) => indexCount(b) - indexCount(a));
  ranking.forEach((work, offset) => {
    work.rank = offset + 1;
    work.rationale = `${indexCount(work)} held index sighting(s); ties retain import order`;
  });
  const selected = selectedIds.map(id => {
    const retained = ranking.find(work => work.id === id);
    if (!retained) throw new Error('Selected ID not retained');
    return retained;
  });
  return { rawCount, uniqueCount: ranking.length, gridId: grid.id, coverage,
    complete: coverage.length === grid.translations.length && coverage.every(entry => entry.status === 'held'),
    ambiguities: [...identities].filter(([, ids]) => ids.size > 1).map(([identity, ids]) => ({ identity, ids: [...ids] })),
    ranking, selected, unresolved };
}

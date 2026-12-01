// Pure transforms for pre-transcribed, held records. No acquisition or source verification.
export function effectLedger(reported, derived) {
  const { a, b, c, d } = derived.cells;
  const valid = [a, b, c, d].every(cell => Number.isSafeInteger(cell?.count) && cell.count >= 0 && cell.locator);
  const value = valid && a.count + b.count > 0 && c.count > 0
    ? (a.count / (a.count + b.count)) / (c.count / (c.count + d.count)) : null;
  return [
    { ...reported, origin: 'reported' },
    { ...derived, origin: 'derived', scale: 'raw-ratio', value,
      formula: '(a/(a+b))/(c/(c+d))', denominator: 'success plus other in each group',
      pooling: derived.denominatorDispute || value === null ? 'blocked' : 'review-required' },
  ];
}

export function noticeHistory(notices) {
  const fields = notices.flatMap(({ revision, fields }) => fields.map(field => ({ ...field, revision })));
  return fields.map(row => ({ ...row,
    state: row.statement === null ? 'not-reported' : row.explicitAbsence ? 'explicitly-absent' : 'stated',
    supersededBy: fields.filter(next => next.field === row.field && next.statement !== null &&
      next.revision > row.revision && next.replaces === row.revision)
      .map(({ revision, locator }) => ({ revision, locator })),
  }));
}

export function issueDigest(snapshots) {
  const articles = new Map();
  for (const { revision, issueId, items } of snapshots) {
    for (const { id, locator, abstractLocator, original, language, translation } of items) {
      if (!id) throw new Error('Stable article identifier required');
      const sightings = articles.get(id) ?? [];
      const available = typeof original === 'string' && original.trim() !== '';
      sightings.push({ revision, issueId, locator, abstract: {
        state: available ? 'available' : 'unavailable', locator: abstractLocator ?? locator,
        original: available ? { language, text: original } : null,
        translation: available ? translation ?? null : null,
      } });
      articles.set(id, sightings);
    }
  }
  return articles;
}

export function lookupCatalog(snapshot, { key, by = 'accession', namespace }) {
  const { release, locator, records } = snapshot;
  const candidates = records.filter(row => (namespace === undefined || namespace === row.namespace) &&
    (by === 'label' ? row.label === key : row.id === key || row.aliases?.includes(key)))
    .map(row => ({ id: row.id, namespace: row.namespace, locator: row.locator, status: row.status,
      successors: row.successors ?? [], relatedIds: row.relatedIds ?? [], count: row.count ?? null }));
  const split = candidates.some(row => row.successors.length > 1);
  const state = candidates.length === 0 ? 'unknown' : candidates.length > 1 || split ? 'ambiguous' : candidates[0].status;
  const successorId = state === 'deprecated' ? candidates[0].successors[0] : undefined;
  const successor = successorId === undefined ? undefined : records.find(row => row.id === successorId);
  return { release, locator, state, candidates,
    successor: successor ? { release, id: successor.id, status: successor.status, locator: successor.locator } : null };
}

function coverage({ id, query, expectedPages, pages }) {
  const heldPages = pages.map(page => page.id);
  const missingPages = expectedPages?.filter(page => !heldPages.includes(page)) ?? null;
  return { id, query, expectedPages, heldPages, missingPages,
    state: missingPages === null ? 'unknown' : missingPages.length ? 'partial' : 'complete' };
}

export function reconcileSnapshots(before, after, { guidanceId, recallId }) {
  if (before.query !== after.query) throw new Error('Snapshot queries differ');
  const captures = [coverage(before), coverage(after)];
  const rows = snap => snap.pages.flatMap(page => page.rows.map(row => ({
    ...row, source: { snapshot: snap.id, page: page.id, locator: row.locator },
  })));
  const prior = rows(before);
  const current = rows(after);
  const changes = prior.filter(row => row.kind === 'status').flatMap(row => {
    const next = current.find(candidate => candidate.kind === 'status' && candidate.id === row.id);
    if (!next) return [{ id: row.id, kind: 'not-seen', coverage: captures[1].state, linkedIds: row.linkedIds, before: row }];
    return next.status === row.status ? [] : [{ id: row.id, kind: 'status-change', before: row, after: next }];
  });
  const recallVersions = [...prior, ...current].filter(row => row.kind === 'recall' && row.id === recallId)
    .sort((a, b) => a.version - b.version);
  const guidance = Object.fromEntries(['draft', 'final'].map(stage => {
    const row = current.find(candidate => candidate.kind === 'guidance' && candidate.id === guidanceId && candidate.stage === stage);
    return [stage, row ? { state: 'available', row } : { state: 'unavailable', coverage: captures[1].state }];
  }));
  const reports = current.filter(row => row.kind === 'report');
  const possibleDuplicates = reports.flatMap((row, i) => reports.slice(i + 1)
    .filter(other => row.id !== other.id && row.clue && row.clue === other.clue)
    .map(other => ({ state: 'potential-duplicate-unconfirmed', reports: [row, other] })));
  return { captures, changes, recallVersions, latestCapturedRecall: recallVersions.at(-1) ?? null,
    guidance, reports, possibleDuplicates };
}

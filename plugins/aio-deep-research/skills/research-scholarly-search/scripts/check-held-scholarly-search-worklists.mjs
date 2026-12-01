import { createHash } from 'node:crypto';

// Local, bounded transformations of held fixture records; no acquisition or writeback.
const requireThat = (condition, reason) => { if (!condition) throw new Error(reason); };
const list = (value, max = 64) => Array.isArray(value) && value.length <= max;
const text = (value, max = 1024) => typeof value === 'string' && value.length <= max && value.trim() !== '';
const id = value => typeof value === 'string' && value.length <= 64 && /^[a-z0-9][a-z0-9._:-]*$/u.test(value);
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const date = value => typeof value === 'string' && value.length === 10 && /^\d{4}-\d\d-\d\d$/u.test(value) &&
  new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;
const uniqueIds = values => list(values) && values.every(id) && new Set(values).size === values.length;
const keyed = rows => {
  requireThat(list(rows) && uniqueIds(rows.map(row => row?.id)), 'Invalid or duplicate row identity');
  return new Map(rows.map(row => [row.id, row]));
};
const tokens = text => new Set(text.toLowerCase().match(/[a-z]+/gu) ?? []);

export function citationWorklist({ claims, works, queries, reviews, subsections }) {
  const claimsById = keyed(claims), worksById = keyed(works), queriesById = keyed(queries);
  requireThat(works.every(work => id(work.topic) && text(work.title) && id(work.revision)) &&
    claims.every(claim => id(claim.topic) && text(claim.text)) &&
    queries.every(query => text(query.query) && uniqueIds(query.workIds) && query.workIds.every(key => worksById.has(key))),
  'Invalid held claim, work or query');
  requireThat(list(reviews) && reviews.every(row => claimsById.has(row.claimId) && worksById.has(row.workId) &&
    worksById.get(row.workId).revision === row.revision &&
    text(row.locator) && text(row.excerpt) && ['supports', 'does-not-support'].includes(row.decision)), 'Invalid held passage review');
  const reviewed = new Map();
  for (const row of reviews) {
    const pair = JSON.stringify([row.claimId, row.workId]);
    requireThat(!reviewed.has(pair), 'Duplicate passage review');
    reviewed.set(pair, row);
  }
  const findings = claims.map(claim => {
    const claimWords = tokens(claim.text);
    const rejected = [], candidates = [];
    for (const work of works) {
      const queryIds = [...queriesById.values()].filter(query => query.workIds.includes(work.id)).map(query => query.id);
      if (!queryIds.length || work.topic !== claim.topic) {
        rejected.push({ key: work.id, queryIds, reason: queryIds.length ? 'off-topic' : 'no-held-query' });
        continue;
      }
      const matchingTerms = [...tokens(work.title)].filter(word => claimWords.has(word)).sort(cmp);
      const review = reviewed.get(JSON.stringify([claim.id, work.id]));
      const status = review?.decision === 'supports' ? 'supported-by-held-review' : review ? 'not-supported' : 'unverified-lead';
      candidates.push({ key: work.id, queryIds, matchingTerms, score: matchingTerms.length,
        reasons: ['scope-match', matchingTerms.length ? 'title-overlap' : 'scope-only', review ? 'held-passage-review' : 'metadata-only'],
        status, passage: review ? { revision: review.revision, locator: review.locator, excerpt: review.excerpt } : null });
    }
    candidates.sort((a, b) => b.score - a.score || cmp(a.key, b.key));
    return { claimId: claim.id, status: candidates.some(row => row.status !== 'not-supported') ? 'ranked' : 'no-viable-lead', candidates, rejected };
  });
  keyed(subsections);
  const gaps = subsections.map(({ id, claimIds, usedKeys, minimum }) => {
    requireThat(uniqueIds(claimIds) && claimIds.length && claimIds.every(key => claimsById.has(key)) && uniqueIds(usedKeys) &&
      usedKeys.every(key => worksById.has(key)) && Number.isInteger(minimum) && minimum >= 0 && minimum <= 64, 'Invalid subsection');
    const rows = claimIds.map(key => findings.find(row => row.claimId === key));
    const proposed = [], counted = new Set(usedKeys);
    for (const row of rows) for (const candidate of row.candidates) {
      if (counted.size >= minimum || candidate.status !== 'supported-by-held-review' || counted.has(candidate.key)) continue;
      counted.add(candidate.key);
      proposed.push({ key: candidate.key, claimId: row.claimId });
    }
    return { subsectionId: id, usedKeys: [...usedKeys], minimum, proposed, unmet: Math.max(0, minimum - counted.size) };
  });
  const annotatedCopy = claims.map(({ id, text }, index) => ({ claimId: id, text,
    annotation: { status: findings[index].status, rankedKeys: findings[index].candidates.map(row => row.key) } }));
  return { inputSha256: hash([claims, works, queries, reviews, subsections]), findings, gaps, annotatedCopy, manuscriptEdits: false };
}

export function reviseHeldQuery({ plan, queryId, proposals, before, after }) {
  const queries = keyed(plan);
  const prior = queries.get(queryId);
  const term = value => typeof value === 'string' && value.length <= 48 && /^[a-z]+(?: [a-z]+)*$/u.test(value);
  requireThat(prior && list(prior.terms, 8) && prior.terms.length && prior.terms.every(term) &&
    list(prior.allowedSynonyms, 8) && prior.allowedSynonyms.every(term) && id(prior.sentinel) &&
    list(proposals, 2) && proposals.every(term) && new Set(proposals).size === proposals.length, 'Invalid revision inputs');
  const accepted = proposals.filter(value => prior.allowedSynonyms.includes(value) && !prior.terms.includes(value));
  requireThat(accepted.length <= 1, 'At most one synonym change');
  const render = terms => `TITLE(${terms.map(value => `"${value}"`).join(' OR ')})`;
  const from = render(prior.terms), to = render([...prior.terms, ...accepted]);
  requireThat(id(before.id) && id(after.id) && before.id !== after.id && before.queryId === queryId && after.queryId === queryId &&
    before.query === from && after.query === to && uniqueIds(before.ids) && uniqueIds(after.ids), 'Unbound held coverage evidence');
  const foundBefore = before.ids.includes(prior.sentinel), foundAfter = after.ids.includes(prior.sentinel);
  return { planSha256: hash(plan), queryId, from, to,
    decisions: proposals.map(term => ({ term, reason: accepted.includes(term) ? 'allowlisted-synonym' :
      prior.terms.includes(term) ? 'already-present' : 'outside-approved-scope' })),
    coverage: { sentinel: prior.sentinel, foundBefore, foundAfter, restored: !foundBefore && foundAfter,
      before: { id: before.id, sha256: hash(before) }, after: { id: after.id, sha256: hash(after) },
      addedIds: after.ids.filter(key => !before.ids.includes(key)), lostIds: before.ids.filter(key => !after.ids.includes(key)) } };
}

// The brace fallback can execute only the free-text part of a mapped block.
export function withoutControlledVocabulary(mappedBlocks) {
  requireThat(list(mappedBlocks, 8) && mappedBlocks.length, 'Invalid mapped blocks');
  const blocks = mappedBlocks.map(({ id: concept, target }) => {
    const prefix = /^\(CONTROLLED\("([A-Za-z ]+)"\) OR /u;
    const match = text(target) && prefix.exec(target);
    requireThat(id(concept) && match, 'Invalid controlled mapping');
    return { concept, fallback: target.replace(prefix, '('), lostHeading: match[1] };
  });
  return { query: blocks.map(row => row.fallback).join(' AND '),
    losses: blocks.map(({ concept, lostHeading }) => ({ concept, lostHeading, reason: 'no-controlled-vocabulary' })), equivalent: false };
}

export function proceedingsProfile({ coverage, sightings }) {
  const byYear = keyed(coverage);
  keyed(sightings);
  const year = value => Number.isInteger(value) && value >= 1000 && value <= 9999;
  requireThat(coverage.every(row => year(row.year) && ['held', 'inaccessible'].includes(row.state)) &&
    new Set(coverage.map(row => row.year)).size === coverage.length, 'Invalid venue-year coverage');
  for (const row of sightings) {
    const area = byYear.get(row.coverageId);
    requireThat(area && area.state === 'held' && area.year === row.year && id(row.workId) &&
      ((['workshop', 'main-track'].includes(row.track) && row.version === 'proceedings') ||
       (row.track === null && row.version === 'preprint')), 'Invalid track/version sighting');
  }
  return { coverage: coverage.map(({ id, year, state }) => ({ id, year, status: state === 'held' ? 'held' : 'unsearched',
    observedCount: state === 'held' ? sightings.filter(row => row.coverageId === id).length : null,
    reason: state === 'inaccessible' ? 'inaccessible' : null })), records: sightings.map(row => ({ ...row })) };
}

export function selectSeeds({ reports, contexts, limit }) {
  keyed(reports);
  requireThat(uniqueIds(contexts) && contexts.length && Number.isInteger(limit) && limit >= 1 && limit <= 8 &&
    reports.every(row => id(row.cohort) && id(row.design) && uniqueIds(row.contexts) && row.contexts.length &&
      row.contexts.every(key => contexts.includes(key)) && Number.isInteger(row.priority) && row.priority >= 0 && row.priority <= 100),
  'Invalid seed selection input');
  const covered = new Set(), cohorts = new Set(), selected = [];
  const rank = [...reports].sort((a, b) => b.priority - a.priority || cmp(a.id, b.id));
  while (selected.length < limit) {
    const fresh = row => row.contexts.filter(key => !covered.has(key));
    const next = rank.filter(row => !cohorts.has(row.cohort) && fresh(row).length)
      .sort((a, b) => fresh(b).length - fresh(a).length || b.priority - a.priority || cmp(a.id, b.id))[0];
    if (!next) break;
    const addedContexts = fresh(next);
    selected.push({ id: next.id, addedContexts, reason: 'independent-cohort-adds-context' });
    addedContexts.forEach(key => covered.add(key));
    cohorts.add(next.cohort);
  }
  const lineage = rank.map(({ id, cohort, design }, index) => ({ id, cohort, design, rank: index + 1,
    selectedCohortReport: selected.find(row => reports.find(report => report.id === row.id).cohort === cohort)?.id ?? null }));
  return { rule: 'new-context-count-then-priority-then-id;one-per-cohort', selected, lineage,
    uncovered: contexts.filter(key => !covered.has(key)) };
}

export function collaborationCounts(authorship) {
  requireThat(list(authorship) && authorship.every(row => id(row.workId) && uniqueIds(row.authors) && row.authors.length <= 12 && row.authors.length),
    'Invalid authorship');
  const seen = new Map(), pairs = new Map();
  for (const { workId, authors } of authorship) {
    const sorted = [...authors].sort(cmp), signature = JSON.stringify(sorted);
    if (seen.has(workId)) {
      requireThat(seen.get(workId) === signature, 'Conflicting authorship for same work');
      continue;
    }
    seen.set(workId, signature);
    const denominator = sorted.length * (sorted.length - 1) / 2;
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) {
      const pair = [sorted[i], sorted[j]], key = JSON.stringify(pair);
      const row = pairs.get(key) ?? { pair, full: 0, fractional: 0 };
      row.full++;
      row.fractional += 1 / denominator;
      pairs.set(key, row);
    }
  }
  return { method: 'one-unit-per-paper-split-among-unordered-pairs', distinctPapers: seen.size,
    duplicateSightings: authorship.length - seen.size, pairs: [...pairs.values()].sort((a, b) => cmp(a.pair[0], b.pair[0]) || cmp(a.pair[1], b.pair[1])) };
}

const scorer = { id: 'toy-concept-jaccard-v1', groups: [['kite', 'kites'], ['storage', 'shelving'], ['paper'], ['labels', 'tags'], ['paint']] };
const concepts = value => {
  const words = tokens(value);
  return scorer.groups.flatMap((group, index) => group.some(word => words.has(word)) ? [index] : []);
};
export function rerankHeldAbstracts({ held, corpusSha256, scorerSha256, question }) {
  keyed(held);
  requireThat(text(question) && held.every(row => text(row.abstract)) && hash(held) === corpusSha256 && hash(scorer) === scorerSha256,
    'Mismatched corpus or scorer pin');
  const query = concepts(question);
  requireThat(query.length, 'No mapped query concept');
  const rows = held.map(({ id, abstract }) => {
    const terms = concepts(abstract);
    const intersection = terms.filter(term => query.includes(term)).length;
    const union = new Set([...query, ...terms]).size;
    return { id, intersection, union, disposition: intersection * 4 >= union * 3 ? 'novelty-review' : 'discovery-lead' };
  });
  rows.sort((a, b) => b.intersection * a.union - a.intersection * b.union || cmp(a.id, b.id));
  return { scorerId: scorer.id, scorerSha256, corpusSha256, questionSha256: hash(question), rows, noveltyVerdict: null };
}

export function datedTriage({ from, through, papers, notes }) {
  requireThat(date(from) && date(through) && from <= through && list(papers) && papers.every(row =>
    id(row.id) && id(row.revision) && date(row.publishedOn) && ['accessible', 'inaccessible'].includes(row.access)),
  'Invalid date-window input');
  const noteIndex = keyed(notes);
  requireThat(notes.every(note => id(note.revision) && text(note.locator) && text(note.backlink)), 'Invalid held note');
  const seen = new Map();
  const shortlist = [], excluded = [];
  let duplicates = 0;
  for (const [index, row] of papers.entries()) {
    const { id, revision, publishedOn, access } = row;
    const key = JSON.stringify([id, revision]);
    if (seen.has(key)) {
      const prior = seen.get(key);
      requireThat(prior.publishedOn === publishedOn && prior.access === access, 'Conflicting held duplicate');
      duplicates++;
      excluded.push({ row: index + 1, id, revision, reason: 'duplicate' });
      continue;
    }
    seen.set(key, row);
    const reason = publishedOn < from || publishedOn > through ? 'outside-window' : access === 'inaccessible' ? 'inaccessible' : null;
    if (reason) excluded.push({ row: index + 1, id, revision, reason });
    else {
      const note = noteIndex.get(id);
      const valid = note?.revision === revision && note.backlink === `${id}@${revision}`;
      shortlist.push({ id, revision, publishedOn, noteStatus: valid ? 'held' : note ? 'mismatch' : 'missing',
        noteLocator: valid ? note.locator : null });
    }
  }
  shortlist.sort((a, b) => cmp(b.publishedOn, a.publishedOn) || cmp(a.id, b.id) || cmp(a.revision, b.revision));
  const unresolvedNotes = shortlist.filter(row => row.noteStatus !== 'held').map(({ id, revision }) => ({ id, revision }));
  return { from, through, shortlist, excluded, unresolvedNotes, completion: shortlist.length && !unresolvedNotes.length ? 'held-notes-reconciled' : 'open',
    counts: { read: papers.length, duplicates, outOfWindow: excluded.filter(row => row.reason === 'outside-window').length,
      inaccessible: excluded.filter(row => row.reason === 'inaccessible').length, shortlisted: shortlist.length } };
}

// Build from closed public vocabulary; never echo local labels, even in errors.
const publicTerms = new Map([['topic', 'kite storage'], ['context', 'community workshops']]);
export function publicQueryCheckpoint(localSlots) {
  requireThat(list(localSlots, 2) && localSlots.length === publicTerms.size &&
    new Set(localSlots.map(row => row?.slot)).size === publicTerms.size &&
    localSlots.every(row => publicTerms.has(row.slot) && text(row.localLabel, 128)), 'Invalid local slots');
  const publicQuery = [...publicTerms.values()].map(term => `"${term}"`).join(' AND ');
  // Block a collision even with the fixed public vocabulary. No raw label or digest is exported.
  const receipt = { state: 'awaiting-review', sendAuthorized: false, sent: false };
  const collision = localSlots.some(row => publicQuery.toLowerCase().includes(row.localLabel.trim().toLowerCase()) ||
    JSON.stringify(receipt).toLowerCase().includes(row.localLabel.trim().toLowerCase()));
  if (collision) throw new Error('Public formulation blocked');
  return { publicQuery, receipt };
}

import { createHash } from 'node:crypto';
import { resolveAlias } from './check-held-index-coverage-and-query-translation.mjs';
import { recordCoverageAttempts } from './check-held-harvest-coverage-and-followup-replay.mjs';
import { replayHeldTopicFacets } from './check-held-topic-facets-and-repository-reconciliation.mjs';

const held = value => {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const inputPin = value => held(value).sha256;
const check = (condition, message) => { if (!condition) throw new Error(message); };
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 256 && Boolean(value.trim());
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const year = value => Number.isInteger(value) && value >= 1000 && value <= 9999;
const count = value => Number.isSafeInteger(value) && value >= 0;

// Adapt the held author projection to the existing cursor, identity and facet contract.
export function authorYearReceipt(branches) {
  check(list(branches, 1, 4), 'Invalid author branches');
  const authors = new Set();
  const projected = branches.map(({ id, authorId, authorName, pages }) => {
    check(token(authorId) && text(authorName) && !authors.has(authorId) && list(pages, 1, 2), 'Invalid author scope');
    authors.add(authorId);
    const years = new Map();
    return { id, pages: pages.map(({ number, cursor, nextCursor, rows }) => {
      check(list(rows, 0, 100), 'Invalid author page');
      return { number, cursor, nextCursor, rows: rows.map(({ publication_year, ...work }) => {
        check(year(publication_year) && list(work.authors, 1, 16) && work.authors.some(author =>
          author?.id === authorId && author.display_name === authorName), 'Work outside held author scope or year missing');
        check(!years.has(work.id) || years.get(work.id) === publication_year, 'Conflicting publication year');
        years.set(work.id, publication_year);
        return { ...work, topics: [String(publication_year)] };
      }) };
    }) };
  });
  const replay = replayHeldTopicFacets(held({ branches: projected }));
  return { inputSha256: inputPin(branches), projectionSha256: replay.sha256,
    field: { source: 'publication_year', mapped: 'year' },
    branches: replay.branches.map(({ id, state, nextCursor, groups, works }, i) => ({
      id, author: { nativeId: branches[i].authorId, displayName: branches[i].authorName }, state, nextCursor,
      groups: groups.map(({ topic, count: observed, nativeIds }) => ({ year: Number(topic), nativeIds,
        observed, exact: state === 'complete' ? observed : null })), works
    })) };
}

// One declared indexed corpus, comparable calendar years, and explicitly non-exact buckets.
export function publicationTrend({ index, corpus, series }) {
  check(token(index) && token(corpus) && list(series, 1, 32), 'Invalid trend scope');
  const byYear = new Map();
  const topics = new Set();
  const timing = (before, after) => {
    if (after.year !== before.year + 1) return 'nonadjacent-years';
    if (before.state !== 'exact' || after.state !== 'exact') return 'non-exact-window';
    if (before.outputs === 0) return 'zero-base';
    return null;
  };
  const result = series.map(({ topic, buckets }) => {
    check(token(topic) && !topics.has(topic) && list(buckets, 1, 40), 'Invalid trend series');
    topics.add(topic);
    const checked = buckets.map(({ year: y, index: source, corpus: scope, state, outputs, corpusTotal, reason }, i) => {
      check(year(y) && (!i || buckets[i - 1].year < y) && token(source) && token(scope), 'Invalid annual bucket');
      if (state === 'exact') {
        check(source === index && scope === corpus && count(outputs) && count(corpusTotal) &&
          corpusTotal > 0 && outputs <= corpusTotal && reason === null, 'Invalid exact denominator or scope');
        check(!byYear.has(y) || byYear.get(y) === corpusTotal, 'Inconsistent corpus totals');
        byYear.set(y, corpusTotal);
      } else {
        check(text(reason) && corpusTotal === null && (state === 'unavailable' ? outputs === null :
          state === 'truncated' ? source === index && scope === corpus && count(outputs) :
          state === 'proxy' && source !== index && count(outputs)), 'Invalid non-exact bucket');
      }
      return { year: y, index: source, corpus: scope, state, outputs, corpusTotal, reason,
        share: state === 'exact' ? outputs / corpusTotal : null };
    });
    const changes = checked.slice(1).map((after, i) => {
      const before = checked[i];
      const reason = timing(before, after);
      return { from: before.year, to: after.year, reason,
        rawGrowth: reason ? null : (after.outputs - before.outputs) / before.outputs,
        normalizedGrowth: reason ? null : (after.share - before.share) / before.share };
    });
    for (const [i, change] of changes.entries()) {
      const prior = changes[i - 1];
      change.normalizedAcceleration = !prior || prior.reason || change.reason ? null :
        change.normalizedGrowth - prior.normalizedGrowth;
    }
    return { topic, buckets: checked, changes };
  });
  const windows = new Map();
  for (const { topic, changes } of result) {
    for (const { from, to, reason, normalizedGrowth } of changes) {
      if (reason !== null) continue;
      const key = `${from}:${to}`;
      if (!windows.has(key)) windows.set(key, { from, to, ranked: [] });
      windows.get(key).ranked.push({ topic, normalizedGrowth });
    }
  }
  const rankings = [...windows.values()].sort((a, b) => a.from - b.from).map(window => ({
    ...window, ranked: window.ranked.sort((a, b) => b.normalizedGrowth - a.normalizedGrowth ||
      (a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0))
  }));
  return { index, corpus, series: result, rankings };
}

export function acquisitionStopLedger({ protocol, batches }) {
  const { scope, rationale, consecutiveCompleteZero } = protocol;
  check(token(scope) && text(rationale) && consecutiveCompleteZero === 2 && list(batches, 1, 32), 'Invalid stop protocol');
  const batchIds = new Set();
  const seen = new Set();
  let streak = 0;
  const unresolved = [];
  const ledger = batches.map(({ id, scope: batchScope, branches }) => {
    check(token(id) && !batchIds.has(id) && batchScope === scope && list(branches, 1, 16), 'Invalid acquisition batch');
    batchIds.add(id);
    const branchIds = new Set();
    const observedNew = [];
    const coverage = branches.map(({ id: branch, parentStudy, state, reason, leads }) => {
      check(token(branch) && !branchIds.has(branch) && (parentStudy === null || token(parentStudy)) &&
        list(leads, 0, 100) && (state === 'complete' ? reason === null :
          text(reason) && (state === 'partial' || (state === 'inaccessible' && leads.length === 0))), 'Invalid acquisition branch');
      branchIds.add(branch);
      if (state !== 'complete') unresolved.push({ batch: id, branch, parentStudy, state, reason });
      const sightings = leads.map(({ study, eligibility }) => {
        check(token(study) && ['eligible', 'ineligible', 'unresolved'].includes(eligibility), 'Invalid eligibility');
        if (eligibility === 'unresolved') unresolved.push({ batch: id, branch, parentStudy, study, state: 'unresolved-eligibility' });
        const duplicate = eligibility === 'eligible' && seen.has(study);
        if (eligibility === 'eligible' && !duplicate) { seen.add(study); observedNew.push(study); }
        return { study, eligibility, duplicate };
      });
      return { branch, parentStudy, state, reason, sightings };
    });
    const complete = coverage.every(branch => branch.state === 'complete' &&
      branch.sightings.every(lead => lead.eligibility !== 'unresolved'));
    const eligibleNew = complete ? observedNew.length : null;
    streak = eligibleNew === 0 ? streak + 1 : 0;
    return { id, complete, eligibleNew, observedNew, coverage, consecutiveCompleteZero: streak };
  });
  return { protocol: { scope, rationale, consecutiveCompleteZero }, batches: ledger, unresolved,
    thresholdMet: streak >= consecutiveCompleteZero };
}

export function softwarePriorArt({ queries, aliases }) {
  check(list(queries, 1, 12) && list(aliases, 0, 100) && aliases.every(({ alias, id }) => token(alias) && token(id)),
    'Invalid prior-art inputs');
  const known = new Set(queries.flatMap(({ attempts }) => {
    check(list(attempts, 1, 12), 'Invalid software channels');
    return attempts.flatMap(({ hits }) => {
      check(list(hits, 0, 100), 'Invalid software hits');
      return hits.filter(hit => hit.canonical === true).map(hit => hit.repository);
    });
  }));
  const queryIds = new Set();
  const candidates = new Map();
  const ledger = queries.map(({ id, submitted, attempts }) => {
    check(token(id) && !queryIds.has(id) && text(submitted), 'Invalid repository query');
    queryIds.add(id);
    const attemptRows = attempts.map(({ channel, status, reason, hits, page, total }) => {
      check(status === 'complete' || status === 'failed', 'Invalid repository channel state');
      check(status === 'failed' ? hits.length === 0 : reason === null && page?.ids?.length === hits.length &&
        hits.every((hit, i) => page.ids[i] === hit.repository), 'Repository page/hit mismatch');
      return { provider: channel, query: submitted, status, reason, page, total, fallbackFor: null, expectedIds: [], leads: [] };
    });
    const channels = recordCoverageAttempts(held(attemptRows));
    channels.forEach(({ provider }, i) => {
      for (const [j, { repository, canonical, revision, rank, rationale }] of attempts[i].hits.entries()) {
        check(token(repository) && typeof canonical === 'boolean' && typeof revision === 'string' &&
          /^[0-9a-f]{40}$/.test(revision) && rank === j + 1 && text(rationale), 'Invalid pinned software sighting');
        const identity = canonical ? { status: 'resolved', id: repository } : resolveAlias(repository, aliases, known);
        const key = JSON.stringify([identity.status, identity.id ?? repository, revision]);
        if (!candidates.has(key)) candidates.set(key, { identityStatus: identity.status, repository: identity.id ?? repository,
          revision, sightings: [] });
        candidates.get(key).sightings.push({ queryId: id, channel: provider, repository, rank, rationale, identity });
      }
    });
    return { id, submitted, channels };
  });
  return { inputSha256: inputPin({ queries, aliases }), queries: ledger, candidates: [...candidates.values()] };
}

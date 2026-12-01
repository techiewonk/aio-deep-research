import { inspectSelectedInputs } from './check-selected-intake-inputs.mjs';

const text = x => typeof x === 'string' && x.trim().length > 0;
const requireThat = (ok, message) => { if (!ok) throw new TypeError(message); };
const day = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const copy = x => structuredClone(x);
function index(rows, field = 'id') {
  const map = new Map();
  for (const row of rows) {
    requireThat(text(row[field]) && !map.has(row[field]), `Missing or duplicate ${field}`);
    map.set(row[field], row);
  }
  return map;
}

// The only I/O boundary is the existing selected-input reader. Cache a private
// byte copy so anchors and comparisons use the same bytes the reader checked.
async function inspect(manifest, readLocal) {
  const bytes = new Map();
  const inputs = await inspectSelectedInputs(manifest, async id => {
    const raw = await readLocal(id);
    if (!(raw instanceof Uint8Array)) return raw;
    const held = Buffer.from(raw);
    bytes.set(id, held);
    return held;
  });
  const rows = index(inputs);
  const anchor = ref => {
    const row = rows.get(ref?.input);
    if (!row?.grounded || !Number.isSafeInteger(ref.line) || ref.line < 1 || !text(ref.contains)) return null;
    const source = bytes.get(row.id).toString('utf8').split(/\r\n|\r|\n/u)[ref.line - 1];
    if (!source?.includes(ref.contains)) return null;
    return { locator: `${row.id}@${row.sha256}#L${ref.line}`, source };
  };
  return { inputs, anchor };
}

export async function inventoryEvidence({ manifest, capabilities }, readLocal) {
  const { inputs, anchor } = await inspect(manifest, readLocal);
  return { inputs, capabilities: capabilities.map(({ id, document, implementation, fixture, proposal }) => {
    const doc = anchor(document), impl = anchor(implementation), test = anchor(fixture), plan = anchor(proposal);
    return { id, status: impl && test ? 'observed' : plan && !impl ? 'planned' : 'unsupported',
      locators: { document: doc?.locator ?? null, implementation: impl?.locator ?? null,
        fixture: test?.locator ?? null, proposal: plan?.locator ?? null } };
  }) };
}

export async function orientCode({ manifest, revisions, before, current, route, links = [], focus, setup }, readLocal) {
  const { inputs, anchor } = await inspect(manifest, readLocal);
  const snapshots = index(revisions);
  const old = snapshots.get(before), now = snapshots.get(current);
  requireThat(old && now && before !== current, 'Two distinct revision records required');
  const held = index(inputs);
  const pinnedAt = (rev, ref) => rev.inputs.includes(ref?.input) ? anchor(ref) : null;
  const entry = pinnedAt(now, now.launch);
  const candidates = now.entries.map(candidate => ({ id: candidate.id, anchor: pinnedAt(now, candidate.ref) }));
  const launchedId = entry && /^analysis="([A-Za-z0-9_-]+)"$/u.exec(entry.source)?.[1];
  const named = launchedId && candidates.filter(candidate => candidate.anchor && candidate.id === launchedId);
  const actualEntry = named?.length === 1 ? { id: named[0].id, launch: entry, source: named[0].anchor } : null;
  const itinerary = route.map(({ id, ref, purpose }) => {
    const source = pinnedAt(now, ref);
    return { id, anchor: source, purpose: source ? purpose : null, status: source ? 'inspected' : 'unknown' };
  });
  const stops = index(itinerary);
  const trace = links.map(({ from, to, ref }) => {
    requireThat(stops.has(from) && stops.has(to), 'Trace links must name itinerary stops');
    const evidence = pinnedAt(now, ref);
    return { from, to, evidence, status: evidence && stops.get(from).anchor && stops.get(to).anchor ? 'anchored' : 'unknown' };
  });
  let cursor = null;
  if (focus) {
    const stop = stops.get(focus);
    requireThat(stop, 'Unknown itinerary stop');
    itinerary.splice(itinerary.indexOf(stop), 1);
    itinerary.unshift(stop);
    cursor = { stop, status: 'waiting-for-learner' };
  }
  const previous = index(old.helpers), latest = index(now.helpers);
  const complete = rev => rev.complete === true && rev.inputs.length > 0 &&
    rev.inputs.every(id => held.get(id)?.grounded) && rev.helpers.every(helper => pinnedAt(rev, helper.ref));
  const helpers = [...new Set([...previous.keys(), ...latest.keys()])].map(id => {
    const was = previous.get(id), is = latest.get(id);
    const from = pinnedAt(old, was?.ref), to = pinnedAt(now, is?.ref);
    const moved = Boolean(from && to && (was.location !== is.location || was.ref.line !== is.ref.line));
    const changed = Boolean(from && to && from.source !== to.source);
    const status = from && to ? changed ? 'changed' : moved ? 'moved' : 'unchanged'
      : from && !is && complete(now) ? 'removed' : to && !was && complete(old) ? 'added' : 'unknown';
    return { id, status, moved, changed, from, to };
  });
  return { revisions: [old, now].map(rev => ({ id: rev.id, inputs: rev.inputs.map(id => held.get(id) ?? { id, disposition: 'unknown' }) })),
    actualEntry, candidates, itinerary, trace, cursor, helpers, setup: setup ? { command: setup, status: 'untested' } : null };
}

export async function checkOnboarding({ manifest, canonical, notes }, readLocal) {
  const { anchor } = await inspect(manifest, readLocal);
  return notes.filter(note => note.audience === 'newcomer').map(({ key, command }) => {
    const source = Object.hasOwn(canonical, key) ? anchor(canonical[key]) : null;
    // The pinned manifest uses one key=value entry per line.
    const prefix = `${key}=`;
    if (!source?.source.startsWith(prefix) || !text(source.source.slice(prefix.length))) return { key, status: 'unknown' };
    const expected = source.source.slice(prefix.length);
    return { key, status: command === expected ? 'current' : 'stale', supplied: command,
      correction: expected, locator: source.locator, execution: 'untested' };
  });
}

export function receiveIssues({ reports, reproductions = [], owners }) {
  index(reports, 'reportId');
  index(reproductions, 'attemptId');
  const issues = new Map();
  const token = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/u.test(value);
  requireThat(reports.every(row => token(row.reportId)) && reproductions.every(row => token(row.attemptId)), 'Expected sanitized receipt identifiers');
  for (const { issueId, reportId, version, duplicatedCount } of reports) {
    const owner = Object.hasOwn(owners, issueId) ? owners[issueId] : null;
    requireThat(/^[a-z0-9-]{1,64}$/u.test(issueId) && /^\d+\.\d+\.\d+$/u.test(version) &&
      Number.isSafeInteger(duplicatedCount) && duplicatedCount > 0 && text(owner), 'Invalid issue receipt');
    // Only structured counts are carried; raw IDs, free text and contact data are not echoed.
    if (!issues.has(issueId)) issues.set(issueId, { issueId, owner, impact: 'uncertain', reports: [], reproductions: [] });
    issues.get(issueId).reports.push({ reportId, version, observation: { kind: 'duplicate-screening-ids', count: duplicatedCount } });
  }
  for (const { issueId, attemptId, version, outcome } of reproductions) {
    requireThat(issues.has(issueId) && /^\d+\.\d+\.\d+$/u.test(version) && outcome === 'failed', 'Invalid independent reproduction record');
    issues.get(issueId).reproductions.push({ attemptId, version, outcome, status: 'reported-independent' });
  }
  return [...issues.values()].map(issue => ({ ...issue, route: { owner: issue.owner, channel: 'internal' },
    reproduction: issue.reproductions.length ? 'independent-failure-reported' : 'unperformed',
    corroboration: 'unconfirmed' }));
}

export function previewContext({ entries, readingTopics = [], scope, asOf, taskId, needed = [] }) {
  requireThat(day(asOf) && text(scope) && text(taskId), 'Invalid preview scope or date');
  index(entries);
  const topics = new Map();
  for (const topic of readingTopics) topics.set(topic, (topics.get(topic) ?? 0) + 1);
  const fields = entries.map(({ id, kind, value, scope: fieldScope, confirmedOn, expiresOn, accessReceipt }) => {
    const freshness = { confirmedOn: confirmedOn ?? null, expiresOn: expiresOn ?? null };
    const scoped = fieldScope === scope;
    const fresh = day(confirmedOn) && confirmedOn <= asOf && day(expiresOn) && asOf <= expiresOn;
    const accessCurrent = kind !== 'access' || (accessReceipt?.taskId === taskId && accessReceipt?.fieldId === id &&
      accessReceipt?.scope === scope && accessReceipt?.decision === 'confirmed' && accessReceipt?.on === confirmedOn);
    const status = !scoped ? 'out-of-scope' : !text(value) ? 'unknown' : fresh && accessCurrent ? 'reusable'
      : day(expiresOn) && expiresOn < asOf ? 'expired' : 'unconfirmed';
    return { id, kind, scope: fieldScope, value: scoped ? value ?? null : null, freshness, status };
  });
  const known = index(fields);
  const questions = [...new Set(needed)].filter(id => known.get(id)?.status !== 'reusable')
    .map(id => ({ id, action: known.get(id)?.kind === 'access' ? 'independently-confirm-access' : 'confirm-or-refresh' }));
  return { fields, topics: [...topics].map(([topic, count]) => ({ topic, count, status: 'unconfirmed' })), questions };
}

export function triageQueue({ requests, criteria, completed = [], asOf, capacity, authority }) {
  requireThat(day(asOf) && Object.keys(criteria).length > 0 && Object.values(criteria).every(x => Number.isFinite(x) && x >= 0), 'Invalid triage date or ranking weights');
  index(requests);
  const groups = new Map();
  for (const row of requests) {
    requireThat(text(row.key), 'Request key required');
    if (!groups.has(row.key)) groups.set(row.key, []);
    groups.get(row.key).push(row);
  }
  const ready = [], parked = [], blocked = [], duplicates = [], conflicts = [], proposed = [], selected = [], tradeoffs = [];
  for (const [row, ...rest] of groups.values()) {
    const { id, owner, revisitOn, disposition, effort, scores = {}, dependsOn = [], kind = 'task' } = row;
    duplicates.push(...rest.map(other => ({ id: other.id, duplicateOf: id })));
    const deadlines = [...new Set([row, ...rest].map(item => item.deadline).filter(text))];
    if (deadlines.length > 1) conflicts.push({ id, deadlines, status: 'unresolved' });
    const remaining = dependsOn.filter(dep => !completed.includes(dep));
    const exceeds = capacity && Number.isFinite(effort) && effort > capacity.remaining;
    const authorized = authority && disposition?.by === authority && day(disposition.on) && disposition.on <= asOf;
    const dated = day(revisitOn) && revisitOn >= asOf;
    if (exceeds) {
      requireThat(Number.isFinite(capacity.remaining) && capacity.remaining >= 0 && text(capacity.milestone) &&
        Number.isFinite(capacity.milestoneEffort) && capacity.milestoneEffort >= 0, 'Invalid capacity record');
      tradeoffs.push({ id, deficit: effort - capacity.remaining, displacedMilestone: capacity.milestone,
        options: [{ action: 'defer', displacedMilestone: null }, { action: 'substitute', displacedMilestone: capacity.milestone,
          fits: effort <= capacity.remaining + capacity.milestoneEffort }],
        disposition: authorized && ['defer', 'substitute'].includes(disposition.action) ? copy(disposition) : null });
    }
    if (kind === 'idea') proposed.push({ id, task: row.title });
    if (row.parked === true || (authorized && disposition.action === 'defer')) {
      requireThat(dated, 'Parked work needs a revisit date');
      parked.push({ id, revisitOn });
    } else if (!text(owner) || remaining.length || deadlines.length > 1 || exceeds || kind === 'idea') {
      requireThat(!remaining.length || dated || revisitOn == null, 'Invalid dependency reconsideration date');
      blocked.push({ id, owner: owner ?? null, dependencies: remaining, reconsiderOn: dated ? revisitOn : null,
        trigger: remaining.length ? 'dependencies-complete' : null, capacityExceeded: Boolean(exceeds) });
    } else {
      const ranking = Object.entries(criteria).map(([criterion, weight]) => {
        const value = Object.hasOwn(scores, criterion) ? scores[criterion] : null;
        requireThat(Number.isFinite(value), 'All ready work needs criterion scores');
        return { criterion, weight, value };
      });
      ready.push({ id, owner, ranking, score: ranking.reduce((sum, item) => sum + item.weight * item.value, 0) });
      if (authorized && disposition.action === 'select') selected.push({ id, disposition: copy(disposition) });
    }
  }
  ready.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  return { ready, parked, blocked, duplicates, conflicts, proposed, selected, tradeoffs };
}

export function interview({ questions, ledger = [], updates = [] }) {
  const graph = index(questions);
  const dependencies = new Map();
  for (const question of questions) {
    const deps = question.dependsOn ?? [];
    requireThat(deps.every(id => dependencies.has(id)), 'Questions must be in dependency order');
    dependencies.set(question.id, new Set(deps.flatMap(id => [id, ...dependencies.get(id)])));
  }
  const state = index(copy(ledger));
  for (const row of [...ledger, ...updates]) {
    requireThat(graph.has(row.id) && Number.isSafeInteger(row.revision) && row.revision > 0 &&
      (text(row.answer) !== (Array.isArray(row.alternatives) && row.alternatives.length >= 2 && row.alternatives.every(text) && new Set(row.alternatives).size >= 2)), 'Invalid decision');
  }
  const history = [];
  for (const update of updates) {
    const prior = state.get(update.id);
    requireThat(!prior || update.revision > prior.revision, 'Decision revision must advance');
    if (!prior || prior.answer !== update.answer || !text(update.answer)) {
      for (const [id, deps] of dependencies) if (deps.has(update.id) && state.get(id)?.stale !== true && state.has(id)) {
        state.set(id, { ...state.get(id), stale: true });
      }
    }
    if (prior) history.push(prior);
    const { id, revision, answer, alternatives } = copy(update);
    state.set(id, { id, revision, answer, alternatives });
  }
  const rows = [];
  const resolved = new Set();
  for (const { id, prompt, owner, fallback } of questions) {
    const decision = state.get(id);
    const blockedBy = [...dependencies.get(id)].filter(dep => !resolved.has(dep));
    const status = blockedBy.length ? 'blocked' : decision?.stale || !decision ? 'open'
      : text(decision.answer) ? 'resolved' : 'conflict';
    if (status === 'resolved') resolved.add(id);
    rows.push({ id, prompt, owner, fallback, status, blockedBy, decision: decision ?? null });
  }
  const next = rows.find(row => ['open', 'conflict'].includes(row.status));
  const specification = resolved.size === rows.length && rows.length ? rows.map(row => ({ id: row.id,
    answer: row.decision.answer, revision: row.decision.revision })) : null;
  return { rows, ledger: [...state.values()], history, next: next ? { id: next.id, prompt: next.prompt } : null,
    specification, documentCheck: specification ? 'complete' : 'incomplete', nextAction: specification ? 'stop-at-specification' : 'wait-for-answer' };
}

export function registerObjections({ groups, activities, objections }) {
  const parties = index(groups), work = index(activities);
  index(objections);
  for (const item of objections) requireThat(parties.has(item.raisedBy) && parties.has(item.authority) &&
    text(item.followUpOwner) && work.has(item.activity) && ['open', 'resolved'].includes(item.status), 'Invalid objection');
  return { groups: copy(groups), objections: copy(objections), activities: activities.map(activity => {
    const openObjections = objections.filter(item => item.activity === activity.id && item.status === 'open').map(item => item.id);
    return { ...copy(activity), openObjections, disposition: openObjections.length ? 'blocked' : 'no-open-objections' };
  }) };
}

function accessRecorded(receipt, sourceId, scope, asOf) {
  return receipt?.sourceId === sourceId && receipt?.scope === scope && receipt?.decision === 'confirmed' &&
    day(receipt.on) && day(receipt.expiresOn) && receipt.on <= asOf && receipt.expiresOn >= asOf;
}

export function firstRun({ fixture, missing, sourceId, scope, asOf, access }) {
  requireThat(text(sourceId) && text(scope) && day(asOf) && fixture.length > 0 && fixture.every(x => text(x.bucket)), 'Invalid first-run fixture');
  const totals = new Map();
  for (const { bucket } of fixture) totals.set(bucket, (totals.get(bucket) ?? 0) + 1);
  const accessOk = accessRecorded(access, sourceId, scope, asOf);
  return { deliverable: { kind: 'synthetic-count-table', rows: [...totals].map(([bucket, count]) => ({ bucket, count })) },
    checks: [{ id: 'fixture-tally', status: 'performed-on-fixture' },
      { id: 'real-input-schema', status: 'skipped', reason: !accessOk ? 'access-not-confirmed' : 'not-run-in-intake' },
      { id: 'real-results', status: 'skipped', reason: missing.length ? 'project-inputs-incomplete' : 'not-run-in-intake' }],
    missing: [...missing], resume: { sourceId, requires: 'confirmed-access', status: accessOk ? 'access-confirmed' : 'waiting-for-access' },
    approval: 'not-granted' };
}

export function planQueries({ revision, criteria, buckets, scope, asOf, access = [] }) {
  requireThat(text(revision) && text(scope) && day(asOf), 'Missing query-plan revision, scope or date');
  const rubric = index(criteria);
  index(buckets);
  return { revision, criteria: copy(criteria), buckets: buckets.map(({ id, criterionId, sourceId, queries }) => {
    requireThat(rubric.has(criterionId) && text(sourceId) && Array.isArray(queries) && queries.length && queries.every(text), 'Invalid query bucket');
    const verified = access.some(item => accessRecorded(item, sourceId, scope, asOf));
    return { id, criterionId, sourceId, queries: [...queries], access: verified ? 'confirmation-recorded' : 'blocked',
      execution: 'not-executed', resultCount: null };
  }) };
}

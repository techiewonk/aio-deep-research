import { createHash } from 'node:crypto';

// Operates only on supplied JSON-compatible observations. Locators are opaque references.
const text = (x) => typeof x === 'string' && x.trim() !== '';
const list = (x) => Array.isArray(x) && x.length > 0;
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
function index(rows) {
  const map = new Map();
  for (const row of rows) {
    requireThat(text(row?.id) && !map.has(row.id), 'missing or duplicate record id');
    map.set(row.id, row);
  }
  return map;
}
function date(x) {
  return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
}
const cited = (x) => text(x?.artifact) && text(x.revision) && text(x.locator);

function interview({ questions, artifacts, events = [] }) {
  const rows = index(questions.map((q) => ({ ...q, observations: [], priorSources: new Set(), active: null, deferred: null, reopened: false })));
  const evidence = index(artifacts);
  const ordered = [];
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    requireThat(rows.has(id) && !visiting.has(id), 'invalid interview dependency graph');
    if (visited.has(id)) return;
    visiting.add(id);
    const row = rows.get(id);
    for (const dep of row.requires ?? []) {
      requireThat(text(dep.value), 'dependency requires an expected value');
      visit(dep.id);
    }
    visiting.delete(id);
    visited.add(id);
    ordered.push(row);
  }
  for (const id of rows.keys()) visit(id);
  for (const q of ordered) {
    if (q.fallback !== undefined) {
      requireThat(q.fallback !== q.id && rows.has(q.fallback) && text(rows.get(q.fallback).owner), 'fallback must name an owned question');
    }
  }
  const blockedBy = (q) => (q.requires ?? []).filter((d) => rows.get(d.id).active?.value !== d.value).map((d) => d.id);
  const conflicting = (q) => new Set(q.observations.map((o) => o.value)).size > 1;
  function invalidate(q) {
    const affected = new Set([q.id]);
    for (const next of ordered) {
      if (!(next.requires ?? []).some((d) => affected.has(d.id))) continue;
      affected.add(next.id);
      if (next.active || next.deferred) next.reopened = true;
      if (next.active) next.priorSources.add(next.active.source.id);
      next.active = null;
      next.deferred = null;
    }
  }
  for (const e of events) {
    const q = rows.get(e.question);
    requireThat(q, 'event refers to unknown question');
    if (e.type === 'defer') {
      requireThat(!q.active && text(e.owner) && date(e.until), 'deferral requires an unresolved question, owner and revisit date');
      q.deferred = { owner: e.owner, until: e.until };
      continue;
    }
    requireThat(!blockedBy(q).length, 'question blocked by prerequisite');
    const source = evidence.get(e.source);
    requireThat(cited(source) && source.question === q.id && text(q.use) && source.use === q.use &&
      text(e.value) && source.value === e.value, 'answer requires a matching use-specific citation');
    if (e.type === 'observe') {
      if (q.observations.some((o) => o.source.id === source.id)) continue;
      q.observations.push({ value: e.value, source });
      if (q.active && q.active.value !== e.value) {
        q.active = null;
        invalidate(q);
      }
      continue;
    }
    requireThat(e.type === 'resolve' && text(e.decider) && date(e.date), 'resolution requires a decider and date');
    if (conflicting(q)) {
      requireThat(source.kind === 'ruling' && Array.isArray(source.addresses) &&
        q.observations.every((o) => source.id !== o.source.id && source.addresses.includes(o.source.id)),
      'conflict requires a separate ruling citing all observations');
    }
    // Evidence observed in an earlier dependency context cannot silently answer a reopened question.
    requireThat(!q.priorSources.has(source.id), 'reopened question requires fresh resolution evidence');
    if (q.active && (q.active.value !== e.value || q.active.source.id !== source.id)) invalidate(q);
    q.active = { value: e.value, source, decider: e.decider, date: e.date };
    q.deferred = null;
    q.reopened = false;
  }
  const status = (q) => blockedBy(q).length ? 'blocked' : q.active ? 'resolved' : conflicting(q) ? 'conflicted' :
    q.deferred ? 'deferred' : q.reopened ? 'reopened' : 'open';
  const output = ordered.map((q) => {
    const next = rows.get(q.fallback);
    return { id: q.id, question: q.question, status: status(q), blockedBy: blockedBy(q), observations: q.observations,
      resolution: q.active, deferral: q.deferred, fallback: next ? { id: next.id, owner: next.owner, status: status(next),
        eligible: ['open', 'reopened', 'resolved'].includes(status(next)) } : null };
  });
  const mandatoryOpen = output.filter((q) => rows.get(q.id).mandatory !== false && q.status !== 'resolved').map((q) => q.id);
  return { questions: output, ask: output.filter((q) => ['open', 'conflicted', 'reopened'].includes(q.status)).map((q) => q.id),
    fallbackBranches: output.filter((q) => q.status === 'blocked' && q.fallback?.eligible)
      .map((q) => ({ blockedQuestion: q.id, question: q.fallback.id, owner: q.fallback.owner })),
    mandatoryOpen, events, closeable: mandatoryOpen.length === 0 };
}

const ROUTES = new Set(['review', 'lookup', 'replication']);
function boundedBrief({ purpose, audience, candidates, clarification = null, override = null, preferences,
  allowedClasses, bannedClasses, locatorKinds, deliverable, capWords, questions, outcomes = [], unsupported = [] }) {
  requireThat(text(purpose) && text(audience) && text(deliverable) && Number.isSafeInteger(capWords) && capWords > 0 &&
    list(locatorKinds) && locatorKinds.every(text), 'brief requires scope, deliverable, cap and locator policy');
  requireThat(Array.isArray(candidates) && candidates.every((r) => ROUTES.has(r)) &&
    new Set(candidates).size === candidates.length, 'invalid candidate routes');
  requireThat(Array.isArray(allowedClasses) && Array.isArray(bannedClasses), 'missing source policy');
  if (clarification !== null) requireThat(cited(clarification.source) && text(clarification.outcome) &&
    candidates.includes(clarification.route), 'invalid route clarification');
  if (override !== null) requireThat(clarification && cited(override.source) && text(override.reason) &&
    candidates.includes(override.route), 'invalid route override');
  const route = override?.route ?? clarification?.route ?? (candidates.length === 1 ? candidates[0] : null);
  const routeStatus = !candidates.length ? 'no-match' : route ? 'selected' : 'clarification-needed';
  const byQuestion = index(questions);
  const supplied = index(outcomes);
  for (const item of supplied.values()) {
    requireThat(byQuestion.has(item.question) && text(item.sourceClass) && text(item.portion) &&
      ['supplied', 'restricted', 'missing'].includes(item.access), 'invalid supplied outcome');
  }
  const excluded = [...new Set(bannedClasses)];
  let words = 0;
  const mappings = questions.map((q) => {
    requireThat(text(q.question), 'missing question text');
    const links = [];
    const gaps = [...excluded.map((sourceClass) => ({ reason: 'excluded-class', sourceClass }))];
    for (const item of supplied.values()) {
      if (item.question !== q.id) continue;
      const { id, sourceClass, portion, access, source, locatorKind, statement } = item;
      let reason;
      if (excluded.includes(sourceClass) || !allowedClasses.includes(sourceClass) ||
        (preferences?.literatureOnly === true && item.literature !== true)) reason = 'source-not-permitted';
      else if (access !== 'supplied') reason = access === 'restricted' ? 'retrieval-blocked' : 'not-supplied';
      else if (!cited(source) || !locatorKinds.includes(locatorKind)) reason = 'locator-unavailable';
      else if (!text(statement)) reason = 'no-supplied-statement';
      else {
        const count = statement.trim().split(/\s+/u).length;
        if (words + count > capWords) reason = 'outside-word-cap';
        else {
          words += count;
          links.push({ id, sourceClass, portion, source, locatorKind, statement, provenance: 'supplied' });
        }
      }
      if (reason) gaps.push({ id, reason, sourceClass, portion });
    }
    if (!links.length) gaps.push({ reason: 'no-permitted-supplied-outcome' });
    return { id: q.id, question: q.question, links, gaps };
  });
  return { purpose, audience, candidates, route, routeStatus, clarification, override, preferences,
    deliverable: { description: deliverable, capWords, words, narrative: mappings.flatMap((q) =>
      q.links.map((x) => x.statement.trim())).join('\n') },
    sourcePolicy: { allowedClasses: allowedClasses.filter((c) => !excluded.includes(c)), bannedClasses: excluded, locatorKinds },
    questions: mappings, unsupported: unsupported.map((input) => ({ input, status: 'unresolved' })), searchPerformed: false };
}

function proposal({ claim, narrowed, rationale, mechanism, closestWork, assumptions, leads }) {
  requireThat(cited(claim) && text(claim.statement) && text(narrowed?.contribution) && text(narrowed?.boundary) &&
    narrowed.contribution !== claim.statement && text(rationale) && text(mechanism?.input) && text(mechanism.intermediate) &&
    text(mechanism.outcome) && text(mechanism.distinguishingCheck), 'proposal requires a bounded claim and separate mechanism');
  const work = index(closestWork.rows);
  requireThat(text(closestWork.revision) && list(narrowed.closestIds) && narrowed.closestIds.some((id) => work.get(id)?.relation === 'near-match') &&
    narrowed.closestIds.every((id) => cited(work.get(id)?.source) && text(work.get(id)?.overlap)), 'narrowing requires pinned closest-work overlap');
  const premises = index(assumptions);
  for (const a of premises.values()) {
    requireThat(text(a.statement) && cited(a.origin) && text(a.check), 'premise requires origin and next check');
  }
  requireThat(list(mechanism.assumptionIds) && mechanism.assumptionIds.every((id) => premises.has(id)), 'untracked mechanism premise');
  const paperWorklist = [...index(leads).values()].map((l) => {
    requireThat(premises.has(l.assumption) && ['support', 'contradiction'].includes(l.role) && cited(l.source) && text(l.check), 'invalid paper lead');
    return { ...l, status: 'unverified-lead' };
  });
  return { claim: { ...claim, status: 'open' }, narrowed: { ...narrowed, status: 'proposed' }, rationale, closestWork,
    mechanism: { ...mechanism, status: 'unresolved' }, paperWorklist: [...paperWorklist,
      ...assumptions.map((a) => ({ ...a, role: 'unresolved-assumption', status: 'open' }))] };
}

function manifest({ sources }) {
  return [...index(sources).values()].map(({ id, kind, identity, revision, transcript, owner }) => {
    requireThat(text(identity) && text(revision) && text(owner), 'manifest requires pinned identity and owner');
    let readiness;
    switch (kind) {
      case 'local-pdf': readiness = 'held-unread'; break;
      case 'draft-placeholder': readiness = 'missing-content'; break;
      case 'video': readiness = transcript?.permitted === true && cited(transcript.source) ? 'transcript-reference-supplied' : 'transcript-unresolved'; break;
      case 'repository': readiness = 'revision-supplied-uninspected'; break;
      default: throw new TypeError('unsupported manifest kind');
    }
    return { id, kind, identity, revision, owner, readiness,
      ...(readiness === 'transcript-reference-supplied' ? { transcript: transcript.source } : {}), extracted: false };
  });
}

function replicationPrimer({ novice, splitPolicy, partitions }) {
  const policyReady = text(splitPolicy?.groupBy) && cited(splitPolicy.source);
  const plan = { groupBy: policyReady ? splitPolicy.groupBy : null,
    passCondition: 'No group ID appears in more than one partition.', status: 'unperformed', overlaps: [] };
  if (policyReady && partitions !== undefined) {
    requireThat(partitions && ['train', 'validation', 'test'].every((key) => Array.isArray(partitions[key]) &&
      partitions[key].length > 0 && partitions[key].every(text)), 'expected nonempty groups for all three partitions');
    const ids = new Map();
    for (const key of ['train', 'validation', 'test']) {
      for (const value of new Set(partitions[key])) {
        if (!ids.has(value)) ids.set(value, []);
        ids.get(value).push(key);
      }
    }
    plan.overlaps = [...ids].filter(([, splits]) => splits.length > 1).map(([id, splits]) => ({ id, splits }));
    plan.status = plan.overlaps.length ? 'overlap-found' : 'no-overlap';
  }
  return { ...(novice === true ? { explanation: {
    splits: 'Fit on training data, choose settings on validation data, and reserve test data for the final check.',
    leakage: 'Leakage occurs when information meant to be held out influences fitting or selection; editions of the same work can leak across splits.' } } : {}),
  missingDecision: policyReady ? null : 'Choose and cite the unit kept together across splits (for example work ID or time block).',
  overlapCheck: plan, briefStatus: plan.status === 'no-overlap' ? 'clear-for-planning' : 'held' };
}

const templates = {
  review: ['scope-inclusions', 'access-protocol', 'screen-permitted-records', 'coverage-brief'],
  replication: ['pin-target-inputs', 'access-environment-splits', 'run-check-plan', 'reproduction-review'],
};
function kickoff({ goal, question, owner, sourceIds = [], target, authorizedAccess, environmentPinned,
  protocolPinned, coverageMissing, searchInScope, query, exclusions = [] }, primer, brief) {
  const route = goal === 'evidence-survey' ? 'review' : goal === 'replication' ? 'replication' : null;
  requireThat(route && text(question) && text(owner), 'kickoff requires supported goal, question and owner');
  const templateId = route === 'review' ? 'survey-v1' : 'replication-v1';
  const ids = templates[route];
  const holds = route === 'review' ? [brief && brief.route !== route ? 'route-not-confirmed' : null,
    authorizedAccess !== true || protocolPinned !== true ? 'access-or-protocol-pending' : null] :
    [!cited(target) ? 'target-revision-pending' : null,
      authorizedAccess !== true || environmentPinned !== true || primer?.briefStatus !== 'clear-for-planning' ? 'access-environment-or-splits-pending' : null];
  const units = ids.map((id, i) => ({ id, requires: i ? [ids[i - 1]] : [], blocker: holds[i] ?? null,
    status: holds[i] ? 'held' : i === 0 ? 'eligible' : 'waiting' }));
  const queryProposal = route === 'review' && !holds[0] && coverageMissing === true && searchInScope === true && text(query)
    ? { text: query, exclusions: [...new Set([...exclusions, ...(brief?.sourcePolicy.bannedClasses ?? [])])], after: ids[1], status: 'proposed' } : null;
  return { templateId, decision: { route, question, owner, sourceIds, ...(route === 'replication' && cited(target) ? { target } : {}) },
    units, firstEligibleUnit: units.find((u) => u.status === 'eligible')?.id ?? null,
    status: holds.some(Boolean) ? 'held' : 'proposed', queryProposal, retrievalPerformed: false };
}

function profile({ optedIn, stage, asOf, fields = [] }) {
  if (optedIn !== true) return { preview: [], reuse: [], requests: [], changes: [] };
  requireThat(text(stage) && date(asOf), 'profile requires stage and snapshot date');
  const preview = [...index(fields).values()].map((f) => {
    requireThat(Array.isArray(f.scope) && Array.isArray(f.materialAt), 'profile fields require explicit scope and material stages');
    if (f.expiresOn !== undefined) requireThat(date(f.expiresOn), 'invalid profile expiry');
    const inScope = f.scope.includes(stage);
    const status = !text(f.value) ? 'unknown' : f.confirmed !== true || !cited(f.source) ? 'unconfirmed' :
      f.expiresOn && f.expiresOn <= asOf ? 'stale' : 'current-confirmed';
    const action = !inScope ? 'defer' : status === 'current-confirmed' ? 'reuse' :
      f.materialAt.includes(stage) ? (status === 'stale' ? 'refresh' : 'ask') : 'defer';
    return { ...f, status, action };
  });
  return { preview, reuse: preview.filter((f) => f.action === 'reuse').map(({ id, value, source }) => ({ id, value, source })),
    requests: preview.filter((f) => ['ask', 'refresh'].includes(f.action)).map(({ id, action }) => ({ id, action })), changes: [] };
}

function feasibility({ primary, fallback, findings }) {
  requireThat(text(primary?.question) && ['missing', 'held', 'restricted'].includes(primary.access) &&
    text(fallback?.deliverable) && text(fallback.owner), 'feasibility requires access state and owned fallback');
  const map = { explicit: [], assumed: [], disputed: [], pending: [] };
  for (const f of index(findings).values()) {
    requireThat(Object.hasOwn(map, f.status) && text(f.statement) && text(f.effect) && text(f.topic), 'invalid interview finding');
    requireThat(f.status === 'pending' ? text(f.owner) : f.status === 'disputed' ?
      Array.isArray(f.sources) && f.sources.length >= 2 && f.sources.every(cited) : cited(f.source), 'finding needs provenance or next owner');
    map[f.status].push(f);
  }
  const assumptionTopics = new Set(map.assumed.map((f) => f.topic));
  const canRecommend = primary.access !== 'held' && fallback.access === 'held' &&
    assumptionTopics.has('adoption') && assumptionTopics.has('resources');
  const recommendation = canRecommend ? { deliverable: fallback.deliverable, owner: fallback.owner, approval: 'pending' } : null;
  return { primary: { ...primary, blocked: primary.access !== 'held' }, map, recommendation,
    firstDeliverable: { description: recommendation?.deliverable ?? null,
      release: map.explicit.some((f) => f.topic === 'draft-release' && f.internalOnly === true) ? 'internal-only' : 'not-approved',
      breadth: [...map.pending, ...map.disputed].some((f) => f.topic === 'breadth') ? 'unresolved' : 'not-specified',
      consequences: Object.values(map).flat().map(({ id, effect }) => ({ id, effect })) } };
}

function orientation({ base, target, entryId, fixture, setup, calls }) {
  requireThat(text(base.revision) && text(target.revision) && base.revision !== target.revision && cited(fixture) &&
    fixture.revision === base.revision && cited(setup?.source) && setup.source.revision === base.revision &&
    text(setup.dependency) && text(setup.verify), 'tour requires pinned revisions, fixture and setup lead');
  function inventory(snapshot) {
    const map = index(snapshot.symbols);
    for (const s of map.values()) {
      requireThat(text(s.path) && text(s.symbol) && text(s.scope) && typeof s.inspected === 'boolean', 'invalid tour symbol');
      if (s.inspected) requireThat(typeof s.bytes === 'string' && s.bytes.length > 0 && Number.isInteger(s.start) &&
        s.start > 0 && Number.isInteger(s.end) && s.end >= s.start, 'inspected symbol requires bytes and line range');
    }
    return map;
  }
  const old = inventory(base);
  const next = inventory(target);
  const pin = (s, revision) => ({ id: s.id, revision, path: s.path, symbol: s.symbol,
    ...(s.inspected ? { start: s.start, end: s.end, sha256: createHash('sha256').update(s.bytes).digest('hex') } : {}) });
  requireThat(old.get(entryId)?.inspected, 'entry point not inspected');
  requireThat(calls.every((c) => old.has(c?.from) && old.has(c?.to)), 'unknown call endpoint');
  const ordered = [];
  const links = [];
  const unknown = [];
  const visited = new Set();
  function walk(id) {
    if (visited.has(id)) return;
    visited.add(id);
    ordered.push(pin(old.get(id), base.revision));
    for (const call of calls.filter((c) => c.from === id)) {
      if (old.get(call.to).inspected && cited(call.source) && call.source.revision === base.revision && call.source.artifact === old.get(id).path) {
        links.push({ from: id, to: call.to, source: call.source });
        walk(call.to);
      } else unknown.push({ from: id, to: pin(old.get(call.to), base.revision), status: 'unknown' });
    }
  }
  walk(entryId);
  const comparisons = [...old.values()].map((s) => {
    const candidate = next.get(s.id); // Stable identity supplied by caller, not inferred from filenames.
    const prior = pin(s, base.revision);
    if (!s.inspected || (candidate && !candidate.inspected)) return { prior, status: 'unknown' };
    if (!candidate) {
      const plausible = [...next.values()].some((x) => x.symbol === s.symbol || (x.inspected && x.bytes === s.bytes));
      const covered = (target.completeScopes ?? []).includes(s.scope);
      return { prior, status: covered && !plausible ? 'removed' : 'unknown' };
    }
    const current = pin(candidate, target.revision);
    const moved = prior.path !== current.path || prior.start !== current.start || prior.symbol !== current.symbol;
    const changed = prior.sha256 !== current.sha256;
    return { prior, current, status: moved ? (changed ? 'moved-and-changed' : 'moved') : changed ? 'changed' : 'unchanged' };
  });
  return { ordered, links, unknown, comparisons, fixture, setup: { ...setup, status: 'not-run' } };
}

// Sections are optional; primer and bounded brief feed the kickoff gates when provided.
const sections = { interview, brief: boundedBrief, proposal, manifest, primer: replicationPrimer, profile, feasibility, orientation };
export function planIntake(input) {
  const held = structuredClone(input);
  const result = { schema: 'research-intake-planning/v1' };
  for (const [key, make] of Object.entries(sections)) if (held[key] !== undefined) result[key] = make(held[key]);
  if (held.kickoff !== undefined) result.kickoff = kickoff(held.kickoff, result.primer, result.brief);
  return result;
}

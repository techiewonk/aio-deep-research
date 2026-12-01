import { discoveryReceipt, signalLedger } from './discovery-signal-ledger.mjs';

const dimensions = ['opportunity', 'barrier', 'maturity', 'activity', 'tractability'];
const key = (...parts) => JSON.stringify(parts);
const hasText = text => typeof text === 'string' && text.trim().length > 0;
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
function index(rows, name, identify = row => row.id) {
  const result = new Map();
  for (const row of rows) {
    const id = identify(row);
    requireThat(hasText(id) && !result.has(id), `Missing or duplicate ${name} key`);
    result.set(id, row);
  }
  return result;
}
function find(map, id, name) {
  requireThat(map.has(id), `Unknown ${name}: ${id}`);
  return map.get(id);
}
function revisionKey(row) {
  requireThat(hasText(row.id) && hasText(row.revision), 'Expected ID and revision');
  return key(row.id, row.revision);
}

function evidence(records) {
  const byRevision = index(records, 'evidence', revisionKey);
  const record = pin => find(byRevision, revisionKey(pin), 'evidence revision');
  const passage = pin => {
    const source = record(pin);
    const lines = source.text?.split(/\r?\n/u);
    requireThat(source.access === 'held' && Number.isInteger(pin.line) && pin.line > 0 &&
      hasText(pin.quote) && lines?.[pin.line - 1] === pin.quote, 'Passage is not an exact held line');
    return { ...pin };
  };
  return { record, passage };
}

function angleBrief({ angles, retrievals }, proofs) {
  const claims = new Set();
  const attempts = index(retrievals, 'retrieval');
  return [...index(angles, 'angle').values()].map(angle => {
    const { id, claim, rationale, passages = [], lead, retrievalId } = angle;
    requireThat(hasText(claim) && hasText(rationale), 'Angle needs a claim and rationale');
    const normalized = claim.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
    requireThat(!claims.has(normalized), 'Duplicate angle claim');
    claims.add(normalized);
    if (passages.length) return { id, claim, rationale, status: 'supported-in-dossier', passages: passages.map(proofs.passage) };
    const source = proofs.record(lead);
    const attempt = find(attempts, retrievalId, 'retrieval');
    requireThat(source.access === 'snippet' && hasText(source.snippet) && revisionKey(attempt.source) === revisionKey(lead) &&
      attempt.status === 'failed' && hasText(attempt.reason), 'Snippet lead needs a matching recorded retrieval failure');
    return { id, claim, rationale, status: 'provisional', passages: [], lead: { ...lead, snippet: source.snippet },
      retrieval: { ...attempt } };
  });
}

function fieldLandscape({ reports, budget, receipt, nextQuery }, proofs) {
  const rows = [...index(reports, 'field').values()].map(({ id, assessments }) => ({ id,
    assessments: Object.fromEntries(dimensions.map(dimension => {
      const cell = assessments[dimension];
      requireThat(hasText(cell?.reason), `Missing rationale: ${id}/${dimension}`);
      if (!cell.citation) return [dimension, { status: 'unknown', value: null, reason: cell.reason }];
      requireThat(hasText(cell.value), `Missing assessment: ${id}/${dimension}`);
      return [dimension, { status: 'observed', value: cell.value, reason: cell.reason, citation: proofs.passage(cell.citation) }];
    })),
  }));
  const spent = receipt.coverage.filter(row => row.status !== 'unsearched').length;
  requireThat(Number.isInteger(budget) && budget >= spent, 'Invalid query budget');
  const eligible = rows.filter(row => row.assessments.tractability.value === 'ready-now').map(row => row.id);
  const choice = eligible.length === 1 ? eligible[0] : null;
  requireThat(hasText(nextQuery.query) && hasText(nextQuery.expectedInformation) && hasText(nextQuery.reason) &&
    nextQuery.mayUpdate.length > 0 && nextQuery.mayUpdate.every(dimension => dimensions.includes(dimension)), 'Missing marginal-query rationale');
  const unchanged = choice !== null && !nextQuery.mayUpdate.includes('tractability');
  return { rows, choice, rule: 'Select only a unique field with evidenced ready-now tractability under current access and inventory.',
    budget: { cap: budget, spent, remaining: budget - spent }, nextQuery: { ...nextQuery,
      choiceUnchanged: unchanged, stop: unchanged ? 'choice-invariant' : spent === budget ? 'budget-exhausted' : 'still-informative' } };
}

function searchWorklist({ register, worklist, subtopics }) {
  const fields = index(register.fields, 'field');
  const reviews = index(register.reviews, 'review');
  requireThat(hasText(register.revision) && hasText(worklist.revision) && worklist.registerRevision === register.revision,
    'Worklist must pin the field-register revision');
  for (const field of fields.values()) {
    const decision = find(reviews, field.reviewId, 'field review');
    requireThat(['approved', 'merged', 'unresolved', 'proposed'].includes(field.status) &&
      hasText(field.definition) && hasText(field.category) && decision.fieldId === field.id &&
      decision.registerRevision === register.revision && decision.decision === field.status &&
      hasText(decision.reviewer) && hasText(decision.reason), 'Invalid field review binding');
    if (field.status === 'merged') requireThat(find(fields, field.mergedInto, 'merge target').status === 'approved' &&
      decision.mergedInto === field.mergedInto, 'Merge must point to a reviewed, approved survivor');
  }
  const topics = index(subtopics, 'subtopic revision', revisionKey);
  const items = [...index(worklist.items, 'worklist item').values()].map(item => {
    const topic = find(topics, revisionKey(item.topic), 'subtopic revision');
    requireThat(topic.status === 'approved' && hasText(topic.reviewId) && hasText(item.scope) &&
      Number.isInteger(item.quota) && item.quota > 0 && hasText(item.criterion), 'Worklist item requires reviewed scope and depth target');
    requireThat(item.fieldIds.length && new Set(item.fieldIds).size === item.fieldIds.length &&
      item.fieldIds.every(id => find(fields, id, 'worklist field').status === 'approved'), 'Worklist may bind only approved fields');
    return { ...item, registerRevision: register.revision };
  });
  return { register, subtopics, worklist: { ...worklist, items } };
}

function depthLedger({ depth, worklist }) {
  const inputs = index(depth, 'depth item', row => row.itemId);
  const items = index(worklist.items, 'worklist item');
  for (const id of inputs.keys()) find(items, id, 'depth worklist item');
  const rows = [...items.values()].map(item => {
    const input = find(inputs, item.id, 'depth input');
    requireThat(input.grid.translations.length > 0, 'Depth needs a nonempty search plan');
    const receipt = discoveryReceipt(input.grid, input.attempts, []);
    const qualifications = index(input.qualifications, 'qualifying record', row => key(row.index, row.nativeId));
    const members = new Map(receipt.ranking.flatMap(work => work.members.map(member => [key(member.index, member.nativeId), { member, workId: work.id }])));
    const unresolved = new Set(receipt.unresolved.map(row => row.id));
    const qualifying = new Map();
    const workStudies = new Map();
    for (const [id, review] of qualifications) {
      const { member, workId } = find(members, id, 'held depth report');
      requireThat(!unresolved.has(id) && hasText(review.studyId) && hasText(review.reason),
        'Depth qualification needs a resolved study ID and rationale');
      requireThat(!workStudies.has(workId) || workStudies.get(workId) === review.studyId,
        'Depth qualifications disagree on a reviewed identity');
      workStudies.set(workId, review.studyId);
      if (!qualifying.has(review.studyId)) qualifying.set(review.studyId, []);
      qualifying.get(review.studyId).push({ ...member, reason: review.reason });
    }
    const observed = qualifying.size;
    const stop = observed >= item.quota ? 'quota-met' : receipt.complete ? 'recorded-plan-exhausted' : 'partial-coverage';
    requireThat(hasText(input.remainingScope), 'Missing remaining scope');
    return { itemId: item.id, topic: item.topic, criterion: item.criterion, quota: item.quota, observed, stop,
      shortfall: Math.max(0, item.quota - observed), remainingScope: input.remainingScope, receipt,
      qualifying: [...qualifying].map(([studyId, reports]) => ({ studyId, reports })) };
  });
  return { worklistRevision: worklist.revision, exhaustive: false, rows };
}

function confirmedBrief({ revision, language, motivation, direction, questions, constraints, evidence: pins, confirmations }, proofs) {
  requireThat([revision, language, motivation].every(hasText), 'Missing brief metadata');
  const cards = index(constraints, 'current constraint');
  for (const card of cards.values()) requireThat(hasText(card.revision) && hasText(card.limit), 'Missing constraint revision or limit');
  const works = index(pins.map(pin => {
    const record = proofs.record(pin);
    return { ...pin, access: record.access, accessLimit: record.accessLimit ?? null };
  }), 'brief evidence', revisionKey);
  const scopeRows = [direction, ...questions];
  const scope = index(scopeRows, 'confirmation scope');
  const history = new Map();
  for (const confirmed of index(confirmations, 'confirmation').values()) {
    find(scope, confirmed.scopeId, 'confirmation scope');
    requireThat(hasText(confirmed.reviewer) && hasText(confirmed.revision), 'Missing recorded confirmation');
    if (!history.has(confirmed.scopeId)) history.set(confirmed.scopeId, []);
    history.get(confirmed.scopeId).push(confirmed);
  }
  const samePins = (a, b) => key(...a.map(revisionKey).sort()) === key(...b.map(revisionKey).sort());
  function assess(row) {
    revisionKey(row);
    requireThat(hasText(row.text), 'Missing scope text');
    const current = [...index(row.constraintIds.map(id => find(cards, id, 'constraint')), 'scope constraint').values()];
    const required = row.requiredEvidence.map(pin => find(works, revisionKey(pin), 'brief evidence'));
    const scopedHistory = history.get(row.id) ?? [];
    const latest = scopedHistory.filter(record => record.revision === row.revision).at(-1);
    const matched = latest && samePins(latest.constraints, current) && samePins(latest.evidence, required);
    const changed = matched ? [] : current.filter(card => {
      const prior = latest?.constraints.find(pin => pin.id === card.id)?.revision ?? card.previousRevision;
      return hasText(prior) && prior !== card.revision;
    }).map(card => card.id);
    const blockedBy = required.filter(work => work.access !== 'held');
    const blockingConstraints = current.filter(card => card.blocksAdvancement === true).map(card => card.id);
    const status = changed.length ? 'reopened' : !matched ? 'provisional' :
      blockedBy.length || blockingConstraints.length ? 'blocked' : 'confirmed';
    return { ...row, status, currentConstraints: current, changedConstraints: changed, blockedBy, blockingConstraints,
      confirmationHistory: scopedHistory };
  }
  const assessedDirection = assess(direction);
  const assessedQuestions = questions.map(row => {
    requireThat(['primary', 'secondary'].includes(row.role), 'Invalid question role');
    return assess(row);
  });
  return { revision, language, motivation, constraints, evidence: [...works.values()], direction: assessedDirection,
    questions: assessedQuestions, advancement: assessedDirection.status === 'confirmed'
      ? assessedQuestions.filter(row => row.status === 'confirmed').map(({ id, revision }) => ({ id, revision })) : [] };
}

const acceptableAttempt = new Set(['held', 'partial', 'failed']);
function mapCoverage({ revision, methods, settings, cells, assumptions = {} }, proofs) {
  const byCell = index(cells, 'coverage cell', cell => key(cell.method, cell.setting));
  const axes = [methods, settings];
  requireThat(hasText(revision) && axes.every(axis => axis.length && axis.every(hasText) && new Set(axis).size === axis.length) &&
    byCell.size === methods.length * settings.length, 'Coverage requires exactly one row per axis coordinate');
  const rows = methods.flatMap(method => settings.map(setting => {
    const coordinate = { method, setting };
    const cell = find(byCell, key(method, setting), 'coverage cell');
    if (cell.exclusion) {
      requireThat(hasText(cell.exclusion.rule) && hasText(cell.exclusion.reason) && !cell.plan?.length && !cell.attempts?.length,
        'Exclusion needs a compatibility rule and no search');
      return { ...coordinate, state: 'excluded', exclusion: cell.exclusion };
    }
    const plan = index(cell.plan, 'planned check');
    requireThat(plan.size && [...plan.values()].every(check => hasText(check.query)), 'Eligible cell requires a finite query plan');
    const attempts = index(cell.attempts, 'coverage attempt');
    const studies = new Map();
    const reportStudies = new Map();
    const checks = [...plan.values()].map(check => {
      const attempt = attempts.get(check.id);
      if (!attempt) return { ...check, status: 'unsearched' };
      requireThat(acceptableAttempt.has(attempt.status) && (attempt.status === 'held' || hasText(attempt.reason)) &&
        (attempt.status !== 'failed' || !attempt.hits.length), 'Invalid coverage attempt');
      for (const hit of attempt.hits) {
        const cited = proofs.passage(hit.citation);
        requireThat(hasText(hit.studyId) && ['weak', 'strong'].includes(hit.quality), 'Occupant requires study identity and quality');
        if (Object.entries(assumptions).some(([name, allowed]) => !allowed.includes(hit.attributes?.[name]))) continue;
        const id = revisionKey(cited);
        requireThat(!reportStudies.has(id) || reportStudies.get(id) === hit.studyId, 'Conflicting study identity for one report');
        reportStudies.set(id, hit.studyId);
        if (!studies.has(hit.studyId)) studies.set(hit.studyId, new Map());
        const reports = studies.get(hit.studyId);
        if (!reports.has(id)) reports.set(id, { citation: cited, quality: hit.quality, checkIds: [] });
        const report = reports.get(id);
        requireThat(report.quality === hit.quality, 'Inconsistent report quality');
        if (!report.checkIds.includes(check.id)) report.checkIds.push(check.id);
      }
      return { ...check, status: attempt.status, reason: attempt.reason };
    });
    for (const id of attempts.keys()) find(plan, id, 'planned check');
    const occupants = [...studies].map(([studyId, reports]) => ({ studyId, reports: [...reports.values()], dependent: reports.size > 1 }));
    const complete = checks.every(check => check.status === 'held');
    const state = occupants.length ? 'occupied' : !attempts.size ? 'unsearched' : complete ? 'searched-empty' : 'incomplete';
    if (state === 'unsearched') requireThat(hasText(cell.unsearchedReason), 'Unsearched cell needs a reason');
    return { ...coordinate, state, complete, checks, occupants, reason: state === 'unsearched' ? cell.unsearchedReason :
      state === 'searched-empty' ? 'All planned checks held; no eligible occupants.' : null,
      quality: !occupants.length ? null : occupants.some(study => study.reports.some(report => report.quality === 'strong')) ? 'strong' : 'weak' };
  }));
  return { revision, assumptions, rows, occupied: rows.filter(row => row.state === 'occupied').length,
    eligible: rows.filter(row => row.state !== 'excluded').length,
    gaps: rows.filter(row => row.state === 'searched-empty').map(({ method, setting }) => ({ method, setting })) };
}

function coverageHistory({ base, aliasReplay, retest }, proofs) {
  const original = mapCoverage(base, proofs);
  const cellId = cell => key(cell.method, cell.setting);
  let current = original;
  let resolved = [];
  let coverageInput = base;
  if (aliasReplay) {
    const updates = index(aliasReplay.checks, 'alias update', row => key(row.method, row.setting, row.check.id));
    requireThat(updates.size > 0 && aliasReplay.revision !== base.revision, 'Alias replay requires a new revision and held checks');
    coverageInput = { ...base, revision: aliasReplay.revision, cells: base.cells.map(cell => {
      const additions = [...updates].filter(([, update]) => cellId(update) === cellId(cell));
      if (!additions.length) return cell;
      requireThat(!cell.exclusion, 'Cannot check excluded cell');
      for (const [id, { check, attempt }] of additions) {
        requireThat(hasText(check.aliasOf) && cell.plan.some(prior => prior.id === check.aliasOf) &&
          attempt.id === check.id && attempt.status === 'held', 'Alias replay needs a bound held check');
        updates.delete(id);
      }
      return { ...cell, plan: [...cell.plan, ...additions.map(([, row]) => row.check)],
        attempts: [...cell.attempts, ...additions.map(([, row]) => row.attempt)] };
    }) };
    requireThat(!updates.size, 'Alias update references unknown cell');
    current = mapCoverage(coverageInput, proofs);
    const occupied = new Set(current.rows.filter(row => row.state === 'occupied').map(cellId));
    resolved = original.gaps.filter(gap => occupied.has(cellId(gap)));
  }
  let relaxation = null;
  if (retest) {
    const { method, setting, assumption, addValue, reason, cell, revision } = retest;
    const allowed = current.assumptions[assumption];
    requireThat(Array.isArray(allowed) && hasText(addValue) && !allowed.includes(addValue) && hasText(reason) &&
      revision !== current.revision && revision !== original.revision &&
      key(method, setting) === cellId(cell) && current.gaps.some(gap => cellId(gap) === cellId(cell)), 'Retest must relax one eligibility assumption on a retained gap');
    const previous = coverageInput.cells.find(row => cellId(row) === cellId(cell));
    requireThat(!cell.exclusion && cell.attempts.length > 0 && cell.plan.every(check => !previous.plan.some(prior => prior.id === check.id)),
      'Retest requires a separate search plan and separate recorded checks');
    const replay = mapCoverage({ revision, methods: [method], settings: [setting], cells: [cell],
      assumptions: { ...current.assumptions, [assumption]: [...allowed, addValue] } }, proofs);
    relaxation = { baseRevision: current.revision, assumption, addValue, reason, from: 'searched-empty', to: replay.rows[0].state, replay };
  }
  return { original, current, resolved, relaxation };
}

function activityBrief({ windows, expectedIndexes, index: observedIndex }, proofs) {
  requireThat(windows.length === 2 && expectedIndexes.includes(observedIndex) &&
    new Set(expectedIndexes).size === expectedIndexes.length, 'Activity needs two windows and declared index scope');
  const observed = windows.map(window => {
    const { start, end, indexes, eligibility, deduplication, matches, denominator, representatives } = window;
    const isoDay = day => /^\d{4}-\d{2}-\d{2}$/u.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
    requireThat(isoDay(start) && isoDay(end) && start < end && indexes.length === 1 && indexes[0] === observedIndex &&
      hasText(eligibility) && hasText(deduplication) && Number.isInteger(denominator) && denominator >= 0 &&
      Number.isInteger(matches) && matches >= 0 && matches <= denominator && representatives.length <= matches &&
      (matches === 0 || representatives.length > 0), 'Invalid window counts, scope or representative pins');
    index(representatives, 'representative record', revisionKey);
    const coverage = signalLedger(expectedIndexes, denominator ? [{ channel: observedIndex, date: start, matches, denominator }] : [], null).rows;
    const row = coverage.find(entry => entry.channel === observedIndex);
    if (!denominator) Object.assign(row, { status: 'observed', date: start, matches, denominator });
    return { start, end, eligibility, deduplication, matches, denominator, share: row.rate, coverage,
      representatives: representatives.map(pin => {
        requireThat(hasText(pin.reason), 'Representative pin needs a rationale');
        return proofs.passage(pin);
      }) };
  });
  const [before, after] = observed;
  const day = value => Date.parse(value) / 86400000;
  const comparable = before.end <= after.start && day(before.end) - day(before.start) === day(after.end) - day(after.start) &&
    before.eligibility === after.eligibility && before.deduplication === after.deduplication;
  return { observed, comparable, coverageLimits: expectedIndexes.filter(name => name !== observedIndex).map(name => ({ index: name, status: 'unobserved' })),
    change: comparable ? { count: after.matches - before.matches,
      percentagePoints: before.share == null || after.share == null ? null : (after.share - before.share) * 100 } : null };
}

// Replay only supplied records. Sections are optional so the caller can update one
// planning concern without running searches or fabricating missing sections.
export function buildExplorationPlan({ records = [], angles, landscape, review, depth, confirmation, coverage, activity }) {
  const proofs = evidence(records);
  const result = {};
  if (angles) result.angles = angleBrief(angles, proofs);
  if (landscape) result.landscape = fieldLandscape({ ...landscape,
    receipt: discoveryReceipt(landscape.grid, landscape.attempts, []) }, proofs);
  if (review) result.review = searchWorklist(review);
  if (depth) {
    requireThat(result.review, 'Depth needs the reviewed worklist');
    result.depth = depthLedger({ depth, worklist: result.review.worklist });
  }
  if (confirmation) result.confirmation = confirmedBrief(confirmation, proofs);
  if (coverage) result.coverage = coverageHistory(coverage, proofs);
  if (activity) result.activity = activityBrief(activity, proofs);
  return result;
}

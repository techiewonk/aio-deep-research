import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const variance = xs => xs.reduce((sum, x) => sum + (x - mean(xs)) ** 2, 0) / (xs.length - 1);
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
function unique(rows, key = 'id') {
  requireThat(rows.every(r => nonempty(r[key])) && new Set(rows.map(r => r[key])).size === rows.length,
    `Missing or duplicate ${key}`);
}

export function readStudyDesign(markdown) {
  requireThat(typeof markdown === 'string' && Buffer.byteLength(markdown) <= 32 * 1024, 'Expected at most 32 KiB');
  const marker = '```study-design-review-v1';
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  const start = lines.indexOf(marker);
  const end = lines.indexOf('```', start + 1);
  requireThat(start >= 0 && start === lines.lastIndexOf(marker) && end > start, 'Expected one closed review block');
  const payload = lines.slice(start + 1, end).join('\n');
  return { data: JSON.parse(payload), payloadSha256: createHash('sha256').update(payload).digest('hex') };
}

// Bounded replay: independent matched pairs, two-to-five eligible pairs per contrast.
const t95 = [null, 12.706, 4.303, 3.182, 2.776];
function contrast(xs) {
  requireThat(xs.length <= 5 && xs.every(Number.isFinite), 'Expected at most five finite pair contrasts');
  if (xs.length < 2) return { n: xs.length, point: xs.length ? xs[0] : null, se: null, ci95: null };
  const point = mean(xs), se = Math.sqrt(variance(xs) / xs.length);
  const half = t95[xs.length - 1] * se;
  return { n: xs.length, point, se, ci95: [point - half, point + half] };
}
export function reviewEventTime({ plan, adoption, periods, pairs }) {
  unique(pairs);
  requireThat(Number.isInteger(adoption) && periods.every((p, i) => Number.isInteger(p) && (!i || p > periods[i - 1])) &&
    Number.isInteger(plan.anticipation) && plan.anticipation >= 0 && Number.isFinite(plan.placeboTolerance) && plan.placeboTolerance > 0,
  'Invalid event-time plan');
  const baseline = periods.findLastIndex(t => t < adoption);
  requireThat(baseline > 0 && baseline < periods.length - 1 && pairs.every(p =>
    [p.treated, p.control].every(ys => ys.length === periods.length && ys.every(Number.isFinite))), 'Incomplete paired panel');
  const horizons = periods.flatMap((period, i) => {
    if (i === baseline) return [];
    const excluded = [], eligible = [];
    const through = Math.max(period, periods[baseline]);
    for (const p of pairs) {
      let reason;
      if (p.controlAt !== null && !Number.isInteger(p.controlAt)) reason = 'missing comparison timing';
      else if (p.controlAt !== null && through >= p.controlAt) reason = 'already treated';
      else if (p.controlAt !== null && through >= p.controlAt - plan.anticipation) reason = 'anticipation window';
      if (reason) excluded.push({ id: p.id, reason });
      else eligible.push(p);
    }
    const stat = contrast(eligible.map(p => (p.treated[i] - p.treated[baseline]) - (p.control[i] - p.control[baseline])));
    const pre = i < baseline;
    const placebo = !pre || !stat.ci95 ? null
      : Math.abs(stat.point) > plan.placeboTolerance && (stat.ci95[0] > 0 || stat.ci95[1] < 0) ? 'failed'
        : stat.ci95.every(x => Math.abs(x) <= plan.placeboTolerance) ? 'within tolerance' : 'inconclusive';
    return [{ eventTime: period - adoption, pre, excluded, eligible: eligible.map(p => p.id), ...stat, placebo }];
  });
  const blockers = [];
  if (horizons.some(h => !h.pre && h.n === 0)) blockers.push('no eligible comparison cohort');
  else if (horizons.some(h => !h.pre && h.n < 2)) blockers.push('too few independent comparisons');
  if (horizons.some(h => h.excluded.some(x => x.reason === 'missing comparison timing'))) blockers.push('unknown comparison eligibility');
  if (horizons.some(h => h.placebo === 'failed')) blockers.push('failed placebo');
  if (horizons.some(h => h.pre && h.placebo !== 'within tolerance')) blockers.push('pre-period diagnostic unresolved');
  return { plan, horizons, blockers, disposition: blockers.length ? 'hold identification' : 'candidate only',
    causalWording: 'withheld', pretrendInterpretation: 'A nonsignificant pre-period contrast does not establish parallel trends.' };
}

export function reviewTwoPeriod({ plan, pairs, concurrentChanges }) {
  unique(pairs);
  requireThat(pairs.every(p => [p.treated, p.control].every(ys => ys.length === 2 && ys.every(Number.isFinite))) &&
    Number.isFinite(plan.decisionThreshold) && plan.priors.length >= 2 &&
    plan.priors.every(p => Number.isFinite(p.mean) && Number.isFinite(p.sd) && p.sd > 0), 'Invalid two-period plan or panel');
  unique(plan.priors);
  const fit = contrast(pairs.map(p => (p.treated[1] - p.treated[0]) - (p.control[1] - p.control[0])));
  const sensitivity = fit.se > 0 ? plan.priors.map(p => {
    const v = fit.se ** 2, pv = p.sd ** 2;
    return { id: p.id, posteriorMean: (pv * fit.point + v * p.mean) / (v + pv), posteriorSD: Math.sqrt(v * pv / (v + pv)) };
  }) : [];
  const priorSensitive = sensitivity.some(s => s.posteriorMean > plan.decisionThreshold) &&
    sensitivity.some(s => s.posteriorMean <= plan.decisionThreshold);
  const blockers = concurrentChanges.filter(c => c.cohort === 'treated' && c.period === 'post').map(c => ({
    id: c.id, reason: 'concurrent treated-cohort change' }));
  if (priorSensitive) blockers.push({ reason: 'prior sensitivity changes threshold disposition' });
  if (!(fit.se > 0)) blockers.push({ reason: 'uncertainty not resolved' });
  return { plan, fit: { ...fit, status: fit.ci95 ? 'computed' : 'insufficient' }, sensitivity, priorSensitive,
    identification: { concurrentChanges, blockers, disposition: blockers.length ? 'hold' : 'candidate only' }, causalWording: 'withheld' };
}

export function reportingCrosswalk({ checklists, designs }) {
  unique(checklists, 'revision');
  unique(designs);
  return designs.map(d => {
    const matches = checklists.filter(c => c.design === d.design);
    requireThat(matches.length === 1, 'Expected exactly one applicable checklist revision');
    const [c] = matches;
    requireThat(nonempty(c.source) && typeof c.registrationRequired === 'boolean' &&
      typeof c.approvalEvidenceRequired === 'boolean', 'Checklist requirements not documented');
    const status = (required, evidence) => ({ required, reference: nonempty(evidence) ? evidence : null,
      disposition: nonempty(evidence) ? 'reference supplied, unverified' : required ? 'open' : 'not required by supplied checklist' });
    return { id: d.id, revision: c.revision, source: c.source, registration: status(c.registrationRequired, d.registration),
      approval: status(c.approvalEvidenceRequired, d.approval), authorization: 'not assessed' };
  });
}

export function draftSpecification({ revision, expectation, panel, strategies, questions, originalInputs, alternatives, contribution }) {
  unique(strategies);
  unique(questions);
  unique(alternatives);
  const pretreatment = panel.filter(row => row.period === 'pre').length;
  const hasComparison = panel.some(row => row.cohort === 'comparison');
  const strategyReviews = strategies.map(s => {
    const blockers = [];
    if (s.needsPre && !pretreatment) blockers.push('no pretreatment observations');
    if (s.needsComparison && !hasComparison) blockers.push('no comparison group');
    if (s.needsAssignment && !nonempty(s.assignmentRef)) blockers.push('missing assignment metadata');
    return { ...s, blockers, status: blockers.length ? 'open' : 'candidate only' };
  });
  const offered = alternatives.filter(a => a.kind === 'post-only' ? panel.some(row => row.period === 'post')
    : a.kind === 'conceptual-replication' && originalInputs.some(i => !i.available) && a.deviations.length > 0);
  return { revision, expectation: { role: 'hypothesis, not observed finding', text: expectation }, contribution,
    inspectedPanel: { records: panel.length, pretreatment, hasComparison }, originalInputs, strategyReviews,
    questions: questions.map(q => {
      const design = q.kind === 'causal' ? strategyReviews.find(s => s.id === q.design) : offered.find(a => a.id === q.design);
      return { ...q, status: q.kind === 'causal' ? design?.status ?? 'open' : design ? 'feasible for review' : 'open' };
    }), offered, unresolvedQuestions: ['Which feasible scope should be taken forward?', ...new Set(strategyReviews.flatMap(s => s.blockers))],
    confirmation: { status: 'awaiting researcher', selected: null,
      candidates: offered.map(({ id, scope, deviations }) => ({ revision, id, scope, deviations })),
      requestedFields: ['revision', 'selected scope', 'deviations', 'researcher confirmation reference'] } };
}

function dateDay(date) {
  const ms = Date.parse(`${date}T00:00:00Z`);
  requireThat(/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date, 'Expected calendar date');
  return ms / 86400000;
}
export function capacityWorksheet({ target, deadline, sites, funnel }) {
  unique(sites);
  unique(funnel);
  requireThat(Number.isSafeInteger(target) && target > 0, 'Invalid target');
  const cut = dateDay(deadline);
  const scenarios = [false, true].map(delayed => {
    const rows = sites.map(s => {
      requireThat([s.delayDays, s.capacity].every(x => Number.isSafeInteger(x) && x >= 0) &&
        Number.isFinite(s.perDay) && s.perDay >= 0 && nonempty(s.source), 'Invalid site assumption');
      const start = dateDay(s.start) + (delayed ? s.delayDays : 0);
      const end = s.end ? Math.min(cut, dateDay(s.end)) : cut;
      const days = Math.max(0, end - start + 1);
      return { id: s.id, start: new Date(start * 86400000).toISOString().slice(0, 10), days,
        expected: Math.min(s.capacity, days * s.perDay), assumption: s.source };
    });
    const expected = rows.reduce((sum, r) => sum + r.expected, 0);
    return { delayed, expected, shortfall: Math.max(0, target - expected), sites: rows };
  });
  let expected = null;
  const stages = funnel.map((s, i) => {
    requireThat(nonempty(s.source), 'Missing funnel source');
    const before = expected;
    if (!i) {
      requireThat(Number.isSafeInteger(s.count) && s.count >= 0, 'Invalid eligible count');
      expected = s.count;
    } else {
      requireThat(Number.isFinite(s.fraction) && s.fraction >= 0 && s.fraction <= 1, 'Invalid conversion');
      expected *= s.fraction;
    }
    return { id: s.id, expected, source: s.source, fallsBelowTarget: expected < target && (before === null || before >= target) };
  });
  requireThat(stages.length >= 2, 'Expected eligibility and conversion stages');
  return { target, deadline, nominalCapacity: sites.reduce((sum, s) => sum + s.capacity, 0), scenarios, stages,
    failedAssumptions: stages.filter(s => s.fallsBelowTarget).map(s => s.source),
    readiness: expected < target || scenarios.some(s => s.shortfall > 0) ? 'blocked' : 'forecast sufficient for review',
    clearance: 'not assessed' };
}

export function instrumentFieldwork({ cycles, change, analyses, fieldwork }) {
  unique(analyses);
  const [first, second] = cycles;
  requireThat(cycles.length === 2 && first.revision !== second.revision && change.from === first.revision && change.to === second.revision &&
    [change.item, change.requestReference, change.requestedBy, change.approvalOwner].every(nonempty), 'Unlinked cycle change');
  const sources = new Map(fieldwork.accounts.map(a => [a.id, a]));
  unique(fieldwork.accounts);
  requireThat(nonempty(fieldwork.positionality) && fieldwork.conflicts.every(c => c.length === 2 && c[0] !== c[1] &&
    c.every(id => sources.has(id))), 'Unlinked fieldwork exception');
  return { cycles, change: { ...change, boundary: 'record only; accountable owner reviews use of the new revision' },
    pooling: analyses.map(a => ({ id: a.id, canPoolByVersion: !a.items.includes(change.item),
      reason: a.items.includes(change.item) ? 'changed measure has no comparability bridge' : 'not affected by this change' })),
    fieldwork: { positionality: fieldwork.positionality, conflicts: fieldwork.conflicts.map(c => c.map(id => sources.get(id))),
      interviewReview: fieldwork.groups.map(g => ({ ...g, disposition: !nonempty(g.approvalRef) ? 'blocked' : 'reference supplied, verify with owner' })),
      authorization: 'none issued' } };
}

export function observingPlan({ grid, windowMinutes, targets, setupMinutes }) {
  unique(targets);
  const base = { maskRevision: grid.revision, scope: 'offline proposal only' };
  if (!['north-up', 'south-up'].includes(grid.orientation)) return { ...base, decision: 'orientation rejected', proposed: [] };
  requireThat(Number.isInteger(grid.width) && grid.width > 0 && Number.isInteger(grid.height) && grid.height > 0 &&
    [windowMinutes, setupMinutes].every(x => Number.isFinite(x) && x >= 0) && nonempty(grid.revision), 'Invalid planning window or grid');
  const inGrid = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < grid.width && y >= 0 && y < grid.height;
  requireThat(grid.flagged.every(([x, y]) => inGrid(x, y)) && targets.every(t => Number.isSafeInteger(t.exposures) && t.exposures > 0 &&
    [t.minutes, t.overhead].every(x => Number.isFinite(x) && x >= 0) && Number.isFinite(t.priority)), 'Invalid target timing or mask');
  const rows = targets.map(t => {
    const maskY = grid.orientation === 'north-up' ? t.y : grid.height - 1 - t.y;
    return { id: t.id, priority: t.priority, minutes: t.exposures * (t.minutes + t.overhead) + setupMinutes,
      reason: !inGrid(t.x, t.y) || !grid.modes.includes(t.mode) ? 'incompatible row'
        : grid.flagged.some(([x, y]) => t.x === x && maskY === y) ? 'flagged grid cell' : null };
  });
  const requestedMinutes = rows.reduce((sum, r) => sum + r.minutes, 0);
  const proposed = [], deferred = [];
  let used = 0;
  for (const r of [...rows].sort((a, b) => b.priority - a.priority)) {
    if (r.reason || used + r.minutes > windowMinutes) deferred.push({ id: r.id, reason: r.reason ?? 'time budget', maskRevision: grid.revision });
    else { used += r.minutes; proposed.push(r.id); }
  }
  const compatibleMinutes = rows.filter(r => !r.reason).reduce((sum, r) => sum + r.minutes, 0);
  return { ...base, decision: 'proposal', windowMinutes, requestedMinutes, compatibleMinutes,
    overBudget: requestedMinutes > windowMinutes, compatibleOverBudget: compatibleMinutes > windowMinutes, used, rows, proposed, deferred };
}

export function matchingBalance({ plan, exposed, unexposed }) {
  unique([...exposed, ...unexposed]);
  requireThat(exposed.length >= 2 && unexposed.length >= 2 && plan.covariates.includes(plan.matchOn) &&
    Number.isFinite(plan.limit) && plan.limit > 0 && Number.isFinite(plan.caliper) && plan.caliper >= 0 &&
    [...exposed, ...unexposed].every(r => plan.covariates.every(k => Number.isFinite(r[k]))), 'Invalid matching plan or covariates');
  const pool = [...unexposed], pairs = [], matchedT = [], matchedC = [], unmatched = [];
  for (const t of exposed) {
    const distances = pool.map((c, i) => ({ i, distance: Math.abs(t[plan.matchOn] - c[plan.matchOn]), id: c.id }));
    distances.sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : 1));
    const best = distances[0];
    if (!best || best.distance > plan.caliper) { unmatched.push(t.id); continue; }
    const [c] = pool.splice(best.i, 1);
    matchedT.push(t); matchedC.push(c); pairs.push([t.id, c.id]);
  }
  const balance = plan.covariates.map(k => {
    const get = (rows) => rows.map(r => r[k]);
    const before = mean(get(exposed)) - mean(get(unexposed));
    const scale = Math.sqrt((variance(get(exposed)) + variance(get(unexposed))) / 2);
    const after = pairs.length ? mean(get(matchedT)) - mean(get(matchedC)) : null;
    const smd = delta => delta === null ? null : scale > 0 ? delta / scale : delta === 0 ? 0 : null;
    const postSmd = smd(after);
    return { covariate: k, beforeSmd: smd(before), postSmd, rawPostDifference: after,
      status: postSmd === null ? 'not estimable' : Math.abs(postSmd) > plan.limit ? 'imbalanced' : 'within threshold' };
  });
  return { plan, pairs, unmatched, balance, disposition: pairs.length < 2 || unmatched.length || balance.some(b => b.status !== 'within threshold')
    ? 'blocked' : 'balance screen passed only', causalWording: 'withheld' };
}

export function educationMeasurement({ plan, classrooms }) {
  unique(classrooms);
  unique(plan.items);
  const outOfObjective = plan.items.filter(item => !plan.objectives.includes(item.objective)).map(item => item.id);
  const aligned = plan.items.filter(item => !outOfObjective.includes(item.id));
  requireThat(aligned.length > 0 && classrooms.length === 2 && classrooms.every(c => c.students.length > 0 &&
    c.students.every(r => aligned.every(item => Number.isFinite(r[item.id]))) && Number.isInteger(c.delivered) &&
    Number.isInteger(c.planned) && c.planned > 0 && c.delivered >= 0 && c.delivered <= c.planned), 'Invalid toy classroom data');
  const unitError = plan.assignmentUnit !== plan.proposedIndependentUnit;
  const arm = name => {
    const matching = classrooms.filter(c => c.arm === name);
    requireThat(matching.length === 1, 'Expected one classroom per toy arm');
    return mean(matching[0].students.map(r => mean(aligned.map(item => r[item.id]))));
  };
  return { plan, outOfObjective, unitError, outcome: { contrast: arm('new') - arm('reference'), unit: 'classroom',
    interpretation: 'descriptive, one independent classroom per arm', interval: null },
    fidelity: classrooms.map(c => ({ id: c.id, planned: c.planned, delivered: c.delivered, fraction: c.delivered / c.planned })) };
}

export function recognitionPilot({ plan, readout }) {
  unique(plan.variants);
  unique(readout.rows);
  requireThat(plan.variants.length === 2 && plan.variants[0].placement !== plan.variants[1].placement &&
    plan.variants.every(v => Object.keys(v).sort().join(',') === 'id,placement' && nonempty(v.placement)) &&
    [plan.thumbnailRevision, plan.unitLabel, plan.task, plan.revision].every(nonempty) &&
    Number.isSafeInteger(plan.n) && plan.n > 0 && Number.isSafeInteger(plan.minCorrect) && plan.minCorrect > 0 && plan.minCorrect <= plan.n &&
    readout.planRevision === plan.revision && readout.sequence > plan.sequence && readout.rows.every(r =>
      plan.variants.some(v => v.id === r.id) && r.n === plan.n && Number.isSafeInteger(r.correct) && r.correct >= 0 && r.correct <= r.n),
  'Invalid matched pilot plan or readout');
  const passing = readout.rows.filter(r => r.correct >= plan.minCorrect);
  const complete = readout.rows.length === plan.variants.length;
  return { plan, scores: readout.rows, selection: complete && passing.length === 1 ? passing[0].id : null,
    disposition: !complete ? 'open' : passing.length === 1 ? 'retain' : passing.length === 0 ? 'revise both' : 'no unique selection' };
}

export function diaryBurden({ participants, weeks, entries, revision }) {
  requireThat([participants, weeks].every(xs => xs.length > 0 && xs.every(nonempty) && new Set(xs).size === xs.length), 'Invalid diary roster');
  unique(entries);
  requireThat(entries.every(e => participants.includes(e.participant) && weeks.includes(e.week) &&
    Number.isFinite(e.minutes) && e.minutes >= 0), 'Unscheduled diary row or unknown burden');
  const workload = rows => ({ entries: rows.length, minutes: rows.reduce((sum, e) => sum + e.minutes, 0) });
  const coverage = participants.map(participant => ({ participant, weeks: weeks.map(week => {
    const rows = entries.filter(e => e.participant === participant && e.week === week);
    return { week, observedWorkload: rows.length ? workload(rows) : null };
  }) }));
  return { revision, coverage, observedParticipants: coverage.filter(c => c.weeks.some(w => w.observedWorkload !== null)).length,
    plannedParticipants: participants.length, scheduledParticipantWeeks: participants.length * weeks.length,
    observedParticipantWeeks: coverage.flatMap(c => c.weeks).filter(w => w.observedWorkload !== null).length, workload: workload(entries) };
}

export function usabilityPreflight({ prototypes, matchedStimulus, tasks, attempts }) {
  unique(prototypes);
  unique(tasks);
  unique(attempts);
  requireThat(prototypes.length === 2 && tasks.length >= 2 && tasks.every(t => nonempty(t.successCriterion)) &&
    nonempty(matchedStimulus) && attempts.every(a => prototypes.some(p => p.id === a.prototype) && tasks.some(t => t.id === a.task) &&
      typeof a.completed === 'boolean' && (a.help === null || nonempty(a.help))), 'Invalid usability plan or observation');
  const comparisonBlocked = ['polish', 'stimulusRevision'].some(k => prototypes.some(p => !nonempty(p[k])) ||
    prototypes[0][k] !== prototypes[1][k]) || prototypes[0].stimulusRevision !== matchedStimulus;
  return { comparisonBlocked, confounds: [
    ...(prototypes[0].polish !== prototypes[1].polish ? ['unequal polish'] : []),
    ...(prototypes.some(p => p.stimulusRevision !== matchedStimulus) ? ['stimuli not matched to plan'] : []),
  ], requirement: { samePolishApartFromInteraction: true, stimulusRevision: matchedStimulus, sameTasks: tasks },
  observations: attempts.map(a => ({ ...a, unaidedCompletion: a.completed && a.help === null })),
  analysisQueue: attempts.filter(a => a.help !== null).map(a => ({ attempt: a.id, task: a.task, issue: a.help, route: 'moderation and task-friction review' })) };
}

export function reviewStudyDesign(markdown) {
  const { data, payloadSha256 } = readStudyDesign(markdown);
  return { revision: data.revision, payloadSha256, scope: 'fictional offline design review',
    eventTime: Object.fromEntries(Object.entries(data.eventTime).map(([id, panel]) => [id, reviewEventTime(panel)])),
    twoPeriod: Object.fromEntries(Object.entries(data.twoPeriod).map(([id, panel]) => [id, reviewTwoPeriod(panel)])),
    reporting: reportingCrosswalk(data.reporting), specification: draftSpecification(data.specification),
    capacity: capacityWorksheet(data.capacity), fieldwork: instrumentFieldwork(data.fieldwork),
    observing: Object.fromEntries(data.observing.cases.map(({ id, orientation, incompatible, gridRevision, flagged }) => [id, observingPlan({
      ...data.observing, grid: { ...data.observing.grid, revision: gridRevision, orientation, flagged }, targets: data.observing.targets.map(t =>
        t.id === incompatible ? { ...t, mode: 'unsupported-mode' } : t),
    })])), balance: matchingBalance(data.matching),
    education: educationMeasurement(data.education), recognition: recognitionPilot(data.recognition),
    diary: diaryBurden(data.diary), usability: usabilityPreflight(data.usability) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireThat(process.argv.length === 3, 'Usage: node review-offline-study-design.mjs <fixture.md>');
    const markdown = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(process.argv[2]));
    console.log(JSON.stringify(reviewStudyDesign(markdown), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

import { dependencyPlan, digest, reviewReceipts, routeHandoff } from './check-provisional-routing-and-stewardship-handoffs.mjs';
import { analyzeDeliveryGraph, validatePlanningFields } from './delivery-graph-analysis.mjs';
import { replayScreening } from './criterion-linked-screening-replay.mjs';

const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,95}$/i.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const list = (value, max) => Array.isArray(value) && value.length <= max;
const unique = values => new Set(values).size === values.length;
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const digestRecord = record => digest(JSON.stringify(record));

function graph(units) {
  requireThat(list(units, 128) && units.length && units.every(unit => id(unit?.id) && id(unit.outputType) &&
    list(unit.inputs, 128) && unit.inputs.every(edge => id(edge?.from) && id(edge.type) &&
      ['hard', 'advisory'].includes(edge.kind)) && unique(unit.inputs.map(edge => edge.from))) &&
    unique(units.map(unit => unit.id)), 'Expected bounded, uniquely named typed units and edges.');
  const byId = new Map(units.map(unit => [unit.id, unit]));
  const hard = units.map(unit => ({ ...unit, state: 'pending', inputs: unit.inputs.filter(edge => edge.kind === 'hard') }));
  const invalidAdvisory = units.flatMap(unit => unit.inputs.filter(edge => edge.kind === 'advisory' &&
    byId.get(edge.from)?.outputType !== edge.type).map(({ from }) => ({ id: unit.id, problem: 'incompatible-handoff', from })));
  const baseline = dependencyPlan({ units: hard, cap: 128 });
  const errors = [...baseline.errors, ...invalidAdvisory];
  const cycles = errors.filter(error => error.problem === 'cycle').map(error => error.id).sort(cmp);
  const order = [];
  if (!errors.length) {
    const visited = new Set();
    const visit = unit => {
      if (visited.has(unit.id)) return;
      for (const edge of unit.inputs) visit(byHard.get(edge.from));
      visited.add(unit.id);
      order.push(unit.id);
    };
    const byHard = new Map(hard.map(unit => [unit.id, unit]));
    hard.forEach(visit);
  }
  return { hard, errors, cycles, order, eligible: baseline.eligible };
}

export function reviewDependencyPlan(units) {
  const model = graph(units);
  const tasks = new Map(model.hard.map(({ id, durationMinutes, risk, inputs }) => {
    validatePlanningFields({ id, durationMinutes, writePaths: [] });
    requireThat(Number.isSafeInteger(risk) && risk >= 0, 'Expected a nonnegative integer risk score.');
    return [id, { durationMinutes, risk, prerequisites: inputs.map(edge => edge.from), writePaths: [] }];
  }));
  const { criticalPath } = model.errors.length ? { criticalPath: null } : analyzeDeliveryGraph(tasks, model.order,
    { status: 'ready', unknownPrerequisites: [], cycleBlockedTaskIds: [] });
  const advisory = units.flatMap(unit => unit.inputs.filter(edge => edge.kind === 'advisory')
    .map(({ from }) => ({ from, to: unit.id })));
  return { criticalPath, advisory, cycles: model.cycles, errors: model.errors,
    proposed: model.errors.length ? [] : [...model.eligible].sort((a, b) => tasks.get(b).risk - tasks.get(a).risk || cmp(a, b)).slice(0, 2),
    dispatched: false };
}

export function replayRun(units, events) {
  const model = graph(units);
  requireThat(!model.errors.length && list(events, 1024), 'Replay requires a valid acyclic plan and bounded history.');
  const stages = new Map(model.hard.map(unit => {
    const { id: key, revision, author, retry } = unit;
    requireThat(id(revision) && id(author) && Number.isSafeInteger(retry?.maxAttempts) && retry.maxAttempts > 0,
      'Expected exact stage revisions, authors and capped attempts.');
    return [key, { revision, author, cap: retry.maxAttempts, revisions: new Set([revision]),
      deps: unit.inputs.map(edge => edge.from), attempts: 0, latest: null }];
  }));
  function view() {
    const index = new Map();
    for (const key of model.order) {
      const stage = stages.get(key);
      const receipt = stage.latest;
      const blockers = stage.deps.filter(dep => index.get(dep).state !== 'current');
      const stale = Boolean(receipt && (receipt.revision !== stage.revision || stage.deps.some(dep =>
        index.get(dep).state !== 'current' || index.get(dep).receiptId !== receipt.prerequisites[dep])));
      const exhausted = stage.attempts >= stage.cap;
      index.set(key, { id: key, revision: stage.revision, receiptId: receipt?.id ?? null,
        receiptRevision: receipt?.revision ?? null, pins: structuredClone(receipt?.prerequisites ?? {}), stale, blockers,
        attempts: stage.attempts, cap: stage.cap, state: blockers.length ? 'blocked' : stale ? 'stale' :
          receipt?.kind === 'pass' ? 'current' : exhausted ? 'retry-cap' : 'pending' });
    }
    return index;
  }
  const eventIds = new Set();
  const history = events.map(raw => {
    const event = structuredClone(raw);
    const stage = stages.get(event?.unit);
    requireThat(stage && id(event.id) && !eventIds.has(event.id) && id(event.revision), 'Invalid or duplicate event.');
    eventIds.add(event.id);
    if (event.kind === 'revise') {
      requireThat(!stage.revisions.has(event.revision), 'A revision must supersede, not reuse, an earlier revision.');
      stage.revisions.add(event.revision);
      stage.revision = event.revision;
      stage.attempts = 0;
    } else {
      requireThat(['checkpoint', 'provisional', 'pass', 'fail'].includes(event.kind) && event.revision === stage.revision,
        'Expected a review or checkpoint of the current revision.');
      if (event.kind === 'pass' || event.kind === 'fail') {
        const before = view();
        const row = before.get(event.unit);
        requireThat(row.blockers.length === 0 && row.state !== 'current' && stage.attempts < stage.cap,
          'A final attempt needs current prerequisites and capacity.');
        requireThat(event.prerequisites && typeof event.prerequisites === 'object' && !Array.isArray(event.prerequisites) &&
          Object.keys(event.prerequisites).length === stage.deps.length && stage.deps.every(dep =>
            Object.hasOwn(event.prerequisites, dep) && event.prerequisites[dep] === before.get(dep).receiptId),
        'Final attempt must pin each exact prerequisite receipt.');
        requireThat(event.kind !== 'pass' || (id(event.reviewer) && event.reviewer.toLowerCase() !== stage.author.toLowerCase()),
          'Passing receipt must declare a distinct reviewer.');
        stage.attempts++;
        stage.latest = event;
      }
    }
    return { event, after: view().get(event.unit).state };
  });
  const rows = [...view().values()];
  return { history, rows, refresh: rows.filter(row => row.stale && row.attempts < row.cap).map(row => row.id),
    evidence: 'modeled-records-only', dispatched: false };
}

export function routeDesign({ dyads = [], waves = [] }) {
  requireThat(list(dyads, 128) && list(waves, 128) && dyads.every(pair => Array.isArray(pair) &&
    pair.length === 2 && pair.every(id) && pair[0] !== pair[1]) && waves.every(wave => id(wave?.id) &&
    text(wave.employmentDefinition)) && unique(waves.map(wave => wave.id)), 'Expected synthetic dyads and named wave definitions.');
  const members = dyads.flat();
  const repeatedMembers = [...new Set(members.filter((member, i) => members.indexOf(member) < i))].sort(cmp);
  const proposals = [];
  if (repeatedMembers.length) proposals.push('dependence-aware-design');
  if (new Set(waves.map(wave => wave.employmentDefinition.trim())).size > 1) proposals.push('harmonization-review');
  return { repeatedMembers, proposals, pooling: proposals.length ? 'blocked' : 'not-assessed' };
}

export function recommendRoute({ goal, intents, notes }) {
  requireThat(text(goal) && list(intents, 2) && intents.length && unique(intents) &&
    intents.every(intent => ['literature-synthesis', 'eligibility-screening'].includes(intent)), 'Provide explicit research intents.');
  if (notes?.permission !== 'allowed') return { proposal: null, question: null, blocker: 'notes-permission-not-established' };
  const choices = intents.map(intent => intent === 'eligibility-screening' ? 'screening' : 'synthesis');
  return { ...routeHandoff({ goal, choices, prior: notes }), blocker: null };
}

export function reviewSynthesis({ screening, records, synthesisReceipt }) {
  const checked = replayScreening(screening);
  requireThat(list(records, 16) && records.length === checked.reports.length && unique(records.map(row => row?.id)),
    'Provide one review record per screened report.');
  const modeled = checked.reports.map(report => {
    const entry = records.find(row => row.id === report.id);
    const source = screening.reports.find(row => row.id === report.id);
    const sourceRevision = source.fullText?.revision ?? null;
    const { decision } = report.eligibility;
    requireThat(entry && list(entry.judgments, 2) && entry.judgments.length === 2 &&
      entry.judgments.every(row => id(row?.reviewer) && ['include', 'exclude'].includes(row.decision) && text(row.reason) &&
        sourceRevision && row.sourceRevision === sourceRevision && row.protocolRevision === checked.protocolRevision) &&
      unique(entry.judgments.map(row => row.reviewer.toLowerCase())), 'Expected two distinct, revision-matched judgments.');
    const conflict = entry.judgments[0].decision !== entry.judgments[1].decision;
    const pairSha256 = digestRecord([report.id, checked.protocolRevision, sourceRevision, entry.judgments]);
    if (conflict) {
      const adj = entry.adjudication;
      requireThat(id(adj?.reviewer) && entry.judgments.every(row => row.reviewer.toLowerCase() !== adj.reviewer.toLowerCase()) &&
        adj.pairSha256 === pairSha256 && adj.decision === decision && text(adj.reason), 'Missing or stale adjudication.');
    } else {
      requireThat(entry.adjudication == null && decision === entry.judgments[0].decision, 'Single agreed outcome must match screening.');
    }
    const decisionSha256 = digestRecord([pairSha256, entry.adjudication ?? null, decision]);
    const appraisal = entry.appraisal;
    if (decision === 'include') {
      requireThat(id(entry.cohort) && id(appraisal?.id) && text(appraisal.finding), 'Included records need cohort and appraisal.');
    } else {
      requireThat(entry.cohort == null && appraisal == null, 'Excluded records cannot supply synthesis inputs.');
    }
    return { id: report.id, sourceRevision, decision, decisionSha256, pairSha256,
      judgments: structuredClone(entry.judgments), adjudication: structuredClone(entry.adjudication ?? null),
      appraisal: !appraisal ? null : { ...structuredClone(appraisal), state: appraisal.sourceRevision === sourceRevision &&
        appraisal.decisionSha256 === decisionSha256 ? 'current' : 'stale' }, cohort: entry.cohort ?? null };
  });
  const byCohort = new Map();
  for (const row of modeled.filter(row => row.decision === 'include')) {
    if (!byCohort.has(row.cohort)) byCohort.set(row.cohort, []);
    byCohort.get(row.cohort).push(row.id);
  }
  const overlap = [...byCohort].filter(([, ids]) => ids.length > 1).map(([cohort, reportIds]) => ({ cohort, reportIds }));
  const artifacts = { screening: JSON.stringify(checked), resolution: JSON.stringify(modeled) };
  const pins = Object.fromEntries(Object.entries(artifacts).map(([key, value]) => [key, digest(value)]));
  const appraisalStale = modeled.some(row => row.appraisal?.state === 'stale');
  const retained = synthesisReceipt && Object.keys(synthesisReceipt.pins ?? {}).length === Object.keys(pins).length &&
    reviewReceipts([synthesisReceipt], artifacts)[0].disposition === 'retain';
  return { modeled, overlap, pooling: overlap.length ? 'do-not-pool: overlapping cohorts' : 'not-assessed', pins,
    synthesis: synthesisReceipt ? retained && !appraisalStale ? 'current-in-fixture' : 'reopen' : 'not-reviewed' };
}

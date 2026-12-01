import { preflight, resourceReceipt } from './check-computational-pilot-preflight-and-budget.mjs';
import { rankChanges } from './check-pilot-change-and-interface-replays.mjs';

const id = x => typeof x === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const count = x => Number.isSafeInteger(x) && x >= 0;
const need = (condition, message) => { if (!condition) throw new TypeError(message); };
function unique(values) { return values.length === new Set(values).size; }
function index(rows, key = 'id') {
  need(Array.isArray(rows) && rows.every(r => id(r?.[key])) && unique(rows.map(r => r[key])), 'Expected distinct fixture identifiers.');
  return new Map(rows.map(r => [r[key], r]));
}
const sameTask = (a, b) => a.task === b.task && a.hypothesis === b.hypothesis;

export function ideaLedger({ candidates, pilots, critiques }) {
  const byId = index(candidates);
  index(pilots);
  index(critiques);
  need(candidates.every(c => [c.task, c.hypothesis, c.revision, c.protocol, c.source, c.nextTest].every(id) &&
    count(c.priorScore) && ['available-in-record', 'unavailable-in-record', 'unknown'].includes(c.input?.status) &&
    id(c.input.source) && id(c.nearest?.source) && ['near-duplicate', 'distinguished', 'unresolved'].includes(c.nearest.finding) &&
    (c.revises == null || (byId.has(c.revises) && c.revises !== c.id && c.revision !== byId.get(c.revises).revision))), 'Invalid shortlist evidence.');
  need([...pilots, ...critiques].every(r => byId.has(r.candidate) &&
    [r.task, r.hypothesis, r.revision, r.source].every(id)), 'Unlinked pilot or critique.');
  need(pilots.every(p => id(p.protocol) && ['skipped', 'underpowered-null', 'adequate-negative', 'adequate-positive'].includes(p.outcome) &&
    (p.deviation === null || id(p.deviation))) && critiques.every(c => id(c.reviewer) &&
    ['supports', 'objects'].includes(c.finding)), 'Invalid pilot or critique record.');
  const rows = candidates.map(candidate => {
    const { id: candidateId, revises, priorScore } = candidate;
    const parent = byId.get(revises);
    const taskChanged = !!parent && !sameTask(parent, candidate);
    const ownPilots = pilots.filter(p => p.candidate === candidateId);
    const current = r => sameTask(r, candidate) && r.revision === candidate.revision;
    const comparable = ownPilots.filter(p => current(p) && p.protocol === candidate.protocol && p.deviation === null);
    const negative = comparable.some(p => p.outcome === 'adequate-negative');
    const positive = comparable.some(p => p.outcome === 'adequate-positive');
    const ownCritiques = critiques.filter(c => c.candidate === candidateId);
    const currentCritiques = ownCritiques.filter(current);
    const conflictingCritique = currentCritiques.some(c => c.finding === 'objects') &&
      currentCritiques.some(c => c.finding === 'supports');
    const findings = [
      candidate.nearest.finding === 'near-duplicate' && 'novelty-objection',
      candidate.input.status !== 'available-in-record' && (candidate.input.status === 'unavailable-in-record' ? 'objective-exclusion' : 'input-unknown'),
      negative && 'informative-negative',
      taskChanged && 'changed-core-task',
      ownPilots.some(p => p.deviation !== null) && 'protocol-deviation',
      conflictingCritique && 'conflicting-critique',
    ].filter(Boolean);
    const verified = positive && !negative && findings.every(f => f === 'changed-core-task') &&
      candidate.nearest.finding === 'distinguished' && !currentCritiques.some(c => c.finding === 'objects');
    return { candidate, findings, taskChanged, verified, score: priorScore - Number(negative),
      disposition: findings.find(f => ['objective-exclusion', 'input-unknown', 'novelty-objection', 'informative-negative'].includes(f)) ??
        (verified ? 'verified-in-fixture' : 'conditional'),
      needsNewTest: taskChanged && !comparable.some(p => /^adequate-/.test(p.outcome)),
      inheritedContext: parent ? { candidate: parent.id, pilots: pilots.filter(p => p.candidate === parent.id),
        critiques: critiques.filter(c => c.candidate === parent.id) } : null,
      pilots: ownPilots.map(p => ({ ...p, comparable: comparable.includes(p) })), critiques: ownCritiques };
  });
  const ranked = [...rows].sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  const eligible = ranked.filter(r => ['verified-in-fixture', 'conditional'].includes(r.disposition));
  const leaders = eligible.filter(r => r.score === eligible[0]?.score);
  return { ranked, verifiedRank: ranked.filter(r => r.verified).map(r => r.candidate.id),
    handoff: { disposition: leaders.length === 1 && leaders[0].verified ? 'fixture-preference' : 'conditional',
      selected: leaders.length === 1 && leaders[0].verified ? leaders[0].candidate.id : null,
      options: leaders.map(r => ({ id: r.candidate.id, nextTest: r.candidate.nextTest })) }, authority: 'open' };
}

export function practiceGate({ proposal, runs, holdouts }) {
  index([...runs, ...holdouts]);
  const { revision, stratum, widerStrata, minSize, rollback } = proposal;
  need([revision, stratum, rollback].every(id) && Array.isArray(widerStrata) && widerStrata.length > 0 &&
    widerStrata.every(id) && unique([stratum, ...widerStrata]) && count(minSize) && minSize > 0, 'Invalid bounded trial plan.');
  need([...runs, ...holdouts].every(r => [r.revision, r.stratum, r.batch, r.source].every(id) && count(r.n) && r.n > 0 &&
    [r.beforeOmissions, r.afterOmissions].every(x => count(x) && x <= r.n) &&
    [r.beforeMinutes, r.afterMinutes].every(x => Number.isFinite(x) && x > 0)), 'Invalid practice outcome.');
  const assess = r => ({ ...r, speedGain: r.afterMinutes < r.beforeMinutes, deterioration: r.afterOmissions > r.beforeOmissions });
  const observed = runs.map(assess);
  const passing = observed.filter(r => r.revision === revision && r.stratum === stratum && r.speedGain && !r.deterioration && r.n >= minSize);
  const targetDeterioration = observed.some(r => r.revision === revision && r.stratum === stratum && r.deterioration);
  const bounded = !targetDeterioration && new Set(passing.map(r => r.batch)).size >= 2;
  const outOfScope = observed.filter(r => r.revision !== revision || r.stratum !== stratum);
  const analyzedHoldouts = holdouts.map(r => ({ ...assess(r), independentBatch: !runs.some(run => run.batch === r.batch) &&
    holdouts.filter(other => other.batch === r.batch).length === 1 }));
  const holdoutRequired = [stratum, ...widerStrata].filter(s => {
    const rows = analyzedHoldouts.filter(r => r.revision === revision && r.stratum === s);
    return !rows.some(r => r.independentBatch && r.n >= minSize && r.speedGain && !r.deterioration) || rows.some(r => r.deterioration);
  });
  return { observed, outOfScope, holdouts: analyzedHoldouts, holdoutRequired,
    counterexamples: observed.filter(r => r.deterioration || !r.speedGain).map(r => r.id),
    applicability: bounded ? { revision, stratum, rollback } : null,
    disposition: !bounded ? 'hold' : holdoutRequired.length ? 'bounded-trial-only' : 'eligible-for-wider-review', authority: 'open' };
}

export function starterValue({ claim, ledger, traces }) {
  index(traces);
  need([claim?.id, claim?.revision, ledger?.id].every(id), 'Expected pinned starter artifacts.');
  return { hostInvocation: 'not assessed', humanOutcome: 'open', traces: traces.map(t => {
    const reached = claim.status === 'verified-in-fixture' && ledger.claim === claim.id && ledger.revision === claim.revision &&
      t.installed === true && t.claim === claim.id && t.revision === claim.revision && t.ledger === ledger.id;
    need(reached || text(t.blocker), 'Supply the exact recorded blocker for an incomplete trace.');
    return { id: t.id, reached, blocker: reached ? null : t.blocker };
  }) };
}

export function redactedReadiness({ required, optional = [], supplied, rotationReported }) {
  // Only inspect key names in the supplied record, not process.env or any value.
  const keys = Object.keys(supplied);
  const valid = x => /^[A-Z][A-Z0-9_]{0,63}$/.test(x);
  const declared = [...required, ...optional];
  need([...keys, ...declared].every(k => typeof k === 'string' && valid(k)) && unique(declared) &&
    typeof rotationReported === 'boolean', 'Invalid key-only fixture declarations.');
  return { absent: required.filter(k => !keys.includes(k)).sort(), undeclared: keys.filter(k => !declared.includes(k)).sort(),
    rotation: rotationReported ? 'reported-unverified' : 'not-reported', disclosure: 'open' };
}

export function hardwareReceipt({ schematic, board, exportRecord }) {
  const expected = index(schematic.entries, 'terminal');
  const actual = index(board.entries, 'terminal');
  need([schematic, board, exportRecord].every(r => [r.revision, r.source].every(id)) &&
    [exportRecord.schematicRevision, exportRecord.boardRevision].every(id) &&
    [...expected.values(), ...actual.values()].every(r => id(r.net)), 'Invalid toy connectivity inventory.');
  const mismatches = [...new Set([...expected.keys(), ...actual.keys()])].flatMap(terminal => {
    const a = expected.get(terminal)?.net ?? null, b = actual.get(terminal)?.net ?? null;
    return a === b ? [] : [{ terminal, schematic: a, board: b }];
  });
  const staleExport = exportRecord.boardRevision !== board.revision || exportRecord.schematicRevision !== schematic.revision;
  return { schematic: schematic.revision, board: board.revision, exportRecord, sources: [schematic.source, board.source], mismatches, staleExport,
    disposition: mismatches.length || staleExport || !expected.size ? 'withhold-readiness' : 'inventory-consistent-only', nativeVerification: 'open' };
}

export function accessibilityReceipt({ baseline, revised, tasks, modes, sessions, issues }) {
  const taskIds = index(tasks), modeIds = index(modes), issueIds = index(issues);
  index(sessions);
  need(id(baseline) && id(revised) && baseline !== revised && taskIds.size && modeIds.size && issues.every(i =>
    taskIds.has(i.task) && id(i.source) && count(i.impact) && (i.changedOn === null || i.changedOn === revised)), 'Invalid fixture coverage plan.');
  const attempts = sessions.flatMap(s => {
    need([baseline, revised].includes(s.build) && id(s.consentRef) && modeIds.has(s.mode) && Array.isArray(s.accommodations) &&
      s.accommodations.every(id) && Array.isArray(s.attempts) && unique(s.attempts.map(a => a.task)), 'Invalid fictional session metadata.');
    return s.attempts.map(a => {
      need(taskIds.has(a.task) && ['pass', 'blocked'].includes(a.status) && id(a.source) &&
        (a.issue === null ? a.status === 'pass' : issueIds.get(a.issue)?.task === a.task) &&
        (s.build === baseline || issues.some(i => i.task === a.task && i.changedOn === revised)), 'Out-of-plan fixture attempt.');
      return { ...a, session: s.id, mode: s.mode, build: s.build };
    });
  });
  const matrix = [baseline, revised].flatMap(build => tasks.flatMap(({ id: task }) => modes.map(({ id: mode }) => {
    const rows = attempts.filter(a => a.build === build && a.task === task && a.mode === mode);
    return { build, task, mode, status: rows.some(a => a.status === 'blocked') ? 'blocked' : rows.length ? 'pass' : 'untested',
      sources: rows.map(r => r.source) };
  })));
  const ranked = rankChanges({ impact: 10, recurrence: 1 }, issues.map(issue => {
    const prior = attempts.filter(a => a.build === baseline && a.issue === issue.id);
    const requiredModes = [...new Set(prior.map(a => a.mode))];
    const retests = matrix.filter(r => r.build === revised && r.task === issue.task && requiredModes.includes(r.mode));
    const fixturePass = issue.changedOn === revised && requiredModes.length > 0 &&
      retests.every(r => r.status === 'pass') && !attempts.some(a => a.build === revised && a.issue === issue.id);
    return { ...issue, recurrence: prior.length, requiredModes, retests,
      fixtureDisposition: fixturePass ? 'retest-passed-in-fixture' : 'open', observedDisposition: 'open' };
  }));
  return { matrix, issues: ranked, sessions: sessions.map(({ id, build, mode, consentRef, accommodations }) =>
    ({ id, build, mode, consentRef, accommodations })), scope: 'synthetic records only', humanOrBrowserVerification: 'open' };
}

export function reviewPilotReadiness(packet) {
  const { execution, resources } = packet;
  const manifestBytes = JSON.stringify(execution.manifest);
  index(execution.attempts);
  return { ideas: ideaLedger(packet.ideas),
    adoption: practiceGate(packet.adoption), starter: starterValue(packet.starter),
    environment: redactedReadiness(packet.environment),
    resources: resourceReceipt(resources.allocation, resources.requirements),
    execution: execution.attempts.map(({ id, observed }) => ({ id, ...preflight(manifestBytes, observed) })),
    hardware: hardwareReceipt(packet.hardware), accessibility: accessibilityReceipt(packet.accessibility) };
}

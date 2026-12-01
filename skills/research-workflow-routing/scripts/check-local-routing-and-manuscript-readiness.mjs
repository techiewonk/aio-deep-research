import { dependencyPlan, digest, reviewReceipts } from './check-provisional-routing-and-stewardship-handoffs.mjs';

const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const record = (kind, fields) => ({ schemaVersion: 1, kind, evidenceMode: 'modeled-local', ...fields });

// Arrays of review events are oldest-first. A newer failed or mismatched review never falls back to an older pass.
export function localReadiness({ units, decisions = [], checkpoints = [], observations = [], providers = [] }) {
  const index = new Map(units.map(unit => [unit.id, unit]));
  if (units.length > 128 || index.size !== units.length || units.some(unit => !text(unit.id) ||
      !['complete', 'blocked', 'active', 'pending'].includes(unit.state) ||
      !Array.isArray(unit.after) || unit.after.some(id => !index.has(id)))) throw new Error('Invalid readiness graph.');
  const rows = new Map(), visiting = new Set();
  function visit(id) {
    if (rows.has(id)) return rows.get(id);
    if (visiting.has(id)) throw new Error('Cyclic readiness graph.');
    visiting.add(id);
    const unit = index.get(id);
    const { completion, reviews = [], bytes, blocker } = unit;
    const latest = reviews.at(-1);
    const waitingOn = unit.after.map(visit).filter(row => row.state !== 'verified');
    const reasons = waitingOn.map(row => ({ code: 'predecessor-not-verified', id: row.id, state: row.state }));
    if (unit.state === 'blocked') reasons.push({ code: 'explicit-blocker', detail: blocker ?? 'unspecified' });
    if (unit.state === 'active') reasons.push({ code: 'active-without-verified-completion' });
    if (unit.state === 'complete') {
      const current = typeof bytes === 'string' || Buffer.isBuffer(bytes) ? digest(bytes) : null;
      if (!current || completion?.inputSha256 !== current || !text(completion.locator)) reasons.push({ code: 'completion-not-current' });
      if (!latest || !text(latest.id) || !text(latest.locator)) reasons.push({ code: 'latest-review-missing' });
      else {
        if (!current || latest.inputSha256 !== current) reasons.push({ code: 'latest-review-revision-mismatch' });
        if (latest.id !== completion?.reviewId) reasons.push({ code: 'completion-does-not-bind-latest-review' });
        if (latest.outcome !== 'pass') reasons.push({ code: 'latest-review-not-passing' });
      }
    }
    const state = unit.state === 'complete' ? (reasons.length ? 'stale-completion' : 'verified')
      : waitingOn.length || unit.state === 'blocked' ? 'blocked' : unit.state === 'active' ? 'active-unverified' : 'eligible';
    const row = { id, state, reasons, evidence: { completion: completion?.locator ?? null, latestReview: latest?.locator ?? null } };
    visiting.delete(id);
    rows.set(id, row);
    return row;
  }
  const items = units.map(({ id }) => visit(id));
  return record('research-readiness-rollup', { items, next: items.find(row => row.state === 'eligible')?.id ?? null,
    context: { durable: decisions, checkpoints: checkpoints.map(({ bytes, inputSha256, locator }) => ({ locator,
      state: (typeof bytes === 'string' || Buffer.isBuffer(bytes)) && digest(bytes) === inputSha256 ? 'current-record' : 'stale' })),
    unsaved: observations }, providers: providers.map(({ id, configured }) => ({ id, configured, reachability: 'unknown' })) });
}

// The candidate is a single continuing paper keyed by ID, not title. Input roles are fixed for this replay.
const checks = {
  'pre-bibliography': { inputs: ['bibliography'] },
  'pre-data': { inputs: ['data', 'sourceTable'] },
  'table-claims': { inputs: ['tableSection', 'data', 'sourceTable'] },
  'independent-claims': { inputs: ['independentSection'] },
  'figure': { inputs: ['figure', 'data'] },
  'build': { inputs: ['draft', 'bibliography'], after: ['table-claims', 'independent-claims', 'figure'] },
  'final-citations': { inputs: ['draft', 'bibliography', 'data', 'sourceTable', 'tableSection', 'independentSection', 'figure'] },
  'final-data': { inputs: ['draft', 'bibliography', 'data', 'sourceTable', 'tableSection', 'independentSection', 'figure'] },
  'final-review': { inputs: [], after: ['build', 'final-citations', 'final-data'] },
};

export function manuscriptIntegrity({ paperId, artifacts, receipts }) {
  if (!text(paperId)) throw new Error('A paper ID is required.');
  const history = [], rejected = [], latest = new Map();
  for (const receipt of receipts) {
    if (receipt.paperId !== paperId || !Object.hasOwn(checks, receipt.check)) {
      rejected.push({ locator: receipt.locator, reason: receipt.paperId !== paperId ? 'different-paper' : 'unknown-check' });
      continue;
    }
    history.push(receipt);
    latest.set(receipt.check, receipt);
  }
  const byCheck = new Map();
  for (const [check, { inputs, after = [] }] of Object.entries(checks)) {
    const roles = [...new Set([...inputs, ...after.flatMap(dep => byCheck.get(dep).roles)])];
    const receipt = latest.get(check);
    const missing = roles.filter(role => !Object.hasOwn(artifacts, role) ||
      !(typeof artifacts[role] === 'string' || Buffer.isBuffer(artifacts[role])));
    const waitingOn = after.filter(dep => byCheck.get(dep).state !== 'current-record');
    const pins = receipt?.pins ?? {};
    const pinSet = Object.keys(pins).length === roles.length && roles.every(role => Object.hasOwn(pins, role));
    const current = receipt && text(receipt.locator) && !missing.length && pinSet
      ? reviewReceipts([receipt], artifacts)[0].disposition : 'reopen';
    const state = !receipt ? 'missing-receipt' : current === 'reopen' ? 'stale'
      : current === 'open' ? 'open-finding' : waitingOn.length ? 'blocked' : 'current-record';
    byCheck.set(check, { check, roles, state, missing, waitingOn, evidence: receipt?.locator ?? null });
  }
  const pre = ['pre-bibliography', 'pre-data'].filter(check => byCheck.get(check).state !== 'current-record');
  return record('paper-integrity-routing', { paperId, history, rejected, checks: [...byCheck.values()],
    preReview: { state: pre.length ? 'hold' : 'recorded-checks-current', waitingOn: pre },
    final: { state: byCheck.get('final-review').state === 'current-record' ? 'recorded-checks-current' : 'hold' } });
}

// This checks authored branch outcomes; it never starts workers or infers that any external run occurred.
export function branchCoverage({ cap, units, questions }) {
  const proposed = dependencyPlan({ cap, units: units.map(unit => ['recorded', 'timeout'].includes(unit.state)
    ? { ...unit, state: 'pending' } : unit) });
  const replay = dependencyPlan({ cap, units });
  const states = new Map(replay.rows.map(row => [row.id, row.state]));
  if (questions.some(({ question, requires }) => !text(question) || !Array.isArray(requires) ||
      !requires.length || requires.some(id => !states.has(id)))) throw new Error('Questions must name known branch prerequisites.');
  const errors = [...proposed.errors, ...replay.errors];
  const attempted = units.filter(unit => ['recorded', 'timeout'].includes(unit.state));
  for (const unit of attempted) {
    if (!proposed.proposed.includes(unit.id)) errors.push({ id: unit.id, problem: 'outcome-outside-proposed-wave' });
  }
  const synthesisInputs = errors.length ? [] : replay.synthesisInputs;
  const eligibleEvidence = new Set(synthesisInputs.map(({ id }) => id));
  return record('bounded-branch-coverage', { cap, proposedSlots: proposed.proposed, coverage: replay.rows, errors, synthesisInputs,
    questions: questions.map(({ question, requires }) => {
      const missing = requires.filter(id => !eligibleEvidence.has(id));
      return { question, missing, state: missing.length ? 'pending' : 'evidence-available' };
    }) });
}

const catalog = {
  'figure-audit': ['figure', 'results'],
  'study-screening': ['protocol'],
  'evidence-synthesis': ['extraction'],
  'instrument-design': ['studyBrief'],
  'qualitative-analysis': ['notes'],
  'revision-verification': ['table', 'results'],
  'claim-audit': ['table', 'results', 'claim'],
};
const intents = [
  [/\b(?:revised figure|figure audit)\b/u, ['figure-audit']],
  [/\b(?:screen(?:ing)?|eligibility)\b/u, ['study-screening']],
  [/\b(?:synthesi[sz]e|synthesis|writ(?:e|ing))\b/u, ['evidence-synthesis']],
  [/\b(?:plan (?:an? )?interviews?|interview planning|interview guide)\b/u, ['instrument-design']],
  [/\b(?:analy[sz]e (?:the )?(?:interview )?notes|interview findings|coded notes)\b/u, ['qualitative-analysis']],
  [/\b(?:revised table|check (?:the )?table against results)\b/u, ['revision-verification', 'claim-audit']],
];
const exact = pin => text(pin?.locator) && sha(pin?.sha256);

export function recommendRoute({ goal, target, evidence = {}, notesPermission, findings = [] }) {
  const normalized = String(goal ?? '').toLowerCase();
  const matches = intents.filter(([pattern]) => pattern.test(normalized));
  const candidates = [...new Set(matches.flatMap(([, names]) => names))].map(name => {
    const requirements = catalog[name].map(role => ({ role, pin: exact(evidence[role]) ? evidence[role] : null }));
    const blockers = requirements.filter(({ pin }) => !pin).map(({ role }) => `missing-exact-${role}`);
    if (name === 'qualitative-analysis' && (notesPermission?.decision !== 'recorded-allowed' ||
        !text(notesPermission.locator) || !exact(evidence.notes) || notesPermission.inputSha256 !== evidence.notes.sha256 ||
        notesPermission.targetId !== target?.id)) blockers.push('notes-permission-unconfirmed');
    return { skill: `research-${name}`, requirements, blockers };
  });
  const outcome = (state, proposal = null, question = null, handoff = null) => record('read-only-research-recommendation', {
    state, proposal, question, handoff, candidates, dispatched: false,
  });
  if (matches.length > 1) return outcome('clarify', null, 'Which research objective should be considered first?');
  if (!matches.length) return /\b(?:review|fix|check)\b/u.test(normalized)
    ? outcome('clarify', null, 'Which artifact and research check do you mean?') : outcome('no-fit');
  if (target?.confirmed !== true || !text(target.id)) return outcome('missing-context', null, 'What is the confirmed research target?');
  const chosen = candidates.find(candidate => !candidate.blockers.length);
  if (!chosen) return outcome('blocked');
  if (chosen.skill !== 'research-qualitative-analysis') return outcome('recommend', chosen.skill);
  const linked = findings.filter(item => ['finding', 'negative-case'].includes(item.kind) &&
    text(item.summary) && text(item.locator) && item.inputSha256 === evidence.notes.sha256);
  return outcome('recommend', chosen.skill, null, { notes: evidence.notes, findings: linked,
    pending: ['finding', 'negative-case'].filter(kind => !linked.some(item => item.kind === kind)) });
}

// Bounded synthetic checks; no allocator stress or benchmark runtime.
function makeSequence(seed, early, length) {
  let x = seed;
  return Uint8Array.from({ length }, (_, i) => {
    if (i === 0) return early;
    if (i === length - 1) return 6;
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return x >>> 30;
  });
}

function runSequence(tokens, mode, budget) {
  const split = tokens.length / 2;
  // One byte per staged token and one byte of state. This is a toy workspace budget,
  // not an estimate of Node process memory; the immutable input is excluded.
  const requiredBytes = (mode === 'full' ? tokens.length : split) + 1;
  if (requiredBytes > budget) return { status: 'out-of-memory', requiredBytes, budget, recall: null, tokenSteps: 0 };
  let state = 0;
  let output = null;
  let tokenSteps = 0;
  const consume = source => {
    const staged = source.slice();
    for (const token of staged) {
      tokenSteps++;
      if (token === 4 || token === 5) state = token;
      if (token === 6) output = state || null;
    }
  };
  if (mode === 'full') consume(tokens);
  else {
    consume(tokens.subarray(0, split));
    if (mode === 'reset') state = 0;
    consume(tokens.subarray(split));
  }
  return { status: 'ok', requiredBytes, budget, output, recall: output === tokens[0], tokenSteps };
}

export function checkSequence() {
  const rows = [];
  for (const length of [4096, 8192]) for (const early of [4, 5]) {
    const tokens = makeSequence(17, early, length);
    for (const mode of ['full', 'carried', 'reset']) {
      rows.push({ length, early, mode, ...runSequence(tokens, mode, 4097) });
    }
  }
  return rows;
}

export function planAblations({ baseline, candidates, cap, frozenControls, bRequiresA = false }) {
  const seen = new Set();
  let attempts = 0;
  const valid = ({ a, b }) => !bRequiresA || !b || a;
  const configKey = ({ a, b }) => `${Number(a)}${Number(b)}`;
  return [...candidates].sort((a, b) => a.rank - b.rank).map(({ id, arm, claim, controls }) => {
    const key = [configKey(baseline), configKey(arm)].join('->');
    const changedControls = Object.keys(frozenControls).filter(k => !Object.hasOwn(controls, k) || controls[k] !== frozenControls[k]);
    let decision;
    if (!valid(baseline) || !valid(arm)) decision = 'invalid-dependency';
    else if (changedControls.length) decision = 'unfrozen-control';
    else if (configKey(baseline) === configKey(arm)) decision = 'no-change';
    else if (seen.has(key)) decision = 'duplicate';
    else {
      seen.add(key);
      decision = attempts < cap ? 'selected' : 'over-cap';
      if (decision === 'selected') attempts++;
    }
    return { id, key, decision, claim, frozenControls: { ...frozenControls }, changedControls,
      counterfactualAvailable: decision === 'selected', estimate: null };
  });
}

// The independent answer oracle uses frozen expected values, not the measured work or a declared pass flag.
export function trialLedger(requiredSplit, expectedAnswers, trials) {
  const rows = trials.map(trial => {
    const splitMatches = trial.split === requiredSplit;
    const oraclePasses = trial.answers.length === expectedAnswers.length &&
      expectedAnswers.every((answer, i) => answer === trial.answers[i]);
    const failures = [];
    if (!splitMatches) failures.push('split-mismatch');
    if (!oraclePasses) failures.push('oracle-failure');
    return { ...trial, splitMatches, oraclePasses, failures };
  });
  const included = rows.filter(row => row.failures.length === 0);
  return { rows, includedIds: included.map(row => row.id), meanWorkUnits: included.length ?
    included.reduce((sum, row) => sum + row.workUnits, 0) / included.length : null };
}

// Deliberately flawed toy scoring rules. Only the first token is task relevant.
export function auditToyScores() {
  const canonical = ['square'];
  const decorated = [...canonical, 'decoration'];
  const construct = tokens => Number(tokens[0] === 'square');
  const v1 = tokens => construct(tokens) + Number(tokens.includes('decoration'));
  const v2 = tokens => 2 * construct(tokens);
  const score = (ruleId, tokens) => ({ ruleId, construct: construct(tokens),
    score: (ruleId === 'v1' ? v1 : v2)(tokens) });
  const base = score('v1', canonical);
  const insertion = score('v1', decorated);
  const revision = score('v2', canonical);
  const candidateDelta = (left, right) => left.ruleId === right.ruleId ? right.score - left.score : null;
  const insertionDelta = candidateDelta(base, insertion);
  return { base, insertion, revision, insertionDelta,
    metricArtifact: base.construct === insertion.construct && insertionDelta > 0,
    protocolDrift: base.ruleId !== revision.ruleId,
    matchedRevisionDelta: candidateDelta(base, revision) };
}

// Inspecting holdout before selection cannot be undone by a later score or spare budget.
export function replayRounds(events, cap) {
  const inspected = new Set();
  const rows = [];
  for (const event of events) {
    if (event.kind === 'inspect') {
      inspected.add(event.split);
      continue;
    }
    const contaminated = inspected.has(event.split);
    const used = rows.length + 1;
    rows.push({ ...event, used, withinCap: used <= cap, status: contaminated ? 'nonconfirmatory' : 'untouched' });
  }
  return { rows, used: rows.length, remaining: Math.max(0, cap - rows.length),
    overCap: Math.max(0, rows.length - cap),
    untouched: rows.filter(row => row.status === 'untouched' && row.withinCap).map(row => row.id),
    nonconfirmatory: rows.filter(row => row.status === 'nonconfirmatory').map(row => row.id) };
}

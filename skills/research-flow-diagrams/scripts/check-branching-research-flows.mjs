import { createHash } from 'node:crypto';

const sha = value => createHash('sha256').update(value).digest('hex');
const pin = value => sha(JSON.stringify(value));
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(value);
const label = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ,./():_-]{0,39}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const key = (...items) => JSON.stringify(items);

export function armFlow(ledger) {
  const { schemaVersion, received, arms, widthMm } = ledger;
  if (schemaVersion !== 1 || !count(received) || !list(arms, 2, 4) ||
      !Number.isFinite(widthMm) || widthMm < 80 || widthMm > 210) throw new Error('Invalid arm ledger or print width');
  const names = new Set();
  const reconciled = arms.map(arm => {
    const { name, assigned, lost, continued } = arm ?? {};
    if (!id(name) || names.has(name) || ![assigned, lost, continued].every(count) ||
        lost > assigned || assigned - lost !== continued) throw new Error('Arm counts do not reconcile');
    names.add(name);
    return { name, assigned, lost, continued };
  });
  let unallocated = received;
  for (const { assigned } of reconciled) {
    if (assigned > unallocated) throw new Error('Allocation does not reconcile');
    unallocated -= assigned;
  }
  if (unallocated !== 0) throw new Error('Allocation does not reconcile');

  // Fixed-size cell boxes. This is a conservative layout preflight, not a render observation.
  const cell = widthMm / reconciled.length;
  const fontMm = 3.2; // about 9.1 pt at the declared physical dimensions
  const columns = reconciled.map(({ name, assigned, lost, continued }) =>
    [name, `Assigned: ${assigned}`, `Lost: ${lost}`, `Continued: ${continued}`]);
  const root = `Received: ${received}`;
  const fits = (text, width) => text.length * fontMm + 4 <= width;
  if (!fits(root, widthMm) || columns.some(rows => rows.some(text => !fits(text, cell - 2)))) {
    throw new Error('Labels exceed the intended-size layout budget');
  }
  const digest = pin(ledger);
  const text = (x, y, value) => `<text x="${x}" y="${y}">${value}</text>`;
  const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#000" stroke-width="0.3"/>`;
  const center = widthMm / 2;
  const branches = columns.map((rows, index) => {
    const x = cell * (index + 0.5);
    return `<path d="M ${center} 11 V 16 H ${x} V 22" fill="none" stroke="#000" stroke-width="0.4"/>` +
      box(cell * index + 1, 22, cell - 2, 32) + rows.map((value, row) => text(x, 28 + row * 7, value)).join('');
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="56mm" viewBox="0 0 ${widthMm} 56" role="img" aria-label="Study allocation and follow-up by arm">` +
    `<!-- Ledger SHA-256: ${digest} --><rect width="${widthMm}" height="56" fill="#fff"/>` +
    `<g fill="#000" font-family="monospace" font-size="${fontMm}" text-anchor="middle">` +
    box(1, 1, widthMm - 2, 10) + text(center, 8, root) + branches.join('') + '</g></svg>\n';
  return { received, arms: reconciled, svg, svgSha256: sha(svg), preflight: { widthMm, heightMm: 56, fontMm }, observationStatus: 'not-tested' };
}

function walk(start, next) {
  const seen = new Set(start);
  const pending = [...start];
  while (pending.length) {
    for (const target of next.get(pending.pop()) ?? []) {
      if (!seen.has(target)) { seen.add(target); pending.push(target); }
    }
  }
  return seen;
}

export function procedureFlow({ reviewedText, reviewedSha256, graph }) {
  if (typeof reviewedText !== 'string' || reviewedText.length > 24000 || sha(reviewedText) !== reviewedSha256) {
    throw new Error('Reviewed procedure revision mismatch');
  }
  const source = JSON.parse(reviewedText);
  const { entry, steps, routes, schemaVersion } = graph;
  if (source?.schemaVersion !== 1 || schemaVersion !== 1 || !list(source.clauses, 1, 32) ||
      !list(source.routes, 1, 96) || !list(steps, 1, 32) || !list(routes, 1, 96) || source.entry !== entry) {
    throw new Error('Invalid procedure inventory or entry');
  }
  const clauses = new Map();
  const knownSteps = new Set();
  for (const { locator, step, kind, text } of source.clauses) {
    if (!id(locator) || !id(step) || !label(text) || clauses.has(locator) || knownSteps.has(step) ||
        !['action', 'decision', 'terminal'].includes(kind)) throw new Error('Invalid reviewed clause inventory');
    clauses.set(locator, { step, kind, text });
    knownSteps.add(step);
  }
  const nodes = new Map();
  for (const { step, locator, kind, text } of steps) {
    const clause = clauses.get(locator);
    if (!clause || clause.step !== step || clause.kind !== kind || clause.text !== text) throw new Error('Step has no matching reviewed clause');
    if (nodes.has(step)) throw new Error('Duplicate step');
    nodes.set(step, { locator, kind, text });
  }
  if (!nodes.has(entry) || nodes.size !== clauses.size) throw new Error('Missing reviewed step');

  const routeKey = ({ from, to, outcome }) => key(from, outcome, to);
  const reviewedRoutes = new Set();
  for (const route of source.routes) {
    const { from, to, outcome } = route;
    if (!knownSteps.has(from) || !knownSteps.has(to) || !id(outcome) || reviewedRoutes.has(routeKey(route))) {
      throw new Error('Invalid reviewed route inventory');
    }
    reviewedRoutes.add(routeKey(route));
  }
  const forward = new Map(steps.map(({ step }) => [step, []]));
  const reverse = new Map(steps.map(({ step }) => [step, []]));
  const exits = new Set();
  for (const route of routes) {
    const { from, to, outcome } = route;
    const exit = key(from, outcome);
    if (!reviewedRoutes.has(routeKey(route)) || exits.has(exit)) throw new Error('Unreviewed or ambiguous route');
    exits.add(exit);
    forward.get(from).push(to);
    reverse.get(to).push(from);
  }
  if (walk([entry], forward).size !== nodes.size) throw new Error('Unreachable procedure step');
  if (exits.size !== reviewedRoutes.size) throw new Error('Missing reviewed route');

  const terminals = [];
  for (const [step, { kind }] of nodes) {
    const n = forward.get(step).length;
    if (kind === 'terminal' && n === 0) terminals.push(step);
    else if (kind === 'terminal' || (kind === 'decision' ? n < 2 : n !== 1)) throw new Error('Invalid step exit count');
  }
  if (walk(terminals, reverse).size !== nodes.size) throw new Error('Procedure step has no path to stop');

  const ids = new Map(steps.map(({ step }, index) => [step, `n${index}`]));
  const lines = [`%% Reviewed procedure SHA-256: ${reviewedSha256}`, 'flowchart TD'];
  for (const [step, { text, locator, kind }] of nodes) {
    const name = `"${text} (${locator})"`;
    const shape = kind === 'decision' ? `{${name}}` : kind === 'terminal' ? `([${name}])` : `[${name}]`;
    lines.push(`  ${ids.get(step)}${shape}`);
  }
  for (const { from, outcome, to } of routes) lines.push(`  ${ids.get(from)} -->|${outcome}| ${ids.get(to)}`);
  return lines.join('\n') + '\n';
}

export function transitionLedger({ schemaVersion, participants, stages, observations }) {
  if (schemaVersion !== 1 || !list(participants, 1, 100) || !list(stages, 2, 12) ||
      !list(observations, 0, participants.length * stages.length + 1) ||
      [participants, stages].some(xs => !xs.every(id) || xs.length !== new Set(xs).size)) {
    throw new Error('Invalid transition inventory');
  }
  const states = new Map(participants.map(participant => [participant, new Map()]));
  const stageSet = new Set(stages);
  for (const { participant, stage, state } of observations) {
    const row = states.get(participant);
    if (!row || !stageSet.has(stage) || !(state === null || id(state))) throw new Error('Invalid transition observation');
    if (row.has(stage)) throw new Error('Duplicate participant-stage key');
    row.set(stage, state);
  }
  const bump = (bins, k) => bins.set(k, (bins.get(k) ?? 0) + 1);
  const tally = values => {
    const bins = new Map();
    for (const value of values) bump(bins, value);
    return bins;
  };
  const stateAt = (row, stage) => row.get(stage) ?? 'unknown';
  const rows = [...states.values()];
  const totals = stages.map(stage => tally(rows.map(row => stateAt(row, stage))));
  const stageTotals = stages.map((stage, i) => ({ stage, total: participants.length, states: Object.fromEntries(totals[i]) }));
  const same = (a, b) => a.size === b.size && [...a].every(([state, n]) => b.get(state) === n);
  const transitions = [];
  for (let i = 1; i < stages.length; i++) {
    const fromStage = stages[i - 1], toStage = stages[i];
    const pairs = tally(rows.map(row => key(stateAt(row, fromStage), stateAt(row, toStage))));
    const outgoing = new Map(), incoming = new Map();
    let total = 0;
    for (const [pair, n] of pairs) {
      const [fromState, toState] = JSON.parse(pair);
      outgoing.set(fromState, (outgoing.get(fromState) ?? 0) + n);
      incoming.set(toState, (incoming.get(toState) ?? 0) + n);
      total += n;
      transitions.push({ fromStage, toStage, fromState, toState, count: n });
    }
    if (total !== participants.length || !same(outgoing, totals[i - 1]) || !same(incoming, totals[i])) {
      throw new Error('Transition totals do not reconcile');
    }
  }
  return { stageTotals, transitions };
}

import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const finite = Number.isFinite;
const named = x => typeof x === 'string' && x.trim().length > 0;
const isList = (xs, check) => Array.isArray(xs) && xs.length > 0 && [...xs].every(check) && new Set(xs).size === xs.length;
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// Fixed-final audit of supplied records, not a test of the experiment's effects.
export function confirmatoryGate({ plan = {}, run = {} } = {}) {
  const blockers = [];
  const { family, final, guardrails, population, allocation } = plan;
  if (!named(family?.id) || !named(family?.adjustment) || !isList(family.members, named)) {
    blockers.push('missing-family-plan');
  } else if (run.family?.id !== family.id || run.family.adjustment !== family.adjustment ||
    !isList(run.family.members, named) || !sameSet(run.family.members, family.members)) {
    blockers.push('family-mismatch');
  }

  const lookIndex = x => Number.isSafeInteger(x) && x > 0;
  if (!lookIndex(final)) blockers.push('missing-stop-schedule');
  else if (!lookIndex(run.stoppedAt)) blockers.push('missing-stop-record');
  else if (run.stoppedAt !== final) blockers.push(run.stoppedAt < final ? 'early-stop' : 'late-stop');
  if (!isList(run.looks, lookIndex) || !run.looks.includes(run.stoppedAt) || run.looks.some(x => x > run.stoppedAt)) {
    blockers.push('incomplete-look-log');
  }
  if (lookIndex(final) && Array.isArray(run.looks) && run.looks.some(x => lookIndex(x) && x < final)) {
    blockers.push('unplanned-interim-look');
  }

  if (!named(population?.estimand) || !isList(population.ids, named)) blockers.push('missing-population-plan');
  else if (!Array.isArray(run.panels) || run.panels.length === 0) blockers.push('missing-panels');
  else {
    const seen = new Set();
    for (const panel of run.panels) {
      if (!named(panel?.id) || seen.has(panel.id) || !isList(panel.ids, named) ||
          !Number.isSafeInteger(panel.denominator) || panel.denominator < 0 || !named(panel.estimand)) {
        blockers.push('invalid-panel-record');
        continue;
      }
      seen.add(panel.id);
      if (!sameSet(panel.ids, population.ids)) blockers.push(`population-drift:${panel.id}`);
      if (panel.denominator !== population.ids.length || panel.denominator !== panel.ids.length) {
        blockers.push(`denominator-drift:${panel.id}`);
      }
      if (panel.estimand !== population.estimand) blockers.push(`estimand-drift:${panel.id}`);
    }
  }

  const bps = x => Number.isSafeInteger(x) && x >= 0 && x <= 10_000;
  if (!bps(allocation?.candidateBps) || !bps(allocation?.toleranceBps)) blockers.push('missing-allocation-plan');
  else {
    const { candidate, reference } = run.assigned ?? {};
    const count = x => Number.isSafeInteger(x) && x >= 0;
    if (!count(candidate) || !count(reference) || candidate + reference === 0) blockers.push('invalid-allocation-record');
    else {
      const total = BigInt(candidate) + BigInt(reference);
      const delta = 10_000n * BigInt(candidate) - total * BigInt(allocation.candidateBps);
      const tolerance = total * BigInt(allocation.toleranceBps);
      if (delta > tolerance || delta < -tolerance) blockers.push('allocation-drift');
    }
  }

  if (!Array.isArray(guardrails) || !isList(guardrails.map(x => x?.id), named) ||
      guardrails.some(x => !finite(x.maximum))) blockers.push('missing-guardrail-plan');
  else for (const { id, maximum } of guardrails) {
    const found = Array.isArray(run.guardrails) ? run.guardrails.filter(x => x?.id === id) : [];
    if (found.length !== 1 || !finite(found[0].value)) blockers.push(`missing-or-invalid-guardrail:${id}`);
    else if (found[0].value > maximum) blockers.push(`failed-guardrail:${id}`);
  }

  return {
    status: blockers.length ? 'nonconfirmatory' : 'no-recorded-blockers', blockers,
    family: { planned: family ?? null, observed: run.family ?? null },
    stopping: { policy: 'fixed-final-only', plannedFinal: final ?? null, stoppedAt: run.stoppedAt ?? null, looks: run.looks ?? null },
    allocation: { planned: allocation ?? null, observed: run.assigned ?? null },
    population: { planned: population ?? null, observed: run.panels ?? null },
    guardrails: { planned: guardrails ?? null, observed: run.guardrails ?? null },
    nominal: run.nominal ?? null,
    evidence: 'supplied-records-only; timing, completeness and statistical validity not authenticated',
  };
}

const cells = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const quantiles = [0.05, 0.95];

export function jointPlan(weights) {
  if (!Array.isArray(weights) || weights.length !== cells.length ||
      weights.some(x => !Number.isSafeInteger(x) || x < 0 || x > 1000) ||
      weights[0] + weights[1] !== 500 || weights[2] + weights[3] !== 500 || weights[0] + weights[2] !== 500) {
    throw new RangeError('Expected four integer per-mille weights with balanced marginals');
  }
  const coupled = weights.some(x => x !== 250);
  return {
    method: 'enumerate all four paired support points with declared joint weights',
    coupled, oneAtATimeSufficient: false,
    rationale: coupled ? 'The paired law differs from the product of its marginals; one-axis checks miss paired mass and interactions.' :
      'Independence of inputs does not imply an additive response.',
    design: {
      factors: ['x', 'y'], cells: cells.map(x => [...x]), decompositionWeights: [250, 250, 250, 250],
      jointWeights: [...weights], independenceWeights: [250, 250, 250, 250], weightDenominator: 1000,
      quantiles: [...quantiles], quantileRule: 'smallest response with cumulative mass at least p',
      sampling: 'deterministic full factorial; no seed',
    },
    requiredOutputs: ['designSha256', 'coefficients', 'interactionVariance', 'tailIntervals', 'rankScenarios', 'rankRange', 'measurementPriority'],
  };
}

function decompose(values) {
  const mean = f => cells.reduce((sum, [x, y], i) => sum + values[i] * f(x, y), 0) / 4;
  const x = mean(x => x), y = mean((_, y) => y);
  return { intercept: mean(() => 1), x, y, interaction: mean((x, y) => x * y) };
}

function interval(values, weights) {
  const ordered = values.map((value, i) => ({ value, weight: weights[i] })).sort((a, b) => a.value - b.value);
  return [50, 950].map(cutoff => {
    let mass = 0;
    return ordered.find(row => (mass += row.weight) >= cutoff).value;
  });
}

// Each scenario supplies a complete response vector on the pinned design, nominal first.
// Absolute main-effect ranking is intentionally distinct from interaction attribution.
export function jointReceipt(weights, scenarios) {
  const plan = jointPlan(weights);
  if (!Array.isArray(scenarios) || !isList(scenarios.map(x => x?.id), named) || scenarios[0].id !== 'nominal' ||
      scenarios.some(({ values }) => !Array.isArray(values) || values.length !== 4 ||
        [...values].some(x => !Number.isSafeInteger(x) || Math.abs(x) > 1_000_000))) {
    throw new RangeError('Provide named, bounded integer response vectors on all four design cells');
  }
  const coefficients = decompose(scenarios[0].values);
  const rankScenarios = scenarios.map(({ id, values }) => {
    const { x, y } = decompose(values);
    const delta = Math.abs(x) - Math.abs(y);
    return { id, x: delta === 0 ? [1, 2] : [delta > 0 ? 1 : 2, delta > 0 ? 1 : 2],
      y: delta === 0 ? [1, 2] : [delta > 0 ? 2 : 1, delta > 0 ? 2 : 1] };
  });
  const rankRange = Object.fromEntries(['x', 'y'].map(factor => [factor, [
    Math.min(...rankScenarios.map(row => row[factor][0])), Math.max(...rankScenarios.map(row => row[factor][1])),
  ]]));
  const stable = ['x', 'y'].find(factor => rankRange[factor][1] === 1);
  return {
    ...plan, designSha256: createHash('sha256').update(JSON.stringify(plan.design)).digest('hex'),
    coefficients, interactionVariance: coefficients.interaction ** 2,
    tailIntervals: { joint: interval(scenarios[0].values, weights), independent: interval(scenarios[0].values, plan.design.independenceWeights) },
    rankScenarios, rankRange,
    measurementPriority: {
      rule: 'measure a stable first-ranked factor; otherwise measure x and y jointly',
      factors: stable ? [stable] : ['x', 'y'],
    },
    limits: 'Balanced-design decomposition only; tail intervals are distribution quantiles, and rank ranges describe supplied scenarios, not confidence intervals.',
  };
}

export function confirmatoryFixture() {
  const family = { id: 'sorting', adjustment: 'holm', members: ['sorting-speed', 'sorting-accuracy'] };
  const ids = ['cart-a', 'cart-b', 'cart-c', 'cart-d'];
  const population = { ids, estimand: 'assigned-cart-mean-difference' };
  return {
    plan: { family: structuredClone(family), population: structuredClone(population), final: 4,
      allocation: { candidateBps: 5000, toleranceBps: 0 }, guardrails: [{ id: 'misroutes', maximum: 0 }] },
    run: { family, stoppedAt: 4, looks: [4], assigned: { candidate: 2, reference: 2 },
      panels: ['summary', 'detail'].map(id => ({ id, ids: [...ids], estimand: population.estimand, denominator: 4 })),
      guardrails: [{ id: 'misroutes', value: 0 }], nominal: { effect: 3, pValue: 0.01, favorable: true } },
  };
}

export const jointFixture = () => ({ weights: [480, 20, 20, 480], scenarios: [
  { id: 'nominal', values: [2, -4, -2, 4] },
  { id: 'measurement-alternative', values: [2, -2, -4, 4] },
] });

export function validityEnvelope({ axes, monitor, observations }) {
  if (!Array.isArray(axes) || axes.length !== 2 || !isList(axes.map(x => x?.id), named) ||
      axes.some(x => !isList(x.levels, finite) || x.levels.length < 2 || x.levels.some((v, i) => i > 0 && v <= x.levels[i - 1])) ||
      !named(monitor?.variable) || !named(monitor?.unit) || !named(monitor?.estimand) || !finite(monitor.maximum) ||
      !Array.isArray(observations)) throw new RangeError('Declare two ordered axes, a monitor and an observation list');
  const points = axes[0].levels.flatMap(x => axes[1].levels.map(y => [x, y]));
  const key = xy => JSON.stringify(xy);
  const keys = new Set(points.map(key));
  const byPoint = new Map();
  for (const row of observations) {
    const { at, lower, upper, estimand } = row ?? {};
    if (!Array.isArray(at) || at.length !== 2 || ![...at].every(finite) || !keys.has(key(at)) || byPoint.has(key(at)) ||
        estimand !== monitor.estimand || !finite(lower) || !finite(upper) || lower > upper) {
      throw new RangeError('Require unique, in-grid ordered bounds on the declared estimand');
    }
    byPoint.set(key(at), { at, lower, upper, status: upper <= monitor.maximum ? 'pass' : lower > monitor.maximum ? 'fail' : 'uncertain' });
  }
  const grid = points.map(at => byPoint.get(key(at)) ?? { at, status: 'unchecked' });
  const transitions = [];
  for (const before of grid) for (const axis of [0, 1]) {
    const levels = axes[axis].levels;
    const next = levels[levels.indexOf(before.at[axis]) + 1];
    if (next === undefined) continue;
    const at = [...before.at];
    at[axis] = next;
    const after = byPoint.get(key(at));
    if (!after || !['pass', 'fail'].includes(before.status) || !['pass', 'fail'].includes(after.status) ||
        before.status === after.status) continue;
    transitions.push({ axis: axes[axis].id, before, after, bracket: [before.at[axis], next],
      uncertainty: 'transition localized only to these tested levels; no interior sampled' });
  }
  const cellsWith = status => grid.filter(x => x.status === status).map(x => x.at);
  return { axes, monitor, grid, demonstrated: cellsWith('pass'), observedFailure: cellsWith('fail'),
    uncertain: cellsWith('uncertain'), unchecked: cellsWith('unchecked'), transitions,
    limits: 'Only individual passing cells are demonstrated; no interpolation, monotonicity, or confidence level is inferred.' };
}

// Stress receipts must be comparable model observations at the declared grid points.
export function modelConvergence({ axes, monitor, models, stressCells }) {
  if (!Array.isArray(models) || !isList(models.map(model => model?.id), named) || models.length < 2 ||
      [...models].some(model => !isList(model.assumptions, named)) || !Array.isArray(stressCells) ||
      !isList(stressCells.map(cell => cell?.assumption), named)) throw new RangeError('Declare distinct models and assumption stress cells');
  const planned = validityEnvelope({ axes, monitor, observations: [] });
  const baseline = planned.grid[0].at;
  const key = at => JSON.stringify(at);
  if ([...stressCells].some(cell => !Array.isArray(cell.at) || key(cell.at) === key(baseline) ||
      !planned.grid.some(row => key(row.at) === key(cell.at)))) throw new RangeError('Stress cells must be non-baseline grid points');
  const rows = models.map(({ id, assumptions, observations }) => {
    const { grid } = validityEnvelope({ axes, monitor, observations });
    return { id, assumptions, baseline: grid[0], grid };
  });
  const agreeing = rows.filter(row => row.baseline.status === 'pass');
  const dissenting = rows.filter(row => row.baseline.status === 'fail');
  const dependencies = [...new Set(agreeing.flatMap(row => row.assumptions))].flatMap(assumption => {
    const sharing = agreeing.filter(row => row.assumptions.includes(assumption));
    if (sharing.length < 2) return [];
    const at = stressCells.find(cell => cell.assumption === assumption)?.at ?? null;
    const stress = sharing.map(row => ({ model: row.id, observation: row.grid.find(x => key(x.at) === key(at)) ?? null }));
    return [{ assumption, at, stress, unstressed: stress.some(x => !['pass', 'fail'].includes(x.observation?.status)) }];
  });
  return { agreeing: agreeing.map(row => row.id), dissenting: dissenting.map(row => row.id),
    unresolved: rows.filter(row => !['pass', 'fail'].includes(row.baseline.status)).map(row => row.id),
    observedBaseline: rows.map(({ id, baseline }) => ({ model: id, observation: baseline })), dependencies,
    interpretation: dependencies.some(x => x.unstressed) ? 'agreement-under-shared-unstressed-assumption' : 'recorded-agreement-only',
    limits: 'Agreement is not independent validation; an observed stress cell does not establish independence.' };
}

export function envelopeFixture() {
  const axes = [{ id: 'mix-shift', levels: [0, 1, 2] }, { id: 'load-shift', levels: [0, 1, 2] }];
  const monitor = { variable: 'sorting-delay', unit: 'seconds per cart', estimand: 'mean-delay-per-assigned-cart', maximum: 10 };
  const row = (at, lower, upper) => ({ at, lower, upper, estimand: monitor.estimand });
  const observations = [row([0, 0], 4, 5), row([1, 0], 5, 6), row([0, 1], 6, 8), row([1, 1], 11, 13),
    row([2, 0], 7, 8), row([0, 2], 8, 9), row([1, 2], 9, 11)];
  return { axes, monitor, observations };
}

export function modelFixture() {
  const { axes, monitor, observations } = envelopeFixture();
  const row = observations[0];
  return { axes, monitor, stressCells: [{ assumption: 'unchanged-arrival-mix', at: [2, 2] }], models: [
    { id: 'a', assumptions: ['unchanged-arrival-mix'], observations: [row] },
    { id: 'b', assumptions: ['unchanged-arrival-mix'], observations: [{ ...row, lower: 6, upper: 7 }] },
    { id: 'c', assumptions: ['alternate-arrival-mix'], observations: [{ ...row, lower: 12, upper: 13 }] },
  ] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const experiment = confirmatoryFixture();
  experiment.run.looks = [2, 4];
  experiment.run.panels[1].ids.pop();
  experiment.run.panels[1].denominator = 3;
  experiment.run.guardrails[0].value = 1;
  const { weights, scenarios } = jointFixture();
  console.log(JSON.stringify({ experiment: confirmatoryGate(experiment), joint: jointReceipt(weights, scenarios),
    envelope: validityEnvelope(envelopeFixture()), convergence: modelConvergence(modelFixture()) }, null, 2));
}

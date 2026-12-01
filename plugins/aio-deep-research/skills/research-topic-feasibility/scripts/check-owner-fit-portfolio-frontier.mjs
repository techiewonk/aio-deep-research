import { dominanceLedger } from './check-held-alternative-frontier.mjs';

// Declaration-only R03 planning checks. They do not change the handoff or run studies.
const limit = 1_000_000;
const portfolioFutures = Object.freeze(['optimistic', 'pessimistic']);
const requireValue = (ok, field) => {
  if (!ok) throw new TypeError(`Invalid synthetic decision input: ${field}`);
};
const count = (value, field, upper = limit) => {
  requireValue(Number.isInteger(value) && value >= 0 && value <= upper, field);
  return value;
};
const identifier = value => typeof value === 'string' && value === value.trim() && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const list = (value, n, field) => {
  requireValue(Array.isArray(value) && value.length === n, field);
  return [...value]; // expose holes so that validation cannot skip them
};
const orderId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sum = values => values.reduce((total, value) => total + value, 0);

function identifiers(values, n, field) {
  const ids = list(values, n, field);
  requireValue(ids.every(identifier) && new Set(ids).size === n, field);
  return ids;
}

function scoredRows(rows, n, futures) {
  const entries = list(rows, n, 'options');
  identifiers(entries.map(row => row?.id), n, 'unique option IDs');
  return entries.map(({ id, cost, scores }) => ({
    id, cost, scores: list(scores, futures.length, 'scores').map(value => count(value, 'score')),
  }));
}

// Compose the existing cost/coverage comparison over each future. Each pair
// must be no worse in every slice and strictly better in at least one slice.
function frontier(rows) {
  const dominated = new Set();
  for (const [i, a] of rows.entries()) {
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j];
      const comparisons = a.scores.map((score, k) => dominanceLedger([
        { id: 'left', cost: a.cost, coverage: score },
        { id: 'right', cost: b.cost, coverage: b.scores[k] },
      ]).pairs[0]);
      for (const [side, loser] of [['left', j], ['right', i]]) {
        if (comparisons.every(pair => pair.status === 'tie' || pair.dominator === side) &&
            comparisons.some(pair => pair.dominator === side)) dominated.add(loser);
      }
    }
  }
  return rows.filter((_, index) => !dominated.has(index));
}

function pivot(selected, minimumFor, choose) {
  if (selected === null) return null;
  const highestFloorKeepingSelection = minimumFor(selected);
  const firstChangedFloor = highestFloorKeepingSelection + 1;
  return { highestFloorKeepingSelection, firstChangedFloor, nextSelection: choose(firstChangedFloor) };
}

export function compareStudyPortfolios({ studies, budget, prerequisite, pessimisticMinimum }) {
  count(budget, 'shared budget', 4 * limit);
  count(pessimisticMinimum, 'pessimistic minimum', 4 * limit + 1);
  const candidates = scoredRows(studies, 4, portfolioFutures).map(row => ({ ...row, cost: count(row.cost, 'study cost') }))
    .sort((a, b) => orderId(a.id, b.id));
  const ids = new Set(candidates.map(row => row.id));
  const { study, requires } = prerequisite ?? {};
  requireValue(ids.has(study) && ids.has(requires) && study !== requires, 'prerequisite endpoints');
  const feasible = [], rejected = [];
  for (let mask = 0; mask < 2 ** candidates.length; mask++) {
    const members = candidates.filter((_, index) => mask & (1 << index));
    const ids = members.map(row => row.id);
    const cost = sum(members.map(row => row.cost));
    const scores = portfolioFutures.map((_, k) => sum(members.map(row => row.scores[k])));
    const blockers = [];
    if (cost > budget) blockers.push({ reason: 'over-budget', cost, budget });
    if (ids.includes(study) && !ids.includes(requires)) blockers.push({ reason: 'prerequisite-missing', study, requires });
    if (blockers.length) rejected.push({ ids, cost, scores, blockers });
    else {
      const order = ids.includes(study) ? [requires, ...ids.filter(id => id !== requires)] : [...ids];
      feasible.push({ ids, cost, scores, order });
    }
  }
  const nonempty = feasible.filter(row => row.ids.length);
  const nondominated = frontier(nonempty);
  const ordered = [...nonempty].sort((a, b) => b.scores[0] - a.scores[0] || a.cost - b.cost ||
    b.scores[1] - a.scores[1] || orderId(a.ids.join(','), b.ids.join(',')));
  const choose = floor => ordered.find(row => row.scores[1] >= floor) ?? null;
  const selected = choose(pessimisticMinimum);
  return {
    kind: 'r03-study-portfolio-comparison', authority: 'planning-only', futures: [...portfolioFutures], budget,
    prerequisite: { study, requires }, pessimisticMinimum,
    rule: 'maximize-optimistic-after-pessimistic-floor; ties: lower-cost, higher-pessimistic, ascending-ids',
    feasible, rejected, frontier: nondominated, selected, pivot: pivot(selected, row => row.scores[1], choose),
  };
}

export function compareStudyRobustness({ options, futures, minimum }) {
  const futureIds = identifiers(futures, 3, 'unique future IDs');
  count(minimum, 'minimum', limit + 1);
  const candidates = scoredRows(options, 3, futureIds);
  const bestByFuture = futureIds.map((_, i) => Math.max(...candidates.map(row => row.scores[i])));
  const rows = candidates.map(({ id, scores }) => {
    const regrets = scores.map((score, i) => bestByFuture[i] - score);
    return { id, scores, mean: sum(scores) / futureIds.length, worst: Math.min(...scores), regrets, maxRegret: Math.max(...regrets) };
  });
  const byRegret = [...rows].sort((a, b) => a.maxRegret - b.maxRegret || orderId(a.id, b.id));
  const choose = floor => byRegret.find(row => row.worst >= floor)?.id ?? null;
  const selected = choose(minimum);
  const acceptable = rows.filter(row => row.worst >= minimum);
  const highestMeanBelowMinimum = rows.filter(row => row.worst < minimum)
    .sort((a, b) => b.mean - a.mean || orderId(a.id, b.id))[0]?.id ?? null;
  return {
    kind: 'r03-study-robustness-comparison', authority: 'planning-only', futures: futureIds, minimum, bestByFuture,
    rule: 'minimax-regret-after-all-futures-floor; benchmarks: all-declared-options; ties: ascending-id',
    rows: rows.map(row => ({ ...row, belowMinimumIn: futureIds.filter((_, i) => row.scores[i] < minimum) })),
    highestMeanBelowMinimum, acceptable: acceptable.map(row => row.id),
    frontier: frontier(acceptable.map(row => ({ ...row, cost: 0 }))).map(row => row.id),
    selected, pivot: pivot(selected, id => rows.find(row => row.id === id).worst, choose),
  };
}

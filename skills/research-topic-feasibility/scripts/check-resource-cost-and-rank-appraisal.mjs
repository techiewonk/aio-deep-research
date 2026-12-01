// Pure arithmetic on local synthetic planning declarations. No I/O or approval.
const fail = message => { throw new TypeError(message); };
const finite = (x, name) => Number.isFinite(x) ? x : fail(`Non-finite ${name}`);
const whole = (x, name) => Number.isSafeInteger(x) && x >= 0 ? x : fail(`Invalid ${name}`);
const text = (x, name) => typeof x === 'string' && x.trim() ? x : fail(`Missing ${name}`);
const multiply = (a, b) => {
  const n = a * b;
  if (!Number.isSafeInteger(n)) fail('Cost exceeds safe integer range');
  return n;
};
function linear(p) {
  for (const key of ['currencyUnit', 'quantityUnit', 'rateDate']) text(p[key], key);
  whole(p.fixed, 'fixed charge');
  if (!Array.isArray(p.charges) || !p.charges.length || p.charges.length > 16) fail('Declare 1–16 per-unit charges');
  const unitCost = p.charges.reduce((sum, v) => whole(sum + whole(v, 'per-unit charge'), 'unit cost'), 0);
  return { unitCost, at: q => whole(p.fixed + multiply(unitCost, q), 'total cost') };
}

export function compareLinearCosts(a, b, { min, max }) {
  const x = linear(a), y = linear(b);
  whole(min, 'minimum quantity'); whole(max, 'maximum quantity');
  if (min > max) fail('Reversed range');
  if (a.currencyUnit !== b.currencyUnit || a.quantityUnit !== b.quantityUnit || a.rateDate !== b.rateDate) {
    return { status: 'blocked', reason: 'incompatible-units-or-rate-basis' };
  }
  const slope = x.unitCost - y.unitCost;
  const intercept = b.fixed - a.fixed;
  const root = slope ? (intercept === 0 ? 0 : intercept / slope) : null;
  const crossing = root !== null && root >= min && root <= max ? root : null;
  const compare = q => {
    const costs = [x.at(q), y.at(q)];
    return { quantity: q, costs, lower: costs[0] === costs[1] ? 'tie' : costs[0] < costs[1] ? 'a' : 'b' };
  };
  // Observe adjacent feasible counts when possible, including an exact integer tie.
  const around = crossing === null ? [] : [...new Set([Math.ceil(crossing) - 1,
    ...(Number.isInteger(crossing) ? [crossing] : []), Math.floor(crossing) + 1])]
    .filter(q => q >= min && q <= max).map(compare);
  return { status: slope === 0 && intercept === 0 ? 'equal-throughout' : crossing !== null ? 'crossing' : 'no-crossing',
    crossing, around, endpoints: [compare(min), compare(max)] };
}

export function budgetThreshold(plan, cap, quantity) {
  const { unitCost, at } = linear(plan);
  whole(cap, 'cap'); whole(quantity, 'quantity');
  if (quantity === 0) fail('Quantity must be positive');
  const remaining = cap - plan.fixed;
  const maximumQuantity = remaining < 0 || unitCost === 0 ? null : Math.floor(remaining / unitCost);
  return { unitCost, maxUnitCostAtQuantity: remaining < 0 ? null : remaining / quantity,
    maximumQuantity, capacity: remaining < 0 ? 'setup-over-cap' : unitCost === 0 ? 'unbounded-by-cost' : 'finite',
    quotedTotal: at(quantity), quoteFits: at(quantity) <= cap,
    boundary: maximumQuantity === null ? null : { atLimit: at(maximumQuantity),
      next: maximumQuantity === Number.MAX_SAFE_INTEGER ? null :
        (at(maximumQuantity) + unitCost > Number.MAX_SAFE_INTEGER ? null : at(maximumQuantity + 1)) } };
}

export function rankSensitivity(options, baseline, perturbations) {
  if (!Array.isArray(options) || options.length < 2 || options.length > 16 ||
      !Array.isArray(perturbations) || perturbations.length < 1 || perturbations.length > 16 ||
      !Array.isArray(baseline) || baseline.length < 2 || baseline.length > 16) fail('Invalid comparison size');
  const ids = options.map(row => text(row.id, 'option ID'));
  if (new Set(ids).size !== ids.length) fail('Duplicate option ID');
  const vector = v => Array.isArray(v) && v.length === baseline.length &&
    Array.from(v).every(x => Number.isFinite(x) && x >= 0 && x <= 1);
  if (options.some(row => !vector(row.scores))) fail('Supply scores in [0,1]');
  const ranked = weights => {
    if (!vector(weights) || Math.abs(weights.reduce((a, b) => a + b, 0) - 1) > 1e-10) fail('Weights must sum to one');
    const rows = options.map(({ id, scores }, index) => ({ id, index,
      score: Math.round(scores.reduce((sum, x, i) => sum + x * weights[i], 0) * 1e10) / 1e10 }));
    rows.sort((a, b) => b.score - a.score || a.index - b.index);
    const ties = [], ranks = new Map();
    for (let i = 0; i < rows.length;) {
      let j = i + 1;
      while (j < rows.length && rows[j].score === rows[i].score) j++;
      const members = rows.slice(i, j).map(row => row.id);
      if (members.length > 1) ties.push(members);
      for (const row of rows.slice(i, j)) { row.rank = (i + 1 + j) / 2; ranks.set(row.id, row.rank); }
      i = j;
    }
    return { weights: [...weights], rows: rows.map(({ id, score, rank }) => ({ id, score, rank })), ties, ranks };
  };
  const base = ranked(baseline);
  const mean = (ids.length + 1) / 2;
  const bands = ids.map(id => ({ id, minRank: base.ranks.get(id), maxRank: base.ranks.get(id) }));
  let firstUnstablePair = null;
  const scenarios = perturbations.map((weights, index) => {
    const { ranks, ...scenario } = ranked(weights);
    let cov = 0, varX = 0, varY = 0;
    const shifts = bands.map(band => {
      const rank = ranks.get(band.id), baseRank = base.ranks.get(band.id);
      const x = baseRank - mean, y = rank - mean;
      cov += x * y; varX += x * x; varY += y * y;
      band.minRank = Math.min(band.minRank, rank); band.maxRank = Math.max(band.maxRank, rank);
      return { id: band.id, shift: rank - baseRank };
    });
    const changedPairs = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      const from = Math.sign(base.ranks.get(a) - base.ranks.get(b)), to = Math.sign(ranks.get(a) - ranks.get(b));
      if (from !== to) changedPairs.push({ pair: [a, b], from, to });
    }
    if (!firstUnstablePair && changedPairs.length) firstUnstablePair = { perturbation: index + 1, ...changedPairs[0] };
    return { ...scenario, rho: varX && varY ? cov / Math.sqrt(varX * varY) : null, shifts, changedPairs };
  });
  return { baseline: { weights: base.weights, rows: base.rows, ties: base.ties }, scenarios, firstUnstablePair, bands };
}

// Effect amounts are signed intervention-minus-baseline differences in common units.
export function incrementalAppraisal(effects, { welfareRate, sponsorRate, vary }) {
  if (!Array.isArray(effects) || !effects.length || effects.length > 128) fail('Supply 1–128 effects');
  for (const rate of [welfareRate, sponsorRate]) if (!Number.isFinite(rate) || rate < 0 || rate > 1) fail('Invalid discount rate');
  const rows = new Map(), duplicates = [], unpriced = [];
  let welfare = 0, sponsorCash = 0;
  for (const { id, period, kind, amount, sponsorAmount } of effects) {
    text(id, 'effect ID'); whole(period, 'period');
    if (period > 100) fail('Period exceeds bound');
    if (!['resource', 'transfer', 'unpriced'].includes(kind)) fail('Invalid effect kind');
    finite(sponsorAmount, 'sponsor amount');
    if (kind === 'unpriced') {
      if (amount !== null || sponsorAmount !== 0) fail('Unpriced effects cannot enter cash totals');
    } else finite(amount, 'effect amount');
    const key = JSON.stringify([id, period]);
    const entry = { id, period, kind, amount, sponsorAmount };
    if (rows.has(key)) {
      if (JSON.stringify(rows.get(key)) !== JSON.stringify(entry)) fail('Conflicting duplicate effect');
      duplicates.push({ id, period }); continue;
    }
    rows.set(key, entry);
    if (kind === 'unpriced') unpriced.push({ id, period });
    if (kind === 'resource') welfare = finite(welfare + amount / (1 + welfareRate) ** period, 'welfare NPV');
    sponsorCash = finite(sponsorCash + sponsorAmount / (1 + sponsorRate) ** period, 'sponsor NPV');
  }
  let breakEven = null;
  if (vary !== undefined) {
    text(vary.id, 'varied effect ID'); whole(vary.period, 'varied period');
    const row = rows.get(JSON.stringify([vary.id, vary.period]));
    if (row?.kind !== 'resource') fail('Vary one priced resource effect');
    const factor = (1 + welfareRate) ** row.period;
    const requiredAmount = finite(row.amount - welfare * factor, 'break-even amount');
    breakEven = { id: row.id, period: row.period, assumedAmount: row.amount, requiredAmount: requiredAmount === 0 ? 0 : requiredAmount };
  }
  return { welfare, sponsorCash, breakEven, duplicates, unpriced };
}

// Supplemental, declaration-only comparisons. Never change the owner-supplied ranking.
const objectives = Object.freeze({ cost: 'min', coverage: 'max' });

function optionIndex(rows, label) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 5) {
    throw new TypeError(`Expected 1–5 ${label}`);
  }
  const indexed = new Map();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !Object.hasOwn(row, 'id') ||
        typeof row.id !== 'string' || row.id !== row.id.trim() || !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(row.id)) {
      throw new TypeError(`Invalid identifier in ${label}`);
    }
    if (indexed.has(row.id)) throw new TypeError(`Duplicate identifier in ${label}`);
    indexed.set(row.id, row);
  }
  return indexed;
}

function scoreIndex(proposals) {
  const indexed = optionIndex(proposals, 'proposals');
  for (const proposal of indexed.values()) {
    for (const key of Object.keys(objectives)) {
      const value = proposal[key];
      if (!Object.hasOwn(proposal, key) || (value !== null && (!Number.isFinite(value) || value < 0))) {
        throw new TypeError(`Invalid ${key}: expected a nonnegative finite number or explicit null`);
      }
    }
  }
  return indexed;
}

function compare(left, right) {
  const evidence = Object.entries(objectives).map(([objective, direction]) => {
    const a = left[objective], b = right[objective];
    const better = a === null || b === null ? 'unknown' : a === b ? 'tie'
      : (direction === 'min' ? a < b : a > b) ? 'left' : 'right';
    return { objective, direction, left: a, right: b, better };
  });
  const missing = evidence.filter(row => row.better === 'unknown').map(row => row.objective);
  const leftWins = evidence.filter(row => row.better === 'left');
  const rightWins = evidence.filter(row => row.better === 'right');
  // A known loss rules out dominance in that direction, even with an unknown objective.
  const possibleDominators = [
    ...(!rightWins.length && (leftWins.length || missing.length) ? [left.id] : []),
    ...(!leftWins.length && (rightWins.length || missing.length) ? [right.id] : []),
  ];
  const status = leftWins.length && rightWins.length ? 'tradeoff'
    : missing.length ? 'unresolved' : possibleDominators.length ? 'dominates' : 'tie';
  const dominator = status === 'dominates' ? possibleDominators[0] : null;
  return {
    left: left.id, right: right.id, status, evidence, missing, possibleDominators, dominator,
    strictWitness: dominator === null ? [] : dominator === left.id ? leftWins : rightWins,
  };
}

function ledgerFor(proposals) {
  const pairs = [];
  for (let i = 0; i < proposals.length; i++) {
    for (const right of proposals.slice(i + 1)) pairs.push(compare(proposals[i], right));
  }
  return { objectives, pairs };
}

export function dominanceLedger(proposals) {
  return ledgerFor([...scoreIndex(proposals).values()]);
}

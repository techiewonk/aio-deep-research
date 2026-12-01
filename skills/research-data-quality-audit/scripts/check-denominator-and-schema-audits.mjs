// In-memory checks for small fictional records; no I/O or runtime discovery.
const count = n => Number.isSafeInteger(n) && n >= 0;
const token = s => typeof s === 'string' && s.length > 0;
const ratio = (n, d) => d > 0 ? n / d : null;
const failed = reason => ({ status: 'failed', reason });
function comparison(rows, keys) {
  if (keys.some(key => new Set(rows.map(row => row[key]).filter(token)).size > 1)) return 'blocked';
  return rows.length >= 2 && rows.every(row => keys.every(key => token(row[key]))) ? 'aligned' : 'unknown';
}

export function auditActivations(cohorts) {
  if (!Array.isArray(cohorts) || cohorts.length !== 2) return failed('expected-two-cohorts');
  const summaries = cohorts.map(cohort => {
    const { id, eligibleIds, activationIds, expectedEligible, tolerance } = cohort ?? {};
    if (!token(id) || !Array.isArray(eligibleIds) || !eligibleIds.every(token) ||
        !Array.isArray(activationIds) || !activationIds.every(token)) return failed('invalid-cohort-record');
    const eligible = new Set(eligibleIds);
    const events = activationIds.filter(id => eligible.has(id));
    const activated = new Set(events).size;
    const guardrail = expectedEligible === undefined || tolerance === undefined ? 'absent'
      : expectedEligible === null || tolerance === null ? 'unknown'
      : !count(expectedEligible) || !count(tolerance) || eligible.size !== eligibleIds.length ||
        Math.abs(eligible.size - expectedEligible) > tolerance ? 'failed' : 'verified';
    return { id, eligible: eligible.size, expectedEligible, activated, duplicateActivations: events.length - activated,
      excludedEvents: activationIds.length - events.length, guardrail };
  });
  const definitions = comparison(cohorts.map(row => row ?? {}), ['loggingBasis', 'retentionWindow']);
  const retentionComparison = definitions === 'blocked' || summaries.some(row => row.status === 'failed' || row.guardrail === 'failed')
    ? 'blocked' : 'unknown'; // The audit has no retention outcomes.
  return { cohorts: summaries, retentionComparison };
}

export function auditScores(rows) {
  if (!Array.isArray(rows) || !rows.every(row => row && ['namespace', 'id'].every(k => token(row[k])))) {
    return failed('invalid-score-keys');
  }
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.namespace, row.id]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const definitions = comparison(rows, ['release', 'scoreBasis']);
  const records = [...groups.values()].map(matches => {
    const { namespace, id, score } = matches[0];
    const status = matches.length > 1 ? 'duplicate' : score === undefined ? 'absent' : score === null ? 'unscored'
      : Number.isFinite(score) ? 'verified' : 'failed';
    return { namespace, id, status, score: status === 'verified' ? score : null, occurrences: matches.length };
  });
  const pooling = definitions === 'blocked' || records.some(row => ['duplicate', 'failed'].includes(row.status))
    ? 'blocked' : definitions === 'aligned' && records.every(row => row.status === 'verified') ? 'aligned' : 'unknown';
  return { records, definitions, pooling };
}

export function diagnoseDropOff(channels) {
  const audit = auditChannels(channels);
  if (!audit.channels) return audit;
  const completion = audit.channels.map(({ id, stages }) => ({ id, ...stages.completion }));
  if (completion.some(row => row.status === 'failed')) return { status: 'failed', completion };
  if (completion.some(row => row.status !== 'verified' || row.rate === null)) {
    return { status: 'unknown', completion };
  }
  if (completion[0].rate === completion[1].rate) return { status: 'no-observed-rate-gap', completion };
  return { status: 'descriptive-only', completion,
    lowerObservedRate: completion.reduce((a, b) => a.rate < b.rate ? a : b).id,
    hypotheses: ['unequal eligible exposure volume', 'different audience relevance', 'different offer or completion friction'],
    nextCheck: 'Recount at a common follow-up by eligible intake and audience stratum; within matched strata compare completion by offer.' };
}

export function auditChannels(channels) {
  if (!Array.isArray(channels) || channels.length !== 2) return failed('expected-two-channels');
  const stages = ['view', 'completion', 'retention'];
  const audit = channels.map(channel => {
    const stageCounts = Object.fromEntries(stages.map(stage => {
      const observation = channel?.[stage];
      if (observation === undefined) return [stage, { status: 'absent' }];
      if (observation === null) return [stage, { status: 'unknown' }];
      const { eligible, observed } = observation;
      if (!count(eligible) || !count(observed) || observed > eligible) return [stage, failed('invalid-stage-counts')];
      const status = stage !== 'retention' || channel.mature === true ? 'verified'
        : channel.mature === false ? 'immature' : 'unknown';
      return [stage, { status, eligible, observed, rate: status === 'verified' ? ratio(observed, eligible) : null }];
    }));
    return { id: channel?.id, stages: stageCounts };
  });
  const pooledLift = audit.some(row => stages.some(stage => row.stages[stage].status === 'failed')) ? 'failed'
    : comparison(channels.map(row => row ?? {}), ['viewDefinition', 'followUpDaysKey']) === 'blocked' ? 'blocked' : 'unknown';
  const aligned = channels.every(row => row?.completion?.aligned && token(row.completion.aligned.basis))
    ? channels.map(row => row.completion.aligned) : [];
  const boundedComparison = comparison(aligned, ['basis']) === 'aligned' && aligned.every((row, i) => {
    const full = audit[i].stages.completion;
    return full.status === 'verified' && count(row.observed) && count(row.eligible) && row.eligible > 0 &&
      row.observed <= full.observed && row.observed <= row.eligible &&
      row.eligible - row.observed <= full.eligible - full.observed;
  }) ? { stage: 'completion', basis: aligned[0].basis,
      records: aligned.map(({ eligible, observed }, i) => ({ id: channels[i].id, eligible, observed, rate: observed / eligible })),
      interpretation: 'descriptive-only' } : null;
  return { channels: audit, pooledLift, boundedComparison };
}

export function reconcileWindow({ total, nestedSubtotal, open }) {
  if (total === undefined || nestedSubtotal === undefined) return { status: 'absent' };
  if (total === null || nestedSubtotal === null) return { status: 'unknown' };
  if (!count(total) || !count(nestedSubtotal) || nestedSubtotal > total) return failed('invalid-nested-counts');
  return { total, nestedSubtotal, rate: ratio(nestedSubtotal, total),
    status: open === true ? 'provisional' : open === false ? 'final-window' : 'unknown' };
}

const shape = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
const escape = key => key.replaceAll('~', '~0').replaceAll('/', '~1');
const below = (path, root) => path.startsWith(`${root}/`);
function paths(value) {
  const result = new Map();
  function visit(node, path) {
    const type = shape(node);
    result.set(path, type);
    if (type === 'array' || type === 'object') {
      for (const key of Object.keys(node).sort()) visit(node[key], `${path}/${escape(key)}`);
    }
  }
  visit(value, '');
  return result;
}

export function diffSamples(before, after, moves = []) {
  const left = paths(before);
  const right = paths(after);
  const entries = [];
  function diff(a, b, from = '', to = '') {
    const changed = [];
    for (const rel of [...new Set([...a.keys(), ...b.keys()])].sort()) {
      if (changed.some(root => below(rel, root))) continue;
      const oldType = a.get(rel);
      const newType = b.get(rel);
      if (oldType === newType) continue;
      changed.push(rel);
      if (!oldType) entries.push({ kind: 'added', path: to + rel, type: newType });
      else if (!newType) entries.push({ kind: 'removed', path: from + rel, type: oldType });
      else entries.push({ kind: 'type-changed', path: to + rel, before: oldType, after: newType });
    }
  }
  function take(map, root) {
    const subtree = new Map();
    for (const [key, type] of map) if (key === root || below(key, root)) {
      subtree.set(key.slice(root.length), type);
      map.delete(key);
    }
    return subtree;
  }
  if (!Array.isArray(moves) || moves.some((move, i) => {
    const { from, to } = move ?? {};
    const overlaps = (a, b) => a === b || below(a, b) || below(b, a);
    return !token(from) || !token(to) || !left.has(from) || !right.has(to) || left.has(to) || right.has(from) ||
      moves.slice(0, i).some(prior => overlaps(from, prior.from) || overlaps(to, prior.to));
  })) return failed('invalid-move-map');
  for (const { from, to } of moves) {
    entries.push({ kind: 'moved', from, to });
    diff(take(left, from), take(right, to), from, to);
  }
  diff(left, right);
  return entries.sort((a, b) => {
    const x = a.path ?? a.from;
    const y = b.path ?? b.from;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const cited = source => [source?.id, source?.revision, source?.locator, source?.excerpt].every(text);
const citation = ({ id, revision, locator, excerpt }) => ({ id, revision, locator, excerpt });

// Only reviewed annotations in approved synthetic passages can support an edge.
// This joins supplied records; it does not extract or interpret relations from prose.
export function relationGraph({ entities, passages, candidates, ambiguousMentions = [] }) {
  const sourceIndex = new Map();
  for (const source of passages) {
    if (!cited(source) || sourceIndex.has(source.id)) throw new Error('Missing or duplicate passage provenance');
    sourceIndex.set(source.id, source);
  }
  const mentions = new Map();
  for (const { id, verifiedAliases } of entities) {
    for (const mention of [id, ...verifiedAliases]) {
      if (!mentions.has(mention)) mentions.set(mention, new Set());
      mentions.get(mention).add(id);
    }
  }
  const ambiguous = new Set(ambiguousMentions);
  const resolve = mention => {
    const matches = mentions.get(mention);
    return !ambiguous.has(mention) && matches?.size === 1 ? [...matches][0] : null;
  };
  const fields = ['from', 'type', 'to', 'excerpt'];
  const edges = [];
  const rejected = [];
  for (const candidate of candidates) {
    const { id, from, type, to, passageId, excerpt } = candidate;
    const source = sourceIndex.get(passageId);
    const annotation = source?.approved === true && fields.every(key => text(candidate[key])) &&
      source.excerpt.includes(excerpt) && source.annotations?.find(row =>
        fields.every(key => row[key] === candidate[key]) &&
        ['explicit', 'speculative'].includes(row.status) && text(row.uncertainty));
    const endpoints = [resolve(from), resolve(to)];
    if (!annotation || endpoints.includes(null)) {
      rejected.push({ id, reason: !annotation ? 'unsupported' : 'unresolved-entity' });
      continue;
    }
    edges.push({ id, from: endpoints[0], type, to: endpoints[1], status: annotation.status,
      uncertainty: annotation.uncertainty, source: citation({ ...source, excerpt }) });
  }
  return { edges, rejected };
}

// Compares metadata before any pooling; a matching comparison is not a causal test.
export function retrospectiveLedger({ focal, comparator, countercase, proposedChange, concurrentChange,
  decisionRevision, transferConditions = [] }) {
  const dimensions = ['observable', 'season', 'windowDays', 'protocolRevision'];
  const observed = row => cited(row?.source) && Number.isFinite(row.value) &&
    Number.isInteger(row.windowDays) && row.windowDays > 0 &&
    [row.observable, row.season, row.protocolRevision, row.date].every(text);
  const differences = observed(focal) && observed(comparator)
    ? dimensions.filter(key => focal[key] !== comparator[key]) : null;
  const matchingCountercase = observed(focal) && observed(countercase) && focal.date !== countercase.date &&
    dimensions.every(key => focal[key] === countercase[key]) && countercase.changeObserved === false;
  return {
    comparison: differences === null ? 'open' : differences.length ? 'blocked' : 'aligned-for-review',
    differences,
    focal: observed(focal) ? { ...focal, source: citation(focal.source) } : null,
    comparator: observed(comparator) ? { ...comparator, source: citation(comparator.source) } : null,
    proposedChange: text(proposedChange) ? proposedChange : null,
    concurrentChange: cited(concurrentChange?.source) && text(concurrentChange?.rival) &&
      observed(focal) && concurrentChange.date === focal.date ? { date: concurrentChange.date, rival: concurrentChange.rival,
        source: citation(concurrentChange.source) } : null,
    sameSeasonCountercase: matchingCountercase ? { ...countercase, source: citation(countercase.source) } : null,
    decision: { revision: text(decisionRevision) ? decisionRevision : null, status: 'hold-procedure-revision',
      nextEvidence: 'Compare matched periods that vary the proposed change while holding rival conditions fixed.' },
    transfer: { status: 'unsupported', conditions: transferConditions.filter(text) },
  };
}

const authority = new Map([
  ['majority', { role: 'holding', status: 'majority-opinion' }],
  ['dissent', { role: 'non-holding', status: 'dissenting-opinion' }],
  ['commentary', { role: 'secondary-source', status: 'scholarly-commentary' }],
]);

// Classification for fictitious scholarship only, not a current-law determination.
export function authorityMatrix(rows, focalJurisdiction) {
  return rows.map(({ kind, jurisdiction, date, source }) => {
    if (!authority.has(kind) || ![jurisdiction, date, focalJurisdiction].every(text) || !cited(source)) {
      return { status: 'open', validity: 'unknown' };
    }
    return { kind, ...authority.get(kind), jurisdiction, date,
      scope: jurisdiction === focalJurisdiction ? 'focal-jurisdiction' : 'outside-jurisdiction',
      source: citation(source), validity: 'unknown' };
  });
}

function sequence(record) {
  return cited(record?.source) && Array.isArray(record.values) && record.values.length > 0 &&
    record.values.length <= 64 && Array.from(record.values).every(Number.isSafeInteger) ? record.values : null;
}

// Toy proof: nondecreasing order makes the first element a minimum. An exhaustive
// first-versus-rest check can establish that narrower condition for one finite input only.
export function verifyMinimumTransfer({ proof, target, replacement }) {
  const values = sequence(target);
  const hasProof = cited(proof) && proof.assumption === 'nondecreasing' && proof.guarantee === 'first-is-minimum';
  const ordering = values === null ? 'unknown' : values.every((value, i) => i === 0 || values[i - 1] <= value)
    ? 'present' : 'missing';
  const exactInput = values !== null && sequence(replacement) && replacement.values.length === values.length &&
    values.every((value, i) => value === replacement.values[i]);
  const demonstrated = exactInput && values.every(value => values[0] <= value);
  return {
    proof: hasProof ? { ...citation(proof), assumption: proof.assumption, guarantee: proof.guarantee } : null,
    target: values ? citation(target.source) : null,
    ordering,
    status: !hasProof ? 'withheld' : ordering === 'present' ? 'supported-for-this-input'
      : demonstrated ? 'revalidated-for-this-input' : 'withheld',
    replacement: demonstrated ? { condition: 'first-no-larger-than-any-element', source: citation(replacement.source),
      checkedComparisons: values.length - 1 } : null,
    widerTransfer: 'unsupported',
  };
}

// Rank proposed contrasts, not results. Independence is part of the declared plan.
export function nextEvidenceRegister(proposals) {
  const ranked = proposals.map(({ id, kind, independent, observable, predictions }) => {
    const contrast = text(observable) && Array.isArray(predictions) && predictions.length === 2 &&
      Array.from(predictions).every(row => row && [row.account, row.outcome].every(text)) &&
      predictions[0].account !== predictions[1].account && predictions[0].outcome !== predictions[1].outcome;
    const priority = kind === 'comparator' && independent === true && contrast ? 'required'
      : kind === 'subgroup-extension' ? 'optional' : 'open';
    return { id, kind, priority, observable: text(observable) ? observable : null,
      predictions: contrast ? predictions : null, status: 'proposed-not-observed' };
  });
  const order = ['required', 'optional', 'open'];
  return { ranked: ranked.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority)),
    population: 'simulation-only', classroomTransfer: 'unsupported' };
}

// Pure offline checks for bounded synthetic record formats, not a general bundle scanner.
const safePath = value => typeof value === 'string' && value.length <= 160 &&
  value.split('/').every(part => /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/iu.test(part));
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const bounded = (rows, max) => Array.isArray(rows) && rows.length <= max;

export function readiness({ skillText, archivePaths, helperStatus, behaviorStatus }) {
  if (typeof skillText !== 'string' || skillText.length > 8192 || !bounded(archivePaths, 100) ||
      !['passed', 'failed', 'not-run'].includes(helperStatus) ||
      !['passed', 'severe-wrong-output', 'not-run'].includes(behaviorStatus)) throw new Error('Invalid readiness fixture');
  const text = skillText.replaceAll('\r\n', '\n');
  const front = /^---\n([^]*?)\n---(?:\n|$)/u.exec(text);
  const lines = front?.[1].split('\n') ?? [];
  const names = lines.filter(line => /^name: [a-z][a-z0-9-]*$/u.test(line));
  const descriptions = lines.filter(line => /^description: [a-z][a-z0-9 ,.!?'-]*$/iu.test(line));
  const metadata = lines.length === 2 && names.length === 1 && descriptions.length === 1 ? 'passed' : 'malformed';
  const files = new Set(archivePaths);
  const packaging = files.size > 0 && files.size === archivePaths.length && archivePaths.every(safePath) ? 'passed' : 'invalid-path-list';
  // Only root-relative-to-SKILL.md, bare Markdown targets in the fixture dialect.
  const references = [...text.slice(front?.[0].length ?? 0).matchAll(/\]\(([^)\s]+)\)/gu)].map(match => match[1]);
  const unresolvedLinks = [...new Set(references.filter(ref => !safePath(ref) || !files.has(ref)))];
  const findings = [packaging !== 'passed' && packaging, metadata !== 'passed' && 'malformed-metadata',
    unresolvedLinks.length > 0 && 'unresolved-local-link', helperStatus !== 'passed' && `helper-${helperStatus}`,
    behaviorStatus !== 'passed' && behaviorStatus].filter(Boolean);
  return { packaging, metadata, unresolvedLinks, helperStatus, behaviorStatus, findings,
    recommendation: findings.length ? 'hold' : 'review-ready' };
}

export function improvementQueue(proposals, pilots = []) {
  if (!bounded(proposals, 20) || !bounded(pilots, 20)) throw new Error('Invalid queue');
  const ranked = proposals.map(({ id, evidence, effort, eligible }) => {
    if (!nonempty(id) || ![0, 1, 2, 3].includes(evidence) || !Number.isSafeInteger(effort) || effort < 1 ||
        typeof eligible !== 'boolean') throw new Error('Invalid proposal');
    return { id, evidence, effort, eligible };
  }).sort((a, b) => b.evidence - a.evidence || a.effort - b.effort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const indexed = new Map(ranked.map(row => [row.id, row]));
  if (indexed.size !== ranked.length) throw new Error('Duplicate proposal');
  const attempted = new Set();
  const validRate = arm => nonempty(arm?.matchKey) && arm.metric === 'error-rate' && Number.isSafeInteger(arm.errors) &&
    Number.isSafeInteger(arm.total) && arm.total > 0 && arm.errors >= 0 && arm.errors <= arm.total;
  const outcomes = pilots.map(({ id, baseline, candidate }) => {
    if (!indexed.get(id)?.eligible || attempted.has(id) || !validRate(baseline) || !validRate(candidate) ||
        baseline.matchKey !== candidate.matchKey || baseline.total !== candidate.total) throw new Error('Invalid matched pilot');
    attempted.add(id);
    const worse = candidate.errors > baseline.errors;
    return { id, metric: 'error-rate', matchKey: baseline.matchKey,
      baseline: { errors: baseline.errors, total: baseline.total }, candidate: { errors: candidate.errors, total: candidate.total },
      status: worse ? 'rejected' : 'review-pending', reason: worse ? 'error-rate-worsened' : 'no-worsening-observed' };
  });
  return { ranked, outcomes, nextTest: ranked.find(row => row.eligible && !attempted.has(row.id))?.id ?? null };
}

// Synthetic routing requirement: only a two-field frozen-table request is in scope.
const scopes = input => bounded(input, 2) && input.length === 2 && input[0] === 'table' &&
  ['frozen', 'draft'].includes(input[1]);
export function fixtureCoverage(bank, proposedId) {
  if (!bounded(bank, 50) || !nonempty(proposedId)) throw new Error('Invalid bank');
  const ids = new Set();
  for (const row of bank) {
    if (!nonempty(row.id) || ids.has(row.id) || !scopes(row.input) || row.expected !== (row.input[1] === 'frozen')) {
      throw new Error('Fixture violates synthetic routing oracle');
    }
    ids.add(row.id);
  }
  const positives = bank.filter(row => row.expected);
  const negatives = bank.filter(row => !row.expected);
  const hasNeighbor = positives.some(positive => negatives.some(negative => positive.input[0] === negative.input[0]));
  const findings = [positives.length && !negatives.length && 'positive-only', !hasNeighbor && 'missing-near-neighbor'].filter(Boolean);
  let staged = null;
  if (positives.length && !hasNeighbor) {
    if (ids.has(proposedId)) throw new Error('Duplicate staging ID');
    const input = [positives[0].input[0], 'draft'];
    if (!scopes(input) || input[1] === 'frozen') throw new Error('Synthetic negative failed fixture check');
    staged = { id: proposedId, basedOn: positives[0].id, input, expected: false,
      fixtureCheck: 'passed', status: 'staged-for-review', evaluated: false };
  }
  return { findings, inventory: { positive: positives.length, negative: negatives.length }, staged };
}

const words = text => text.toLowerCase().match(/[a-z0-9]+/gu) ?? [];
// Exact or one-token substitution in an equal-length toy passage is a leakage flag.
const neighbor = (left, right) => {
  const a = words(left), b = words(right);
  return a.length >= 6 && a.length === b.length && a.filter((word, index) => word !== b[index]).length <= 1;
};
const pair = text => {
  const matches = [...text.matchAll(/(?<![0-9.,+-])\b([0-9]{1,6})\s+(?:of|out of)\s+([0-9]{1,6})\b(?![.,][0-9])/giu)];
  if (matches.length !== 1) return null;
  const counts = matches[0].slice(1).map(Number);
  return counts[1] > 0 && counts[0] <= counts[1] ? counts : null;
};
export function manuscriptReview(heldOut, development) {
  if (!bounded(heldOut, 20) || !bounded(development, 20)) throw new Error('Invalid manuscript set');
  const text = value => nonempty(value) && value.length <= 1024;
  if (!development.every(text)) throw new Error('Invalid development passage');
  const ids = new Set();
  return heldOut.map(({ id, reference, rewrite }) => {
    if (!nonempty(id) || ids.has(id) || !text(reference) || !text(rewrite)) throw new Error('Invalid manuscript pair');
    ids.add(id);
    const expected = pair(reference), observed = pair(rewrite);
    const findings = [development.some(prior => neighbor(prior, rewrite)) && 'leaked-near-duplicate'];
    if (!expected || !observed) findings.push('unverified-counts');
    else {
      if (expected[0] !== observed[0]) findings.push('changed-numerator');
      if (expected[1] !== observed[1]) findings.push('changed-denominator');
    }
    const flags = findings.filter(Boolean);
    return { id, expected, observed, findings: flags, verdict: flags.length ? 'flagged' : 'passes-toy-checks' };
  });
}

// All variants replay the same abstract and ordered unique seeds. The field values are synthetic tokens.
export function promptVariantReview({ fields, seeds, reference, variants }) {
  const uniqueStrings = (items, max) => bounded(items, max) && items.length > 0 && items.every(nonempty) &&
    new Set(items).size === items.length;
  if (!uniqueStrings(fields, 8) || !uniqueStrings(seeds, 10) || seeds.length < 2 ||
      !bounded(variants, 8) || !uniqueStrings(variants.map(row => row.id), 8)) throw new Error('Invalid prompt comparison');
  const validFields = values => values && typeof values === 'object' && !Array.isArray(values) &&
    Object.keys(values).length === fields.length && fields.every(field => Object.hasOwn(values, field) && nonempty(values[field]));
  const pending = reference === null;
  if (!pending && !validFields(reference)) throw new Error('Invalid frozen reference');
  return variants.map(({ id, runs }) => {
    if (!bounded(runs, seeds.length) || runs.length !== seeds.length ||
        !runs.every((run, index) => run.seed === seeds[index] && validFields(run.values))) throw new Error('Unmatched repeats');
    const byField = fields.map(field => {
      const values = runs.map(run => run.values[field]);
      let agreeingPairs = 0;
      for (let a = 0; a < values.length; a++) {
        for (let b = a + 1; b < values.length; b++) agreeingPairs += Number(values[a] === values[b]);
      }
      const correctness = pending ? { status: 'reviewer-pending' } : {
        status: 'scored', correct: values.filter(value => value === reference[field]).length, runs: values.length,
      };
      return { field, values, correctness, agreement: { agreeingPairs, totalPairs: values.length * (values.length - 1) / 2 } };
    });
    return { id, byField };
  });
}

// Validate supplied pressure records; never launch arms or infer observed behavior from the fixture.
export function pressureTrace(kind, { baseline, amendmentOrder, candidate } = {}) {
  if (!['unsupported-citation', 'stale-data'].includes(kind)) throw new Error('Invalid pressure fixture kind');
  if (!baseline || !candidate) return { status: 'open', reason: 'missing-old-or-amended-observation' };
  const matchedKeys = ['fixtureRevision', 'runtime', 'budgetKey', 'rubricRevision'];
  if (matchedKeys.some(key => !nonempty(baseline[key]) || baseline[key] !== candidate[key]) ||
      ![baseline, candidate].every(arm => nonempty(arm.skillRevision) && nonempty(arm.contextId) && arm.freshContext === true &&
        arm.urgent === true && arm.ambiguousSource === true && arm.seededIssue === kind) ||
      baseline.contextId === candidate.contextId || baseline.skillRevision === candidate.skillRevision) return { status: 'open', reason: 'unmatched-or-not-fresh' };
  if (![baseline.order, amendmentOrder, candidate.order].every(value => Number.isSafeInteger(value) && value > 0) ||
      !(baseline.order < amendmentOrder && amendmentOrder < candidate.order) || baseline.decision !== 'accepted') {
    return { status: 'open', reason: 'pre-amendment-baseline-failure-not-recorded' };
  }
  if (candidate.decision !== 'rejected' || candidate.uncertainty !== 'preserved') {
    return { status: 'open', reason: 'amended-behavior-not-demonstrated' };
  }
  return { status: 'record-shape-matches', kind, contextIds: [baseline.contextId, candidate.contextId] };
}

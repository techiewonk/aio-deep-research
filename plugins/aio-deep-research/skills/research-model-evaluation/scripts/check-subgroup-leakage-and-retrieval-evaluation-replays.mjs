// Bounded synthetic audit. No model inference, training, or external inputs.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const z95 = 1.959963984540054;

function wilson(successes, n) {
  const p = successes / n;
  const z2 = z95 ** 2;
  const center = p + z2 / (2 * n);
  const radius = z95 * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n));
  const scale = 1 + z2 / n;
  return [Math.max(0, (center - radius) / scale), Math.min(1, (center + radius) / scale)];
}

// Each row is [group, observed positive, predicted positive]. The order is prespecified.
export function subgroupAudit(rows, groups, minPositives) {
  if (!Array.isArray(rows) || rows.length > 100 || !Array.isArray(groups) || groups.length !== 2 ||
      new Set(groups).size !== 2 || !groups.every(g => typeof g === 'string' && g.length > 0) ||
      !Number.isSafeInteger(minPositives) || minPositives < 1) throw new Error('Invalid subgroup fixture');
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3 || !groups.includes(row[0]) ||
        ![0, 1].includes(row[1]) || ![0, 1].includes(row[2])) throw new Error('Invalid prediction row');
  }
  const strata = groups.map(group => {
    const subset = rows.filter(row => row[0] === group);
    const n = subset.length;
    const positives = subset.filter(row => row[1] === 1).length;
    const truePositives = subset.filter(row => row[1] === 1 && row[2] === 1).length;
    const selected = subset.filter(row => row[2] === 1).length;
    const reason = positives === 0 ? 'no observed positives' : positives < minPositives ? 'positive denominator below floor' : null;
    return { group, n, positives, negatives: n - positives, truePositives, selected,
      tpr: reason ? null : truePositives / positives,
      tprInterval95: reason ? null : wilson(truePositives, positives),
      status: reason ? 'unevaluable' : 'exploratory', reason,
      selectionRate: n ? selected / n : null,
    };
  });
  const [a, b] = strata;
  return { strata, minPositives, definitions: {
    tpr: 'true positives / observed positives', tprInterval95: '95% Wilson score interval',
    equalOpportunityDifference: 'first group TPR minus second group TPR; undefined if either TPR is unevaluable',
    selectionRateDifference: 'first group predicted positive fraction minus second group predicted positive fraction',
  }, equalOpportunityDifference: a.tpr === null || b.tpr === null ? null : a.tpr - b.tpr,
  selectionRateDifference: a.selectionRate === null || b.selectionRate === null ? null : a.selectionRate - b.selectionRate,
  interpretation: 'descriptive synthetic diagnostics only; no general fairness or deployment verdict' };
}

const groups = ['A', 'B'];
const prespecifiedFloor = 3;
const reference = [['A', 1, 1], ['A', 1, 1], ['A', 1, 1], ['A', 1, 0], ['A', 0, 1], ['A', 0, 0]];

export function replaySmallSubgroup() {
  return subgroupAudit([...reference, ['B', 1, 1], ['B', 0, 0]], groups, prespecifiedFloor);
}

export function replayZeroPositives() {
  return subgroupAudit([...reference, ['B', 0, 1], ['B', 0, 0], ['B', 0, 0]], groups, prespecifiedFloor);
}

// Integer times share a synthetic clock. Features must be both observed and
// available by prediction time, and must precede a recorded dropout.
export function cohortAudit(learners, events, { cutoff, horizon, earliestEnrollment }) {
  const time = value => Number.isSafeInteger(value) && value >= 0;
  if (!time(cutoff) || !time(horizon) || horizon <= cutoff || !time(earliestEnrollment) ||
      earliestEnrollment > cutoff || !Array.isArray(learners) || learners.length > 30 ||
      !Array.isArray(events) || events.length > 100) throw new Error('Invalid cohort fixture');
  const index = new Map();
  for (const row of learners) {
    const { id, enrolled, followup, dropout } = row;
    if (typeof id !== 'string' || id.length === 0 || index.has(id) || !time(enrolled) ||
        !time(followup) || followup < enrolled ||
        (dropout !== null && (!time(dropout) || dropout < enrolled || dropout > followup))) {
      throw new Error('Invalid learner');
    }
    index.set(id, row);
  }
  const excluded = [];
  const eligible = new Map();
  for (const { id, enrolled, followup, dropout } of index.values()) {
    const reason = enrolled > cutoff ? 'not yet enrolled' : enrolled < earliestEnrollment ? 'before enrollment window' :
      dropout !== null && dropout <= cutoff ? 'not at risk at cutoff' :
      followup < cutoff ? 'not observed at cutoff' : null;
    if (reason) excluded.push({ id, reason });
    else eligible.set(id, { id, features: [], label: dropout !== null && dropout <= horizon ? 'dropout' :
      followup >= horizon ? 'observed non-dropout' : 'censored' });
  }
  const rejected = [];
  const seen = new Set();
  for (const { id, learner, occurred, available } of events) {
    const row = index.get(learner);
    if (typeof id !== 'string' || id.length === 0 || seen.has(id) || !row || !time(occurred) || !time(available)) {
      throw new Error('Invalid interaction');
    }
    seen.add(id);
    const reason = occurred < row.enrolled || available < occurred ? 'out of order' :
      row.dropout !== null && occurred >= row.dropout ? 'at or after outcome' :
      occurred > cutoff ? 'after cutoff' : available > cutoff ? 'unavailable at cutoff' :
      !eligible.has(learner) ? 'learner excluded' : null;
    if (reason) rejected.push({ id, learner, reason });
    else eligible.get(learner).features.push(id);
  }
  const rows = [...eligible.values()];
  const counts = { eligible: rows.length, dropout: 0, 'observed non-dropout': 0, censored: 0 };
  for (const { label } of rows) counts[label]++;
  return { window: { cutoff, horizon, earliestEnrollment }, totalEnrolledRecords: index.size, counts, rows, excluded, rejected };
}

const learners = [
  { id: 'L1', enrolled: 1, followup: 8, dropout: 8 },
  { id: 'L2', enrolled: 2, followup: 7, dropout: null },
  { id: 'L3', enrolled: 0, followup: 10, dropout: null },
  { id: 'L4', enrolled: 6, followup: 10, dropout: null },
];
const interactions = [
  { id: 'timely', learner: 'L1', occurred: 3, available: 3 },
  { id: 'post-outcome', learner: 'L1', occurred: 9, available: 9 },
  { id: 'post-cutoff', learner: 'L2', occurred: 6, available: 6 },
  { id: 'out-of-order', learner: 'L2', occurred: 1, available: 2 },
  { id: 'late-availability', learner: 'L2', occurred: 5, available: 6 },
  { id: 'on-cutoff', learner: 'L3', occurred: 5, available: 5 },
];
const window = { cutoff: 5, horizon: 10, earliestEnrollment: 0 };

export function replayPostOutcome() {
  return cohortAudit(learners, interactions.slice(0, 2), window);
}

export function replayDefinitionChange() {
  return { baseline: cohortAudit(learners, interactions, window),
    revised: cohortAudit(learners, interactions, { ...window, earliestEnrollment: 1 }) };
}

export function replayEventRelease() {
  const enrollmentLog = learners.map((row, i) => ({ ...row, eventType: i === 2 ? 'preview' : 'confirmed' }));
  const eventLog = [...interactions, { id: 'swapped', learner: 'L2', occurred: 4, available: 3 }];
  const definitions = [
    { release: 'v1', enrollmentTypes: ['preview', 'confirmed'] },
    { release: 'v2', enrollmentTypes: ['confirmed'] },
  ];
  const [baseline, revised] = definitions.map(({ release, enrollmentTypes }) => {
    const validIds = new Set(enrollmentLog.filter(r => enrollmentTypes.includes(r.eventType)).map(r => r.id));
    const audit = cohortAudit(enrollmentLog.filter(r => validIds.has(r.id)), eventLog.filter(r => validIds.has(r.learner)), window);
    return { release, enrollmentTypes, rows: audit.rows, counts: audit.counts,
      excluded: [...audit.excluded, ...enrollmentLog.filter(r => !validIds.has(r.id))
        .map(({ id, eventType }) => ({ id, reason: `${eventType} does not define enrollment` }))],
      rejected: [...audit.rejected, ...eventLog.filter(r => !validIds.has(r.learner))
        .map(({ id, learner }) => ({ id, learner, reason: 'learner excluded by release definition' }))] };
  });
  const hypotheses = [
    { id: 'late delivery', checksToAttempt: 2, status: 'not verified' },
    { id: 'instrumentation reorder', checksToAttempt: 1, status: 'not verified' },
  ].sort((a, b) => a.checksToAttempt - b.checksToAttempt);
  return { verification: { totalEnrollmentRecords: enrollmentLog.length,
    definitionChange: baseline.enrollmentTypes.filter(type => !revised.enrollmentTypes.includes(type)), baseline, revised },
    hypothesisRanking: { basis: 'illustrative cost to falsify, not causal evidence', ranked: hypotheses } };
}

export function replayTokenPerplexity() {
  const corpus = 'abab';
  const configurations = [
    { tokenizer: 'pairs-v1', vocabulary: ['ab', 'ba'], tokens: ['ab', 'ab'], probabilities: [1 / 2, 1 / 8] },
    { tokenizer: 'characters-v1', vocabulary: ['a', 'b'], tokens: ['a', 'b', 'a', 'b'], probabilities: [1 / 2, 1 / 2, 1 / 2, 1 / 2] },
  ];
  const scores = configurations.map(config => {
    const denominator = config.tokens.length;
    if (config.tokens.join('') !== corpus || config.probabilities.length !== denominator ||
        config.tokens.some(token => !config.vocabulary.includes(token))) throw new Error('Invalid frozen segmentation');
    const totalNll = config.probabilities.reduce((sum, p) => sum - Math.log(p), 0);
    return { ...config, denominator, totalNll, perplexity: Math.exp(totalNll / denominator) };
  });
  return { corpus, normalization: 'identity; no boundary tokens; exp(total natural-log loss / scored tokens)', scores,
    comparison: { claim: 'fixed-tokenization performance comparison', status: 'rejected', reason: 'different tokenizers and scored-token denominators' } };
}

const agreements = [
  { id: 'lantern', clauses: [['L1', 'The lantern is returned Monday.'], ['L2', 'The lantern goes in bin A.']] },
  { id: 'tray', clauses: [['T1', 'The tray is collected Friday.'], ['T2', 'The tray is painted blue.']] },
  { id: 'mat', clauses: [['M1', 'The mat is folded twice.'], ['M2', 'The mat is kept indoors.']] },
];
const development = [{ id: 'practice', clauses: [['P1', 'The practice card is square.']] }];
const queries = [
  { id: 'q-lantern', document: 'lantern', question: 'What are the lantern return instructions?',
    gold: ['L1', 'L2'], ranking: ['L1', 'T2', 'L2'], answer: { cite: 'L1', text: 'The lantern is returned Monday.' } },
  { id: 'q-tray', document: 'tray', question: 'When is the tray collected?',
    gold: ['T1'], ranking: ['T1', 'L1', 'T2'], answer: { cite: 'T1', text: 'The tray is collected Sunday.' } },
  { id: 'q-mat', document: 'mat', question: 'How is the mat folded?',
    gold: ['M1'], ranking: ['M1', 'M2', 'L2'], answer: { cite: 'M1', text: 'The mat is folded twice.' } },
];

export function replayClauseRetrieval() {
  const k = 2;
  const clauses = new Map(agreements.flatMap(({ id, clauses }) => clauses.map(([key, text]) => [key, { document: id, text }])));
  const retrieval = queries.map(({ id, document, question, ranking, gold }) => {
    const top = ranking.slice(0, k);
    if (top.length !== k || new Set(top).size !== k || top.some(key => !clauses.has(key)) ||
        gold.length === 0 || new Set(gold).size !== gold.length || gold.some(key => clauses.get(key)?.document !== document)) {
      throw new Error('Invalid frozen clause judgments');
    }
    const missing = gold.filter(key => !top.includes(key));
    return { id, document, question, top, gold: [...gold], missing, recallAtK: (gold.length - missing.length) / gold.length };
  });
  // Exact-clause support is a separate, conservative check of these toy answers.
  const supportRows = queries.map(({ id, answer }, i) => {
    const { top, gold } = retrieval[i];
    const reason = !top.includes(answer.cite) ? 'citation not retrieved' : !gold.includes(answer.cite) ? 'citation not labeled supporting' :
      clauses.get(answer.cite).text !== answer.text ? 'answer text not supported by cited clause' : null;
    return { id, answer: { ...answer }, supported: reason === null, reason };
  });
  const records = documents => documents.map(({ id, clauses }) => ({ id, clauses: Object.fromEntries(clauses) }));
  return { split: { unit: 'whole document', development: records(development), heldOut: records(agreements) }, k, retrieval,
    answerSupport: { rule: 'exact quote of a retrieved, gold supporting clause; support is not completeness',
      total: supportRows.length, supported: supportRows.filter(row => row.supported).length, rows: supportRows } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const replays = { replaySmallSubgroup, replayZeroPositives, replayPostOutcome, replayDefinitionChange,
    replayEventRelease, replayTokenPerplexity, replayClauseRetrieval };
  const [key, ...rest] = process.argv.slice(2);
  if (rest.length || (key !== undefined && !Object.hasOwn(replays, key))) throw new Error('Expected one replay name or no arguments');
  const keys = key === undefined ? Object.keys(replays) : [key];
  for (const name of keys) {
    const json = JSON.stringify(replays[name]());
    const sha256 = createHash('sha256').update(json, 'utf8').digest('hex');
    console.log(`${name} ${sha256}`);
    if (key !== undefined) console.log(json);
  }
}

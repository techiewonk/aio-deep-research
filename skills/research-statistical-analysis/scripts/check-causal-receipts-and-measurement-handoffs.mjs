import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { alignScores } from './check-revision-keyed-score-handoff.mjs';

export { alignScores };

export function readFixture() {
  const md = readFileSync(new URL('../assets/causal-receipts-and-measurement-handoffs.md', import.meta.url), 'utf8');
  const [, json] = md.replaceAll('\r\n', '\n').match(/^```analysis-05-v1\n([\s\S]+?)\n```$/m);
  return { data: JSON.parse(json), sha256: createHash('sha256').update(json).digest('hex') };
}

const mean = xs => xs.reduce((a, x) => a + x, 0) / xs.length;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function timing({ periods, target, plan, rows, implementations }) {
  const early = rows.early;
  const baseline = periods[periods.indexOf(early.at) - 1];
  return Object.fromEntries(Object.entries(implementations).map(([name, implementation]) => {
    const run = { periods, ...implementation };
    const change = ({ points }) => points[run.periods.indexOf(target)] - points[run.periods.indexOf(baseline)];
    const ineligible = run.ids.filter(id => !Object.hasOwn(rows, id) || rows[id].at !== null);
    const mismatches = [
      ...(plan.clock === run.clock && same(periods, run.periods) ? [] : ['clock']),
      ...(same(plan.ids, run.ids) && !ineligible.length ? [] : ['comparison']),
    ];
    return [name, { target, plan, run, ineligible, mismatches,
      recordedContrast: change(early) - mean(run.ids.map(id => change(rows[id]))),
      causalWording: 'blocked', status: mismatches.length ? 'held' : 'contract-matched' }];
  }));
}

function instruments({ blocks, cases, strengthScreen, ...design }) {
  const firstStage = mean(blocks.map(([x]) => x));
  const reducedForm = mean(blocks.map(([, y]) => y));
  const stageSE2 = blocks.reduce((sum, [x]) => sum + (x - firstStage) ** 2, 0) / (blocks.length * (blocks.length - 1));
  const stageF = stageSE2 > 0 ? firstStage ** 2 / stageSE2 : null;
  return Object.fromEntries(Object.entries(cases).map(([name, { exclusion, covariances }]) => {
    const findings = [
      ...(stageF !== null && stageF >= strengthScreen ? [] : ['first-stage-screen-not-met']),
      ...(exclusion ? [] : ['unsupported-exclusion']),
      ...(covariances.includes(design.requiredCovariance) ? [] : ['unsupported-covariance']),
    ];
    return [name, { ...design, covariances, exclusion, firstStage, reducedForm, stageF, strengthScreen, findings,
      inferentialPoint: null, uncertainty: null, causalWording: 'blocked' }];
  }));
}

function cutoff({ cutoff, scores, densityEvidence }) {
  const counts = [scores.filter(x => x < cutoff).length, scores.filter(x => x >= cutoff).length];
  return { counts, findings: densityEvidence === null ? ['missing-density-check'] : [], causalWording: 'blocked' };
}

function interruption({ rows, expectedRecoveryWeeks, interval, margin }) {
  const baseline = rows.filter(r => r.window === 'baseline');
  const interrupted = rows.filter(r => r.window === 'interruption');
  const recovery = rows.filter(r => r.window === 'recovery');
  const estimate = mean(interrupted.map(r => r.count)) - mean(baseline.map(r => r.count));
  const findings = [
    ...(interrupted.some(r => r.concurrent === 'holiday') ? ['holiday-overlap'] : []),
    ...(recovery.length === expectedRecoveryWeeks ? [] : ['incomplete-recovery']),
    ...(interval[0] > -margin && interval[1] < margin ? [] : ['low-precision']),
  ];
  return { estimate, interval, margin, findings, decision: findings.length ? 'inconclusive' : 'within-margin-toy' };
}

function calibration({ calibrationRevision, scope, slice, queries }) {
  const support = [slice[0][0], slice.at(-1)[0]];
  return { calibrationRevision, scope, support, slice, queries: queries.map(proxy => {
    const exact = slice.find(([x]) => x === proxy);
    if (exact) return { proxy, referenceTarget: exact[1], estimatedTarget: exact[1], status: 'reference-match' };
    const hi = slice.findIndex(([x]) => x > proxy);
    if (hi < 1) return { proxy, referenceTarget: null, estimatedTarget: null, status: 'outside-support' };
    const [[x0, y0], [x1, y1]] = slice.slice(hi - 1, hi + 1);
    return { proxy, referenceTarget: null, estimatedTarget: y0 + (proxy - x0) * (y1 - y0) / (x1 - x0), status: 'interpolated' };
  }) };
}

function allocation({ unit, planned, batches, exclusions }) {
  const rows = batches.flatMap(([arm, lo, hi]) => Array.from({ length: hi - lo + 1 }, (_, i) => [`r${lo + i}`, arm]));
  const eligible = rows.filter(([id]) => !exclusions.includes(id));
  const observed = ['C', 'T'].map(arm => eligible.filter(([, a]) => a === arm).length);
  const findings = [];
  if (new Set(rows.map(([id]) => id)).size !== rows.length) findings.push('duplicate-unit');
  if (!same(planned, observed) || observed[0] + observed[1] !== eligible.length) findings.push('sample-ratio-mismatch');
  return { unit, planned, assignedBeforeExclusions: rows.length, exclusions, observed, findings,
    outcomeInterpretation: findings.length ? 'held' : 'allocation-only-pass' };
}

function eventAudit({ revision, referenceRevision, min, rows, edges, backgrounds }) {
  const unique = new Map();
  for (const [id, value] of rows) if (!unique.has(id)) unique.set(id, value);
  const accepted = [...unique.values()].filter(value => value >= min);
  const bins = edges.slice(1).map((hi, i) => accepted.filter(x => x >= edges[i] && x < hi).length);
  const comparisons = Object.fromEntries(Object.entries(backgrounds).map(([name, background]) => {
    const findings = [];
    if (!same(edges, background.edges)) findings.push('bin-boundary-mismatch');
    if (bins.length !== background.bins.length) findings.push('bin-shape-mismatch');
    return [name, { findings, fit: findings.length ? 'blocked' : 'not-run' }];
  }));
  return { revision, referenceRevision, input: rows.length, duplicates: rows.length - unique.size,
    rejected: unique.size - accepted.length, accepted: accepted.length, bins, comparisons };
}

export function surveyAudit({ cycles, construct, external }) {
  const wrongWeightCycles = cycles.filter(c => c.required !== c.applied || !c.strata || !c.psu).map(c => c.id);
  const findings = [
    ...(wrongWeightCycles.length ? ['weight-or-design-mismatch'] : []),
    ...(construct !== external ? ['different-external-construct'] : []),
  ];
  return { cycles, wrongWeightCycles, construct, external, findings, populationConclusion: null };
}

function classification({ tp, fn, tn, fp, baseRates }) {
  const divide = (a, b) => b === 0 ? null : a / b;
  const positive = tp + fn, negative = tn + fp;
  const sensitivity = divide(tp, positive), specificity = divide(tn, negative);
  const falsePositiveRate = specificity === null ? null : 1 - specificity;
  const lrPositive = sensitivity === null || falsePositiveRate === null ? null : divide(sensitivity, falsePositiveRate);
  return { positive, negative, sensitivity, specificity, lrPositive, lrStatus: lrPositive === null ? 'undefined' : 'defined',
    scenarios: baseRates.map(p => {
      const numerator = sensitivity === null ? null : sensitivity * p;
      const denominator = numerator === null || falsePositiveRate === null ? null : numerator + falsePositiveRate * (1 - p);
      return { p, numerator, denominator, ppv: denominator === null ? null : divide(numerator, denominator) };
    }) };
}

function mixture({ refs: [[a,c],[b,d]], observed: [x,y] }) {
  const determinant = a*d - b*c;
  if (determinant === 0) return { determinant, fractions: null, residual: null, status: 'not-identifiable' };
  const fractions = [(d*x - b*y) / determinant, (a*y - c*x) / determinant];
  const [u, v] = fractions;
  const residual = Math.hypot(x - (a*u + b*v), y - (c*u + d*v));
  if (Math.min(u, v) < 0 || Math.abs(u + v - 1) > 1e-10) return { determinant, fractions: null, residual, status: 'outside-simplex' };
  return { determinant, fractions, residual, status: 'identified-toy' };
}

export function replay({ data: d, sha256 } = readFixture()) {
  return { revision: d.revision, sha256, did: timing(d.did), iv: instruments(d.iv), rd: cutoff(d.rd),
    weekly: interruption(d.weekly), proxy: calibration(d.proxy), allocation: allocation(d.allocation),
    events: eventAudit(d.events), survey: surveyAudit(d.survey),
    scores: Object.fromEntries(Object.entries(d.scores.labels).map(([name, labels]) => [name, alignScores(d.scores, labels)])),
    metrics: classification(d.metrics), mixture: Object.fromEntries(Object.entries(d.mixture).map(([name, value]) => [name, mixture(value)])),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(replay(), null, 2));
}

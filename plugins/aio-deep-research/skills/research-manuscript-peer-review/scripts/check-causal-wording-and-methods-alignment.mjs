import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Fixed-fixture replay only: no input filenames, stdin, or external records.
const asset = new URL('../assets/causal-wording-and-methods-alignment.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').replaceAll('\r\n', '\n')
  .matchAll(/^```review-fixture\.json\n([\s\S]*?)^```$/gm)];
if (blocks.length !== 1) throw new Error('Expected exactly one review fixture');
const body = blocks[0][1];
const f = JSON.parse(body);
const fixtureSha256 = createHash('sha256').update(body).digest('hex');
const findings = {};
function finding(id, locators, details) {
  findings[id] = {
    status: 'open',
    evidence: locators.map(locator => ({ locator, value: f[locator] })),
    ...details,
  };
}
const memo = f['design.Memo'];
const methods = f['draft.Methods'];
const estimator = f['analysis.Estimator'];
const results = f['draft.Results'];
const main = f['analysis.Table1.main'];
const restricted = f['analysis.Table1.restricted'];
const preserves = ['estimand', 'population', 'outcome', 'unit', 'assumptions'];
const aligned = preserves.every(key => JSON.stringify(memo[key]) === JSON.stringify(methods[key]));

if (methods.estimand !== results.estimand) {
  finding('estimand-label', ['design.Memo', 'draft.Methods', 'draft.Results', 'analysis.Table1.main'], {
    methodsMatchDesign: aligned,
    effectLanguage: aligned
      ? `Target the average treatment effect on the treated (${methods.estimand}): ${methods.population}; outcome: ${methods.outcome}, measured in ${methods.unit}. Do not claim a population-wide effect or interpret the current estimate causally.`
      : 'Reconcile Methods with the design memo before proposing effect language.',
    closureCheck: 'Align the Results label, target population, measurement and assumptions to the memo and check the fitted comparison separately.',
  });
}
if (!memo.eligibleComparators.includes(estimator.comparator)) {
  finding('comparison-eligibility', ['design.Memo', 'analysis.Estimator'], {
    refereeObjection: 'An already-adopting comparison can include effects of its own adoption, biasing the contrast intended to represent untreated changes.',
    causalInterpretation: 'withheld',
    closureCheck: 'Verify eligibility within the specified window on fitted comparison rows, then rerun or document and justify a different design.',
  });
}
if (main.sample !== restricted.sample || main.n !== restricted.n) {
  finding('sample-shift', ['draft.Results', 'analysis.Table1.main', 'analysis.Table1.restricted'], {
    interpretation: 'separate restricted-sample comparison',
    sameEstimandRobustness: 'withheld',
    closureCheck: 'Label both targets separately or show a sensitivity analysis on the original target with comparable support.',
  });
}
const secondary = f['analysis.Table2.secondary'];
const benchmark = f['design.PracticalBenchmark'];
if (f['draft.SecondaryResults'].magnitudeClaim === 'large' && secondary.unit === benchmark.unit &&
    Math.max(...secondary.interval.map(Math.abs)) < benchmark.minimum) {
  finding('magnitude', ['draft.SecondaryResults', 'analysis.Table2.secondary', 'design.PracticalBenchmark'], {
    intervalExcludesZero: secondary.interval[0] > 0 || secondary.interval[1] < 0,
    interpretation: 'precise but small against the supplied practical benchmark',
    closureCheck: 'Report estimate and interval alongside the practical benchmark, without calling it large.',
  });
}
if (secondary.outcome !== f['analysis.ReplicationNote'].outcome) {
  finding('replication-outcome', ['analysis.Table2.secondary', 'analysis.ReplicationNote'], {
    directReplication: 'withheld',
    closureCheck: 'Check the same outcome definition or label the renewal analysis as a distinct outcome comparison.',
  });
}
if (results.mechanismClaim && f['analysis.MechanismChecks'].performed.length === 0) {
  finding('mechanism', ['draft.Results', 'analysis.Table1.main', 'analysis.MechanismChecks'], {
    intervalSpansZero: main.interval[0] < 0 && main.interval[1] > 0,
    interpretation: `The recorded estimate is ${main.estimate} ${main.unit} (${main.level}% interval ${main.interval.join(' to ')} ${main.unit}). The interval spans zero; reminders are an untested hypothesis.`,
    closureCheck: 'Retain the units and interval; remove the mechanism claim or assess it using located mechanism evidence.',
  });
}
const intro = f['draft.Introduction'];
const completeBody = f['draft.Body'];
const nearest = f['nearestStudy.Methods'];
if (completeBody.status === 'complete' &&
    (intro.estimand !== completeBody.estimand || intro.population !== completeBody.population)) {
  finding('intro-scope', ['draft.Introduction', 'draft.Body'], {
    boundedFraming: `Frame the question around ${completeBody.population} (${completeBody.estimand}), not all branches.`,
    closureCheck: 'Compare the revised introduction to the completed body and the design target.',
  });
}
if (completeBody.status === 'complete' && intro.novelMethod === completeBody.method && completeBody.method === nearest.method) {
  finding('shared-method', ['draft.Introduction', 'draft.Body', 'nearestStudy.Methods'], {
    boundedFraming: `Describe an application to ${completeBody.setting}; the nearest supplied study uses the same method at the ${nearest.setting}. Do not assert novelty from this comparison alone.`,
    closureCheck: 'Remove the shared method as a novelty claim or substantiate a specific difference.',
  });
}
const policy = f['suppliedPolicy.AbstractRule'];
if (policy.countRule !== 'whitespace-separated tokens') throw new Error('Unsupported fixture word-count rule');
const abstract = f['draft.Abstract'].trim();
const wordCount = abstract ? abstract.split(/\s+/u).length : 0;
if (wordCount > policy.maxWords) {
  finding('abstract-cap', ['draft.Abstract', 'suppliedPolicy.AbstractRule'], {
    wordCount, cap: policy.maxWords, overBy: wordCount - policy.maxWords,
    policyCurrency: 'not checked',
    closureCheck: 'Recount the revised abstract using the supplied rule.',
  });
}
const theorem = f['methodsAppendix.Theorem1'];
const simulation = f['methodsAppendix.SimulationMetric'];
const mismatch = ['target', 'conditioning', 'nominalCoverage'].filter(key => theorem[key] !== simulation[key]);
if (mismatch.length) {
  finding('coverage-target', ['methodsAppendix.Theorem1', 'methodsAppendix.SimulationMetric'], {
    mismatch,
    populationCoverageClaim: 'withheld',
    closureCheck: 'Evaluate intervals for the population target under the theorem assumptions, or report only the conditional simulation scope without claiming population coverage.',
  });
}

console.log(JSON.stringify({ kind: 'fictional-local-review-replay', revision: f.revision, fixtureSha256, findings }, null, 2));

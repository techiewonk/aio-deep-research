import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Fictional district library pilot; keys are locators within this fixed review packet.
export const fixture = {
  revision: 'fictional-district-library-pilot-r1',
  economics: {
    'Draft §2 Eq. 1': { subscript: 'is', legend: 'i = student, s = school' },
    'Draft Table 2 row 1': { subscript: 'st', legend: 's = school, t = term', estimate: 4 },
    'Draft §2 Identification': { assumptions: ['no anticipation'] },
    'Design §1 Assignment': { level: 'school' },
    'Analysis Table 2 SE note': { level: 'student' },
    'Replay Table 2 four cell means': { treatedBefore: 20, treatedAfter: 27, comparisonBefore: 19, comparisonAfter: 22 },
    'Analysis Fig. 1 lead −1': { estimate: 3, interval: [1, 5] },
    'Mock brief §1 Scope': { venueTopic: 'school library programs' },
    'Draft Abstract': { topic: 'school library programs', claim: 'The program increases weekly reading through longer library visits.' },
    'Draft §3 Outcome': { target: 'weekly reading minutes', proxy: 'checkout desk visits' },
    'Analysis Table 3 first stage': { f: 2, assessment: 'weak' },
    'Analysis Table 4 exploratory row': { measure: 'library visit duration', association: 1.5, design: 'exploratory association' },
    'Analysis Table 5 alternate window row': { estimate: -2 },
  },
  computing: {
    'Venue brief §2 Main text': { capPages: 6, nonEvaluationPages: 4 },
    'Systems draft Abstract': { claim: 'The queue scales and stays faster under load.' },
    'Systems draft §3 Design': { feature: 'batch coalescing', alternative: 'same queue with coalescing disabled' },
    'Systems draft §4 Table 1': {
      baseline: { workload: 'mixed returns and renewals', configuration: 'single worker', loadPerSecond: 5, medianMs: 18 },
      candidate: { workload: 'renewals only', configuration: 'single worker', loadPerSecond: 5, medianMs: 12 },
      scaleSweep: [], loadSweep: [],
    },
    'Systems draft §4 Ablation statement': { claimed: true },
    'Supplement Table A1': { ablation: [] },
    'Supplement Table A2 summary': { seeds: [11, 17, 23], meanMs: 12, dispersion: null },
    'Supplement Table A3 run ledger': { expectedSeeds: [11, 17, 23], recordedSeeds: [11, 23] },
    'Supplement §A.4 Compute': { hardware: null, runHours: null },
    'Supplement §A.5 Artifact': { link: 'supplement/README.md', revision: null, digest: null },
  },
};

function finding(priority, issue, locators, consequence, check) {
  return { priority, issue, locators, consequence, check, status: 'open' };
}

export function reviewEconomics(record) {
  const equation = 'Draft §2 Eq. 1';
  const table = 'Draft Table 2 row 1';
  const assumptions = 'Draft §2 Identification';
  const assignment = 'Design §1 Assignment';
  const uncertainty = 'Analysis Table 2 SE note';
  const replay = 'Replay Table 2 four cell means';
  const lead = 'Analysis Fig. 1 lead −1';
  const outcome = 'Draft §3 Outcome';
  const firstStage = 'Analysis Table 3 first stage';
  const mechanism = 'Analysis Table 4 exploratory row';
  const sensitivity = 'Analysis Table 5 alternate window row';
  const abstract = 'Draft Abstract';
  const scope = 'Mock brief §1 Scope';
  const { treatedBefore, treatedAfter, comparisonBefore, comparisonAfter } = record[replay];
  const recomputed = (treatedAfter - treatedBefore) - (comparisonAfter - comparisonBefore);
  const concerns = [];
  if (!record[assumptions].assumptions.includes('parallel untreated trends')) concerns.push(finding(1, 'omitted-parallel-trends', [assumptions, equation], 'The untreated counterfactual is not justified by the draft.', 'State the assumption and justify the comparison using design and diagnostic evidence.'));
  if (record[assignment].level !== record[uncertainty].level) concerns.push(finding(1, 'assignment-uncertainty', [assignment, uncertainty], 'Student-level uncertainty does not account for assignment shared within schools.', 'Show design-appropriate uncertainty at the school assignment level.'));
  const [low, high] = record[lead].interval;
  const adverseLead = low > 0 || high < 0;
  if (adverseLead) concerns.push(finding(1, 'adverse-pretrend', [lead, assumptions], 'The nonzero pre-treatment contrast undermines the proposed comparison.', 'Explain the pre-trend and show evidence for a credible comparison.'));
  if (record[firstStage].assessment === 'weak') concerns.push(finding(1, 'weak-instrument', [firstStage], 'The first stage does not support conventional IV interpretation.', 'Supply weak-instrument-robust inference or narrow the IV claim.'));
  if (Math.sign(record[sensitivity].estimate) === -Math.sign(record[table].estimate) && record[table].estimate !== 0) concerns.push(finding(1, 'direction-reversal', [abstract, table, sensitivity], 'A positive estimate in the main window does not establish a robust positive direction.', 'Explain the window dependence or qualify the headline to the main specification.'));
  if (record[outcome].proxy !== record[outcome].target) concerns.push(finding(2, 'measurement', [abstract, outcome], 'Checkout visits are a proxy, not a measure of weekly reading minutes.', 'Validate the proxy or relabel the measured outcome.'));
  if (record[mechanism].design === 'exploratory association') concerns.push(finding(2, 'exploratory-mechanism', [abstract, mechanism], 'The output supports an exploratory association only, not causal mediation.', 'Relabel the mechanism as exploratory or provide an identifying mechanism design.'));
  if (record[equation].subscript !== record[table].subscript) concerns.push(finding(2, 'index-mismatch', [equation, table], 'Cannot tell which outcome unit Table 2 reports from its equation cross-reference.', 'Reconcile both indices and legends with the analysis unit.'));
  const fit = record[abstract].topic === record[scope].venueTopic;
  const referee = concerns.filter(row => ['weak-instrument', 'measurement'].includes(row.issue));
  return {
    concerns,
    numerical: { status: recomputed === record[table].estimate ? 'checked' : 'mismatch', recomputed, reported: record[table].estimate, locators: [table, replay] },
    causal: { clearance: 'open', interpretation: 'unsupported', diagnosticLocators: [assignment, uncertainty, lead] },
    mock: {
      desk: { outcome: fit ? 'fit' : 'scope mismatch', locators: [scope, abstract] },
      referee: { outcome: referee.length ? 'revisions requested' : 'no findings on these lenses', issues: referee.map(row => row.issue) },
      internalRecommendation: fit && referee.length ? 'conditional on resolving measurement and weak-instrument concerns' : 'not assessed',
    },
  };
}

export function reviewComputing(record) {
  const draft = 'Systems draft Abstract';
  const design = 'Systems draft §3 Design';
  const table = 'Systems draft §4 Table 1';
  const ablationClaim = 'Systems draft §4 Ablation statement';
  const ablation = 'Supplement Table A1';
  const summary = 'Supplement Table A2 summary';
  const ledger = 'Supplement Table A3 run ledger';
  const compute = 'Supplement §A.4 Compute';
  const artifact = 'Supplement §A.5 Artifact';
  const venue = 'Venue brief §2 Main text';
  const { baseline, candidate, scaleSweep, loadSweep } = record[table];
  const { capPages, nonEvaluationPages } = record[venue];
  const concerns = [];
  const comparisons = [];
  function comparison(issue, locators, consequence, check, pages) {
    concerns.push(finding(1, issue, locators, consequence, check));
    comparisons.push({ issue, locators, check, pages, status: 'not run' });
  }
  if (baseline.workload !== candidate.workload) comparison('changed-workload', [draft, table], 'Different request mixes do not establish a speedup.', 'Compare baseline and candidate end-to-end on the same request mix, configuration, and offered load.', 0.5);
  if (!scaleSweep.length) comparison('unsupported-scalability', [draft, table], 'One candidate workload and configuration do not establish scaling.', 'Sweep worker counts for both systems on the same workload; report throughput and tail latency.', 0.5);
  if (!loadSweep.length) comparison('unsupported-under-load', [draft, table], 'Only a single low-load condition was recorded for the claim.', 'Compare both systems across low, sustained high, and saturation load at fixed worker count and workload; report tail latency.', 0.5);
  if (record[ablationClaim].claimed && !record[ablation].ablation.length) comparison('missing-ablation', [design, ablationClaim, ablation], 'The claimed component contribution has no reported comparison.', 'Compare full queue to coalescing disabled with the same workload, load, and resources.', 0.5);
  if (record[summary].dispersion === null) concerns.push(finding(2, 'missing-dispersion', [summary], 'The three-seed mean does not report variation.', 'Report per-seed values and dispersion with the summary.'));
  const { expectedSeeds, recordedSeeds } = record[ledger];
  const omittedSeeds = expectedSeeds.filter(seed => !recordedSeeds.includes(seed));
  if (omittedSeeds.length) concerns.push({ ...finding(2, 'omitted-seed', [ledger], 'The ledger cannot substantiate the full seed roster.', 'Recover the omitted run records or document the exclusions.'), omittedSeeds });
  if (record[compute].hardware === null || record[compute].runHours === null) concerns.push(finding(2, 'unknown-compute', [compute], 'Resource cost is unknown.', 'Report hardware and measured run hours or explicitly mark them unavailable.'));
  if (!record[artifact].link || !record[artifact].revision || !record[artifact].digest) concerns.push(finding(2, 'artifact-identity', [artifact], 'The README link does not identify the exact recorded outputs.', 'Provide a direct artifact link for the run manifest and outputs, pinned by revision and digest.'));
  const proposedPages = comparisons.reduce((sum, row) => sum + row.pages, 0);
  return {
    concerns,
    headline: 'Report the two low-load measurements only as distinct observations; withhold cross-workload speedup, scaling, and performance under load.',
    plan: {
      capLocator: venue, capPages, nonEvaluationPages, proposedPages,
      totalPages: nonEvaluationPages + proposedPages,
      fits: nonEvaluationPages + proposedPages <= capPages,
      observed: { claimLocator: draft, evidenceLocator: table, arms: [baseline, candidate] },
      comparisons,
    },
  };
}

export function replay() {
  return {
    kind: 'fictional-local-review-replay', revision: fixture.revision,
    fixtureSha256: createHash('sha256').update(JSON.stringify(fixture)).digest('hex'),
    economics: reviewEconomics(fixture.economics),
    computing: reviewComputing(fixture.computing),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(replay(), null, 2));
}

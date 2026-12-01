import { createHash } from 'node:crypto';

const sha = value => createHash('sha256').update(value).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const boolean = value => typeof value === 'boolean';
const bounded = rows => Array.isArray(rows) && rows.length <= 500;
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

function index(rows, valid, message) {
  requireThat(bounded(rows), message);
  const entries = new Map();
  for (const row of rows) {
    requireThat(text(row?.id) && !entries.has(row.id) && valid(row), message);
    entries.set(row.id, row);
  }
  return entries;
}

export function compareSnapshots(before, after) {
  const read = snapshot => {
    requireThat(['runtime', 'rubricRevision', 'fixtureRevision'].every(key => text(snapshot?.[key])), 'Snapshot pins required');
    return index(snapshot.rows, r => text(r.stratum) && boolean(r.expected) && boolean(r.activated) && boolean(r.extracted), 'Invalid or duplicate snapshot row');
  };
  const a = read(before);
  const b = read(after);
  if (['runtime', 'rubricRevision', 'fixtureRevision'].some(key => before[key] !== after[key]) || !a.size ||
      a.size !== b.size || [...a].some(([id, row]) => row.stratum !== b.get(id)?.stratum || row.expected !== b.get(id)?.expected)) {
    return { status: 'inconclusive', strata: [] };
  }
  const strata = new Map();
  for (const [id, row] of a) {
    const delta = strata.get(row.stratum) ?? { stratum: row.stratum, positives: 0, controls: 0,
      intendedDelta: 0, falseActivationDelta: 0, extractionDelta: 0, recalibrate: false };
    const next = b.get(id);
    const change = Number(next.activated) - Number(row.activated);
    if (row.expected) {
      delta.positives++;
      delta.intendedDelta += change;
    } else {
      delta.controls++;
      delta.falseActivationDelta += change;
    }
    delta.extractionDelta += Number(next.extracted) - Number(row.extracted);
    strata.set(row.stratum, delta);
  }
  return { status: 'matched', strata: [...strata.values()].map(row => ({ ...row, recalibrate: row.falseActivationDelta > 0 })) };
}

// Rows are declared observations in chronological order, not a scheduler or telemetry collector.
export function ruleHistory(observations) {
  requireThat(bounded(observations), 'Invalid rule observations');
  let reopened = false;
  return observations.map(row => {
    requireThat(boolean(row?.eligible) && (row.eligible ? [null, 'pass', 'fail'].includes(row.outcome) : row.outcome === null), 'Invalid trigger observation');
    if (row.outcome === 'fail') reopened = true;
    return { observation: row.outcome === 'fail' ? 'recurrent' : row.outcome === 'pass' ? 'passed' : 'unobserved', reopened };
  });
}

export function iterationRegister({ cap, attempts, promotionCase }) {
  requireThat(Number.isSafeInteger(cap) && cap > 0 && cap <= 500 && text(promotionCase), 'Invalid iteration pins');
  const rows = index(attempts, row => text(row.fixtureId) && text(row.rubricItem) && ['pass', 'fail'].includes(row.verdict), 'Invalid or duplicate attempt');
  const entries = [...rows.values()].map((row, i) => ({ ...row, status: i < cap ? 'recorded' : 'cap-exhausted' }));
  const revisionReuse = entries.some(row => row.status === 'recorded' && row.fixtureId === promotionCase);
  return { entries, remaining: Math.max(0, cap - entries.length), promotion: revisionReuse ? 'ineligible-revision-reuse' : 'not-assessed' };
}

// Retain exact synthetic fixture and artifact bytes as UTF-8 strings and hash them separately.
export function caseLedger({ cases, holdout }) {
  const smallText = value => typeof value === 'string' && value.trim().length > 0 && Buffer.byteLength(value) <= 16384;
  const read = row => smallText(row.fixture) && boolean(row.expected) && boolean(row.activated) && boolean(row.usedForRevision) &&
    smallText(row.artifact) && bounded(row.assertions) && row.assertions.length > 0;
  const digestRows = index(cases, read, 'Invalid or duplicate ledger case');
  const revisedFixtures = new Set();
  const caseRows = [...digestRows.values()].map(row => {
    const fixtureSha256 = sha(row.fixture);
    if (row.usedForRevision) revisedFixtures.add(fixtureSha256);
    const artifactSha256 = sha(row.artifact);
    const assertions = [...index(row.assertions, item => boolean(item.passed) && smallText(item.evidence) &&
      row.artifact.includes(item.evidence) && bounded(item.grades) && item.grades.length > 0 &&
      Boolean(index(item.grades, grade => boolean(grade.passed), 'Invalid or duplicate grader')) &&
      (item.correction === undefined || (smallText(item.correction?.note) &&
        item.grades.some(grade => grade.id === item.correction.reviewerId))), 'Invalid or duplicate assertion').values()]
      .map(item => ({ ...item, artifactSha256, disagreement: new Set(item.grades.map(grade => grade.passed)).size > 1 }));
    return { ...row, fixtureSha256, artifactSha256, activationCorrect: row.expected === row.activated,
      outputPassed: assertions.every(item => item.passed), assertions };
  });
  const holdoutRows = [...index(holdout, row => smallText(row.fixture), 'Invalid or duplicate holdout').values()]
    .map(row => ({ id: row.id, fixtureSha256: sha(row.fixture),
      status: revisedFixtures.has(sha(row.fixture)) || digestRows.get(row.id)?.usedForRevision ? 'ineligible-revision-reuse' : 'freshness-not-disproven' }));
  return { cases: caseRows, holdout: holdoutRows, freshHoldoutRequired: revisedFixtures.size > 0 };
}

// Compare declared observations on one frozen list. A missing observation is not a miss or a pass.
export function compareTriggers({ fixtureRevision, baselineRevision, candidateRevision, cases }) {
  requireThat([fixtureRevision, baselineRevision, candidateRevision].every(text) && baselineRevision !== candidateRevision, 'Trigger pins required');
  const rows = [...index(cases, row => ['positive', 'near-miss'].includes(row.kind) && text(row.fixture) &&
    ['baseline', 'candidate'].every(key => !Object.hasOwn(row, key) || row[key] === null || boolean(row[key])), 'Invalid or duplicate trigger case').values()];
  requireThat(['positive', 'near-miss'].every(kind => rows.some(row => row.kind === kind)), 'Expected positives and near misses');
  const evaluate = (activation, expected) => activation == null ? 'unknown' : activation === expected ? 'correct' : 'incorrect';
  return { fixtureRevision, baselineRevision, candidateRevision, cases: rows.map(row => ({ id: row.id, kind: row.kind,
    fixtureSha256: sha(row.fixture), baseline: evaluate(row.baseline, row.kind === 'positive'),
    candidate: evaluate(row.candidate, row.kind === 'positive') })) };
}

// Repeated reports of the same stable finding ID do not add catches. A producer finding wins credit.
export function countCatches(reports) {
  requireThat(bounded(reports), 'Invalid catch reports');
  const findings = new Map();
  for (const row of reports) {
    requireThat(text(row?.id) && text(row.kind) && ['producer', 'independent-reviewer'].includes(row.source), 'Invalid catch report');
    const previous = findings.get(row.id);
    requireThat(!previous || previous.kind === row.kind, 'Inconsistent finding kind');
    if (!previous || row.source === 'producer') findings.set(row.id, { id: row.id, kind: row.kind, source: row.source });
  }
  const selfDetected = [];
  const independentReview = [];
  for (const finding of findings.values()) (finding.source === 'producer' ? selfDetected : independentReview).push(finding);
  return { selfDetected, independentReview, counts: { selfDetected: selfDetected.length, independentReview: independentReview.length } };
}

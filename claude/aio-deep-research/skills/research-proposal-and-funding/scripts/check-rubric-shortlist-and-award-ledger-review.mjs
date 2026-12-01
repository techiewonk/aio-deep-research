import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function loadFixture() {
  const text = readFileSync(new URL('../assets/rubric-shortlist-and-award-ledger-review.md', import.meta.url), 'utf8');
  const block = text.match(/^```json bundle\r?\n([\s\S]+?)\r?\n^```$/m);
  if (!block) throw new Error('Missing bundled fixture');
  return JSON.parse(block[1]);
}

export function review(rubric, proposal) {
  const { id, revision, aim, letter, letterSlot, narrative, budget, pi } = proposal;
  const ratings = [
    { criterion: rubric.aim.clause, rating: aim.output === rubric.aim.required ? 'pass' : 'low',
      evidence: [aim.locator], rationale: `Output is ${aim.output}; required: ${rubric.aim.required}.`,
      priority: 3, closure: `Match the narrative output to ${rubric.aim.required}.` },
    { criterion: rubric.letter.clause,
      rating: !letter ? 'not-assessable' : letter.scope === rubric.letter.scope ? 'pass' : 'low',
      evidence: letter ? [letterSlot, letter.locator] : [letterSlot],
      rationale: letter ? `Letter scope: ${letter.scope}; required: ${rubric.letter.scope}.` : 'Required letter missing.',
      priority: 1, closure: `Find the letter in the revised manifest and verify it covers ${rubric.letter.scope}.` },
    { criterion: rubric.effort.clause, rating: narrative.total <= budget.total ? 'pass' : 'low',
      evidence: [narrative.locator, budget.locator],
      rationale: `Narrative total ${narrative.total}; budget total ${budget.total} ${rubric.effort.unit}.`,
      priority: 2, closure: `Recalculate narrative and budget totals in ${rubric.effort.unit}; narrative must not exceed budget.` },
  ];
  if (rubric.milestone) {
    const { clause, name } = rubric.milestone;
    const { planned, staffed } = proposal;
    const comparable = planned?.milestone === name && staffed?.milestone === name;
    ratings.push({ criterion: clause,
      rating: !comparable ? 'not-assessable' : planned.days === staffed.days ? 'pass' : 'low',
      evidence: [planned?.locator, staffed?.locator].filter(Boolean),
      rationale: comparable ? `${name}: ${planned.days} planned vs ${staffed.days} staffed ${rubric.effort.unit}.` :
        `Missing matched effort rows for ${name}.`,
      priority: 3, closure: `Compare ${rubric.effort.unit} for ${name} in the revised narrative and staffing roster; require equal values.` });
  }
  const clearance = !pi ? 'missing' : pi.proposalId !== id || pi.revision !== revision ? 'wrong-revision' :
    pi.decision === 'clear' ? 'modeled-clear' : 'not-cleared';
  const fixes = ratings.filter(row => row.rating !== 'pass').sort((a, b) => a.priority - b.priority);
  return { id, revision, rubric: rubric.id, ratings, fixes, clearance,
    decisionEvidence: pi ?? null, readiness: fixes.length || clearance !== 'modeled-clear' ? 'blocked' : 'modeled-ready' };
}

export function shortlist(rows, asOf) {
  const observations = rows.map(row => {
    const reason = row.deadline < asOf ? 'expired' : row.mandatory === 'fail' ? 'mandatory-failed' :
      row.mechanism === 'superseded' ? 'stale-mechanism' : row.mandatory !== 'pass' ? 'status-unverified' :
        row.partner === 'unverified' ? 'partner-unverified' : row.overlap === 'unresolved' ? 'funded-overlap' : 'fit';
    const disposition = reason === 'fit' ? 'eligible-in-exercise' :
      ['expired', 'mandatory-failed', 'stale-mechanism'].includes(reason) ? 'excluded' : 'conditional';
    return { ...row, disposition, reason };
  });
  return { asOf, observations, ranked: observations.filter(row => row.disposition === 'eligible-in-exercise')
    .sort((a, b) => b.fit - a.fit).map(row => row.id) };
}

export function recheck(rubric, initial, revised) {
  if (initial.id !== revised.id || initial.revision === revised.revision) throw new Error('Need a new revision of the same proposal');
  const original = review(rubric, initial);
  const current = review(rubric, revised);
  const trail = original.fixes.map(finding => {
    const rechecked = current.ratings.find(row => row.criterion === finding.criterion);
    return { criterion: finding.criterion, status: rechecked?.rating === 'pass' ? 'verified-fix' : 'open',
      original: { revision: original.revision, ...finding }, current: { revision: current.revision, ...rechecked } };
  });
  return { original, current, trail };
}

export function awardLedger(exports) {
  const { currency, fiscalDefinition } = exports[0];
  const coverage = new Map();
  const byAward = new Map();
  for (const snapshot of exports) {
    if (snapshot.currency !== currency || snapshot.fiscalDefinition !== fiscalDefinition) {
      throw new Error('Incompatible export definitions');
    }
    for (const period of snapshot.coverage) {
      if (coverage.has(period.fiscalYear)) throw new Error('Ambiguous fiscal coverage');
      coverage.set(period.fiscalYear, { ...period, source: snapshot.id, retrieved: snapshot.retrieved });
    }
    for (const row of snapshot.rows) {
      const history = byAward.get(row.id) ?? [];
      if (history.some(prior => prior.amendment === row.amendment || prior.fiscalYear !== row.fiscalYear)) {
        throw new Error(`Ambiguous award history: ${row.id}`);
      }
      history.push({ ...row, source: snapshot.id, retrieved: snapshot.retrieved });
      byAward.set(row.id, history);
    }
  }
  const awards = [...byAward.values()].map(history => {
    const [selected, ...superseded] = history.sort((a, b) => b.amendment - a.amendment);
    if (!coverage.has(selected.fiscalYear)) throw new Error(`Missing fiscal coverage for ${selected.id}`);
    return { selected, superseded };
  });
  const years = [...coverage.values()].sort((a, b) => a.fiscalYear - b.fiscalYear).map(period => {
    const selected = awards.map(award => award.selected).filter(row => row.fiscalYear === period.fiscalYear);
    return { ...period, awardCount: selected.length, observedSubtotal: selected.reduce((n, row) => n + row.cumulative, 0) };
  });
  return { currency, fiscalDefinition, awards, years, comparison: years.some(year => !year.complete) ?
    'withheld-incomplete-coverage' : 'not-computed' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) throw new Error('Only the bundled fictional fixture is supported');
  const { rubric, initial, revised, staffingCase, awardExports, asOf, postdoc, opportunities, collaboration } = loadFixture();
  console.log(JSON.stringify({ revisionReview: recheck(rubric, initial, revised),
    staffingReview: review({ ...rubric, ...staffingCase.rubric }, staffingCase.proposal),
    awards: awardLedger(awardExports), postdoc: shortlist(postdoc, asOf),
    opportunities: shortlist(opportunities, asOf), collaboration: shortlist(collaboration, asOf) }, null, 2));
}

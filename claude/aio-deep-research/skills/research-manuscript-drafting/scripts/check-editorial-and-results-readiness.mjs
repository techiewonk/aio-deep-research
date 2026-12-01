import { digest } from './check-editorial-preference-replay.mjs';

// Structured local review helpers. Pins identify exact records, not the people asserting them.
const pin = value => digest(JSON.stringify(value));

export function editorialFindings(profile, profileSha256, draft, decisions = []) {
  if (pin(profile) !== profileSha256 || profile.register !== draft.register) return null;
  const findings = [];
  if (draft.notation !== profile.notation) findings.push({ id: 'notation', severity: 'required' });
  if (draft.rhythm !== profile.rhythm) findings.push({ id: 'rhythm', severity: 'optional' });
  if (profile.explainJargon && draft.term && !draft.definition?.trim()) findings.push({ id: 'jargon', severity: 'required' });
  const draftSha256 = pin(draft);
  return findings.map(finding => {
    const matches = decisions.filter(d => d.id === finding.id && d.profileSha256 === profileSha256 &&
      d.draftSha256 === draftSha256 && ['accept', 'decline', 'defer'].includes(d.disposition));
    return { ...finding, disposition: matches.length === 1 ? matches[0].disposition : 'pending', applied: false };
  });
}

export function learnPreferences(samples, permits, genre) {
  const permitted = purpose => samples.filter(sample => {
    if (sample.genre !== genre || samples.filter(s => s.id === sample.id).length !== 1) return false;
    const matches = permits.filter(p => p.id === sample.id);
    return matches.length === 1 && matches[0].purpose === purpose && matches[0].sha256 === pin(sample);
  });
  const training = permitted('derive');
  const held = permitted('review');
  // Observations are supplied by the local reviewer, not inferred from text or authorship scores.
  const fields = ['firstUse', 'rhythm', 'lead'];
  const proposed = fields.flatMap(field => {
    const buckets = new Map();
    for (const sample of training) {
      const value = sample.observations[field];
      if (!value || !sample.excerpt.includes(value)) continue;
      if (!buckets.has(value)) buckets.set(value, []);
      buckets.get(value).push({ id: sample.id, sha256: pin(sample), quote: value });
    }
    const repeated = [...buckets].filter(([, links]) => links.length >= 2);
    return repeated.length === 1 ? [{ genre, field, value: repeated[0][0], links: repeated[0][1], state: 'proposed' }] : [];
  });
  return { proposed, checks: held.flatMap(sample => proposed.map(({ field, value }) => ({
    id: sample.id, sha256: pin(sample), field,
    status: !sample.observations[field] || !sample.excerpt.includes(sample.observations[field]) ? 'missing' :
      sample.observations[field] === value ? 'match' : 'drift',
  }))) };
}

export function outreachReadiness(record) {
  if (record?.origin !== 'fictional' || record.redacted !== true ||
      record.reidentification !== 'cleared' || record.publicUse !== 'recorded' ||
      !['resultId', 'comparison', 'sample', 'uncertainty'].every(key => typeof record[key] === 'string' && record[key].trim())) {
    return { status: 'withhold-draft', drafts: [] };
  }
  return { status: 'local-review-only', drafts: [
    { audience: 'planners', takeaway: 'Consider testing the layout in another rehearsal before changing plans.' },
    { audience: 'clinicians', takeaway: 'Treat this as an example about scheduling, not advice for an individual.' },
  ].map(row => ({ ...row, resultId: record.resultId, comparison: record.comparison,
    sample: record.sample, uncertainty: record.uncertainty, interpretation: 'The comparison does not establish cause.' })) };
}

export function sectionReadiness(outline, notes, previous = [], exceptions = []) {
  // Check preserved rows against current inputs even when reseeding cannot replace their contents.
  return outline.map(({ id, slots }) => {
    const staged = notes.filter(note => note.section === id);
    const reviewed = previous.find(row => row.id === id && row.reviewed === true);
    const row = reviewed ?? { id, reviewed: false, bindings: staged.filter(n => n.locator).map(({ slot, source, locator }) => ({ slot, source, locator })) };
    const missing = slots.flatMap(({ key, required }) => {
      const candidates = staged.filter(n => n.slot === key && n.source && n.locator);
      const bound = row.bindings.filter(b => b.slot === key && candidates.some(n => n.source === b.source && n.locator === b.locator));
      const sources = [...new Set(bound.map(b => b.source))];
      const exception = sources.length === 1 && exceptions.some(e => e.section === id && e.slot === key &&
        e.source === sources[0] && e.decision === 'approved' && e.reason?.trim());
      if (sources.length >= 2 || exception) return [];
      return [{ slot: key, severity: required ? 'blocker' : 'warning',
        route: candidates.some(n => !sources.includes(n.source)) ? 'mapping' : 'extraction' }];
    });
    return { row: structuredClone(row), missing, ready: !missing.some(item => item.severity === 'blocker') };
  });
}

const roles = ['primary', 'supporting', 'validation', 'sensitivity'];
export function reviewComparisons(held, draft) {
  const issues = [];
  if (draft.method !== held.method) issues.push('methods-mismatch');
  if (!held.runs.some(row => row.role === 'primary') || held.runs.some(row => !roles.includes(row.role)) ||
      new Set(held.runs.map(row => row.id)).size !== held.runs.length) return ['invalid-held-roster'];
  if (new Set(draft.rows.map(row => row.id)).size !== draft.rows.length ||
      draft.rows.length !== held.runs.length) issues.push('run-roster');
  for (const run of held.runs) {
    const row = draft.rows.find(r => r.id === run.id);
    if (!row) { issues.push(`${run.id}:missing`); continue; }
    for (const field of ['role', 'origin', 'family', 'method', 'locator', 'estimate', 'unit', 'baseline', 'assumption']) {
      if (row[field] !== run[field]) issues.push(`${run.id}:${field}`);
    }
    if (JSON.stringify(row.interval) !== JSON.stringify(run.interval)) issues.push(`${run.id}:interval`);
    // Only exact, integral toy changes are supported; use a display-rounding policy for other results.
    if (run.baseline !== null) {
      const absolute = run.estimate - run.baseline;
      const expected = run.deltaKind === 'absolute' ? absolute : 100 * absolute / run.baseline;
      if (!['absolute', 'relative'].includes(run.deltaKind) || row.deltaKind !== run.deltaKind ||
          !Number.isSafeInteger(expected) || row.delta !== expected) issues.push(`${run.id}:delta`);
    } else if (row.deltaKind !== null || row.delta !== null) issues.push(`${run.id}:delta`);
    const captions = draft.locale === 'es' ? { independent: 'Reproducción independiente', original: 'Resultado original' } :
      { independent: 'Independent reproduction', original: 'Original result' };
    if (!Object.hasOwn(captions, run.origin) || row.caption !== captions[run.origin]) issues.push(`${run.id}:caption`);
  }
  const observed = draft.rows.map(r => roles.indexOf(r.role));
  if (observed.some((rank, index) => rank < 0 || (index && rank < observed[index - 1]))) issues.push('result-order');
  if (draft.interpretation !== held.qualification) issues.push('interpretation');
  return issues;
}

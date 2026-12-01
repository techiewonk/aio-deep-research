import { createHash } from 'node:crypto';
import { locate } from './check-paper-profiles-coverage-and-teaching-brief.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const count = n => Number.isSafeInteger(n) && n >= 0;
const located = (source, passage) => locate(source, passage.revision, passage);

// The note store is deliberately not an input. No branch writes a note.
export function notePreview({ note, source, plan, receipt, noSave = true }) {
  const planBody = JSON.parse(plan);
  const { language, figures } = planBody;
  if (typeof language !== 'string' || !language || !Array.isArray(figures) ||
      figures.some(f => typeof f !== 'string' || !f) || new Set(figures).size !== figures.length) {
    throw new Error('Invalid note plan');
  }
  const pins = { note: digest(note), source: digest(source), plan: digest(plan) };
  const holds = [];
  for (const key of Object.keys(pins)) {
    if (receipt?.pins?.[key] !== pins[key]) holds.push(`Unmatched ${key}`);
  }
  if (receipt?.language?.code !== language || receipt?.language?.status !== 'reviewed') {
    holds.push(`Unreviewed language: ${language}`);
  }
  for (const id of figures) {
    const matches = receipt?.figures?.filter(f => f.id === id) ?? [];
    if (matches.length !== 1 || !['reviewed', 'omit-with-reason'].includes(matches[0]?.status) ||
        !matches[0].reason?.trim()) holds.push(`Unresolved figure: ${id}`);
  }
  if (receipt?.decision !== 'reviewed') holds.push('No note review decision');
  return { pins, holds, ready: holds.length === 0, disposition: noSave ? 'no-save' : 'preview-only',
    annotations: receipt?.annotations ?? [] };
}

// Exact, fill-only preview over two known headings. No reserialization of the note.
export function enrichNote(note, source, revision, checkedSections, proposal) {
  const candidates = [...note.matchAll(/^## ([^\r\n]+)\r?$/gm)];
  const changes = [];
  const skips = [];
  for (const section of ['Summary', 'Methods']) {
    const matches = candidates.filter(m => m[1] === section);
    if (matches.length !== 1) {
      skips.push({ section, reason: matches.length ? 'ambiguous section' : 'section absent' });
      continue;
    }
    const heading = matches[0];
    const after = heading.index + heading[0].length;
    const end = candidates.find(m => m.index > heading.index)?.index ?? note.length;
    const body = note.slice(after, end);
    const todo = /^\n(TODO)(?=\r?\n|$)[\s]*$/u.exec(body);
    if (!todo) {
      skips.push({ section, reason: 'not a standalone placeholder' });
      continue;
    }
    const pass = proposal?.[section];
    if (!pass || pass.revision !== revision || !checkedSections.includes(pass.section) ||
        pass.section !== (section === 'Summary' ? 'abstract' : 'methods')) {
      skips.push({ section, reason: 'no checked passage for section' });
      continue;
    }
    const evidence = located(source, pass);
    if (/[\r\n]/u.test(evidence.quote) || /^\s*(?:#|TODO\s*$)/u.test(evidence.quote)) {
      throw new Error('Passage cannot replace a single-line placeholder');
    }
    changes.push({ section, start: after + 1, before: 'TODO', after: evidence.quote, evidence });
  }
  let preview = note;
  for (const change of [...changes].sort((a, b) => b.start - a.start)) {
    preview = preview.slice(0, change.start) + change.after + preview.slice(change.start + change.before.length);
  }
  return { preview, changes, skips };
}

const symbols = { low: 'L', 'some-concerns': 'C', high: 'H', 'missing-judgment': '?', 'missing-domain': '-' };
const levels = ['low', 'some-concerns', 'high'];
const tokens = Object.keys(symbols);

// Report one selected outcome per study. An absent domain differs from a supplied blank.
export function reconcileBias(studies, domains, expected) {
  const id = text => typeof text === 'string' && /^[a-z0-9-]{1,40}$/i.test(text);
  const distinct = items => new Set(items).size === items.length;
  if (!studies.length || studies.length > 128 || !domains.length || domains.length > 8 ||
      !distinct(domains) || !domains.every(id) || !distinct(studies.map(s => s.id))) {
    throw new Error('Invalid figure scope');
  }
  const heatmap = studies.map(({ id: study, judgments }) => {
    if (!id(study) || !judgments || Object.keys(judgments).some(d => !domains.includes(d))) {
      throw new Error('Invalid study or domain');
    }
    return { study, cells: domains.map(d => {
      if (!Object.hasOwn(judgments, d)) return 'missing-domain';
      const value = judgments[d];
      if (value === null) return 'missing-judgment';
      if (!levels.includes(value)) throw new Error('Invalid judgment');
      return value;
    }) };
  });
  const totals = domains.map((domain, index) => {
    const counts = Object.fromEntries(tokens.map(state => [state, 0]));
    for (const row of heatmap) counts[row.cells[index]]++;
    return { domain, included: heatmap.length, rated: levels.reduce((n, k) => n + counts[k], 0), counts };
  });
  const assessed = heatmap.filter(s => s.cells.some(state => levels.includes(state))).length;
  if (expected && (expected.included !== studies.length || expected.assessed !== assessed ||
      Object.keys(expected.domains).length !== domains.length || totals.some(row => {
        const supplied = expected.domains[row.domain];
        return !supplied || supplied.included !== row.included || supplied.rated !== row.rated ||
          Object.keys(supplied.counts).length !== tokens.length ||
          tokens.some(k => supplied.counts[k] !== row.counts[k]);
      }))) throw new Error('Conflicting risk-of-bias totals');
  const legend = tokens.map(k => `${symbols[k]} = ${k}`).join('; ');
  const figure = [
    `Included studies: ${studies.length}; studies with any rating: ${assessed}`,
    `Study heatmap | ${domains.join(' | ')}`,
    ...heatmap.map(s => `${s.study} | ${s.cells.map(k => symbols[k]).join(' | ')}`),
    'Aggregate bars (one glyph per included study):',
    ...totals.map(r => `${r.domain}: ${tokens.map(k => symbols[k].repeat(r.counts[k])).join('')} (${r.rated}/${r.included} rated)`),
    legend,
  ].join('\n');
  const domainText = totals.map(r => `${r.domain}: ${r.rated}/${r.included} rated, ${r.counts['missing-judgment']} missing judgment, ${r.counts['missing-domain']} missing domain`).join('; ');
  return { heatmap, totals, figure,
    caption: `${studies.length} included studies (${assessed} with any rating). ${domainText}.`,
    prose: `Of ${studies.length} included studies, ${assessed} had at least one rating. ${domainText}.` };
}

const biasDomains = ['randomization', 'deviations', 'missing-data', 'measurement', 'selective-reporting'];
export function outcomeBias(source, revision, outcomes) {
  if (new Set(outcomes.map(r => r.id)).size !== outcomes.length) throw new Error('Duplicate outcome');
  return outcomes.map(({ id, domains, signaling }) => {
    if (!id || Object.keys(domains).some(d => !biasDomains.includes(d))) throw new Error('Invalid outcome');
    const evidence = passage => {
      if (passage.revision !== revision) throw new Error('Wrong outcome revision');
      return located(source, passage);
    };
    const rows = biasDomains.map(domain => {
      const row = domains[domain];
      if (!row) return { domain, judgment: 'unresolved' };
      if (!levels.includes(row.judgment)) throw new Error('Invalid outcome judgment');
      return { domain, judgment: row.judgment, locator: evidence(row.passage) };
    });
    const open = signaling.map(({ domain, item, passage }) => {
      if (!item || !biasDomains.includes(domain)) throw new Error('Invalid signaling item');
      return { domain, item, status: 'unresolved', ...(passage ? { locator: evidence(passage) } : {}) };
    });
    const concerns = rows.filter(r => r.judgment === 'some-concerns').length;
    const overall = rows.some(r => r.judgment === 'high') ? 'high'
      : open.length || rows.some(r => r.judgment === 'unresolved') || concerns > 1 ? 'unresolved'
      : concerns === 1 ? 'some-concerns' : 'low';
    return { id, revision, profile: 'RoB 2 (2019-08-22), local judgment handoff v1', domains: rows, signaling: open, overall };
  });
}

export function selectedAppraisal(source, revision, profile, answers) {
  const rubrics = {
    'case-control-v1': ['case-definition', 'control-recruitment'],
    'follow-up-v1': ['group-counts', 'balanced-follow-up'],
  };
  if (!Object.hasOwn(rubrics, profile)) throw new Error('Unknown appraisal profile');
  const rows = rubrics[profile].map(item => {
    const { judgment, passage, note } = answers[item];
    if (!['met', 'not-met', 'unclear'].includes(judgment) || passage.revision !== revision || !note?.trim()) {
      throw new Error('Invalid appraisal item');
    }
    return { item, judgment, note, locator: located(source, passage),
      points: judgment === 'unclear' ? null : Number(judgment === 'met'),
      critical: item === 'control-recruitment' || item === 'balanced-follow-up' };
  });
  return { profile, basis: 'One point per met item; zero per not-met item; unclear excluded from rated count.',
    earned: rows.reduce((n, r) => n + (r.points ?? 0), 0), rated: rows.filter(r => r.points !== null).length,
    possible: rows.length, rows, criticalLimitations: rows.filter(r => r.critical && r.judgment !== 'met') };
}

export function studyFlow({ design, arms, allocationTotal, criteria }) {
  const profiles = { randomized: ['allocation', 'arm-flow'], observational: ['selection', 'confounding'] };
  if (!Object.hasOwn(profiles, design)) throw new Error('Unknown design');
  const checks = profiles[design].map(item => {
    const status = criteria[item] ?? 'open';
    if (!['pass', 'fail', 'open'].includes(status)) throw new Error('Invalid reporting status');
    return { item, status };
  });
  const issues = [];
  if (design === 'randomized') {
    if (arms.length !== 2 || new Set(arms.map(r => r.id)).size !== 2 || !count(allocationTotal)) {
      throw new Error('Expected two distinct trial arms and allocation total');
    }
    for (const { id, allocated, missing, analyzed } of arms) {
      if (!id || ![allocated, missing, analyzed].every(count)) throw new Error('Invalid arm count');
      if (allocated - missing !== analyzed) issues.push(`${id}: allocated must equal missing + analyzed`);
    }
    if (arms[0].allocated !== allocationTotal - arms[1].allocated) issues.push('Allocation total disagrees');
  }
  return { framework: design === 'randomized' ? 'CONSORT-oriented flow' : 'STROBE-oriented reporting', checks,
    issues, disposition: issues.length || checks.some(r => r.status === 'fail') ? 'blocked'
      : checks.some(r => r.status === 'open') ? 'open' : 'reconciled' };
}

export function conservationEvidence(source, species, declineThreshold) {
  if (!Number.isFinite(declineThreshold) || declineThreshold < 0 || declineThreshold > 100) throw new Error('Invalid decline threshold');
  return species.map(({ id, coverage, area, trends, scenarios, missingCriteria }) => {
    const estimates = trends.map(({ changePct, passage }) => {
      if (!Number.isFinite(changePct)) throw new Error('Invalid trend');
      return { changePct, locator: located(source, passage) };
    });
    const outcomes = estimates.map(r => r.changePct <= -declineThreshold ? 'prioritize-review' : 'below-review-trigger');
    const trendStatus = !estimates.length ? 'data-deficient'
      : new Set(estimates.map(r => r.changePct)).size > 1 ? 'conflicting-estimates' : 'estimate-present';
    const priority = !outcomes.length ? 'unranked' : new Set(outcomes).size > 1 ? 'rule-sensitive' : outcomes[0];
    return { id, status: 'provisional', formalCategory: null, area: area ? { value: area.value, unit: area.unit,
      locator: located(source, area.passage) } : null,
    coverage: { bias: coverage.roadBiased ? 'road-biased' : 'no road bias recorded', locator: located(source, coverage.passage) },
    trendStatus, estimates, priority, scenarioReview: scenarios.map(s => ({ name: s.name,
      assumption: s.assumption, projectedViability: s.projectedViability, locator: located(source, s.passage) })),
    missingCriteria, declineThreshold };
  });
}

export function populationApplicability(source, model) {
  const metric = m => ({ value: m.value, units: m.units, locator: located(source, m.passage) });
  return { betweenPersonVariability: metric(model.variability), predictionError: metric(model.error),
    timing: { sparse: model.timing.sparse, locator: located(source, model.timing.passage) },
    externalCalibration: model.externalCalibration ? located(source, model.externalCalibration) : 'not supplied',
    subgroup: model.subgroup, applicability: !model.subgroupValidation || !model.externalCalibration ? 'withhold'
      : { status: 'review validation', locator: located(source, model.subgroupValidation) }, recommendation: null };
}

export function interventionEvidence(source, claims) {
  return claims.map(({ design, claim, passage, limitation }) => {
    if (!['observational', 'intervention'].includes(design) || passage.section !== 'abstract' || !limitation?.trim()) {
      throw new Error('Expected bounded abstract evidence');
    }
    return { claim, evidence: design === 'observational' ? 'observational association' : 'intervention evidence',
      locator: located(source, passage), limitation, clinicalRecommendation: 'insufficient' };
  });
}

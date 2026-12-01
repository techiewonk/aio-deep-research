import { createHash } from 'node:crypto';

// Structured local handoffs; none of these functions reads files or interprets prose.
export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text = value => typeof value === 'string' && Boolean(value.trim());
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function byId(rows) {
  if (!Array.isArray(rows) || rows.length > 64) throw new TypeError('Expected up to 64 records.');
  const map = new Map();
  for (const row of rows) {
    if (!text(row?.id) || map.has(row.id)) throw new TypeError('Expected distinct record IDs.');
    map.set(row.id, row);
  }
  return map;
}

export function comparativeHandoff({ ledger, table, prose, omitted, references, destinations, assertions }) {
  const source = byId(ledger);
  const rows = byId(table);
  const notes = byId(omitted);
  const targets = byId(destinations);
  const findings = [];
  const add = (code, id, detail = null) => findings.push({ code, id, detail });
  const fields = ['section', 'role', 'lineage', 'domain', 'metric', 'baselineId', 'baseline', 'observed', 'locator'];
  for (const row of table) {
    const held = source.get(row.id);
    if (!held || fields.some(key => !Object.is(held[key], row[key]))) add('table-provenance-mismatch', row.id);
    if (!text(held?.baselineId) || !Number.isSafeInteger(held.baseline) || !Number.isSafeInteger(held.observed)) {
      add('comparison-input-missing', row.id, 'baseline or observed value');
    }
  }
  for (const { id } of ledger) if (!rows.has(id)) add('missing-table-row', id);
  for (const section of ['main', 'ablation', 'generalization']) {
    if (!table.some(row => row.section === section)) add('missing-table-section', section);
    if (!prose.some(entry => source.get(entry.rowId)?.section === section)) add('missing-narrative-section', section);
  }
  const primaries = ledger.filter(row => row.role === 'primary');
  if (primaries.length !== 1 || prose[0]?.rowId !== primaries[0]?.id || prose[0]?.role !== 'primary') {
    add('primary-must-lead', primaries[0]?.id ?? null);
  }
  const narrated = new Set();
  for (const entry of prose) {
    const held = source.get(entry.rowId);
    if (narrated.has(entry.rowId)) add('duplicate-narrative-row', entry.rowId);
    narrated.add(entry.rowId);
    if (!rows.has(entry.rowId) || !held || entry.locator !== held.locator || !text(held.locator)) {
      add('narrative-anchor-missing', entry.rowId);
    }
    if (!held) continue;
    if (entry.role !== held.role) add('narrative-role-mismatch', entry.rowId, held.role);
    if (entry.domain !== held.domain) add('narrative-domain-mismatch', entry.rowId, held.domain);
    if (!Number.isSafeInteger(held.baseline) || !Number.isSafeInteger(held.observed)) continue;
    const change = held.observed - held.baseline;
    const expected = entry.delta?.kind === 'absolute' ? change :
      entry.delta?.kind === 'relative' && held.baseline !== 0 ? change / held.baseline : NaN;
    if (!Number.isFinite(expected) || entry.delta.value !== expected) add('delta-kind-or-value-mismatch', entry.rowId);
  }
  for (const { id } of table) {
    if (!narrated.has(id) && !text(notes.get(id)?.reason)) add('missing-omission-rationale', id);
  }
  for (const { id } of omitted) {
    if (!rows.has(id) || narrated.has(id)) add('invalid-omission', id);
  }
  for (const ref of references) if (!targets.has(ref.destination)) add('missing-display-destination', ref.locator, ref.destination);
  for (const assertion of assertions) {
    if (assertion.kind === 'measured' && (!text(assertion.evidenceId) || !source.has(assertion.evidenceId))) {
      add('measured-assertion-open', assertion.locator, 'unsupported');
    }
  }
  return findings;
}

// Overlay on the permission gate's proposedRules; locators are reviewer-declared.
export function venueProfile({ venue, revision, proposedRules, locators }) {
  const index = byId(locators);
  if (!text(venue) || !text(revision)) throw new TypeError('Expected a versioned venue identifier.');
  const candidates = proposedRules.map(({ rule, source }) => {
    const location = index.get(source.id);
    if (!text(location?.locator) || source.sha256 !== location.sha256) throw new TypeError('Expected a current exemplar locator.');
    return { id: source.id, locator: location.locator, sha256: source.sha256, rule };
  });
  byId(candidates);
  return { schemaVersion: 1, venue, revision, candidates };
}

export function previewVenueOrder({ profile, venue, revision, draft, decision }) {
  if (profile.venue !== venue || profile.revision !== revision) return { status: 'stale-profile', preview: null };
  const chosen = profile.candidates.find(({ id }) => id === decision?.ruleId);
  if (!chosen || decision.status !== 'accepted' || decision.profileDigest !== digest(profile) ||
      decision.draftDigest !== digest(draft)) return { status: 'decision-missing-or-stale', preview: null };
  const paragraphs = byId(draft);
  // This profile kind only supports ordering existing paragraph IDs. No text is transferred.
  if (draft.length < 2 || !text(chosen.rule)) return { status: 'unsupported-order', preview: null };
  const order = chosen.rule.split(' > ');
  if (order.length !== draft.length || new Set(order).size !== order.length || order.some(id => !paragraphs.has(id))) {
    return { status: 'unsupported-order', preview: null };
  }
  return { status: 'preview', preview: order.map(id => structuredClone(paragraphs.get(id))) };
}

export function chapterReadiness(requirements) {
  return [...byId(requirements).values()].filter(item => item.state !== 'supported').map(item => {
    if (!text(item.owner) || !['essential', 'optional'].includes(item.priority) ||
        (item.priority === 'essential' && !text(item.conclusion))) throw new TypeError('Expected owned requirements.');
    return { id: item.id, status: item.state, owner: item.owner,
      blocks: item.priority === 'essential' ? item.conclusion : null };
  });
}

export function reviewParagraphSequence({ paragraphs, promises, bibliography, manuscriptRevision }) {
  const sequence = [...byId(paragraphs).values()];
  const openingIds = new Set(sequence.filter(p => p.section === 'introduction').map(p => p.id));
  const locations = byId(sequence);
  const usedKeys = new Set(sequence.flatMap(p => p.citations));
  const openPromises = [...byId(promises).values()].filter(p => {
    if (!openingIds.has(p.opening) || !text(p.locator)) throw new TypeError('Expected a located introduction promise.');
    const candidate = locations.get(p.answer);
    return !candidate || candidate.section === 'introduction' || p.assessment !== 'answered';
  }).map(({ id, locator }) => ({ id, locator, status: 'open' }));
  return { manuscriptRevision, sequence: sequence.map(({ id, locator, role }) => ({ id, locator, role })),
    openPromises, uncitedKeys: bibliography.filter(key => !usedKeys.has(key)), buildReviewed: false };
}

export function discussionHandoff({ questionId, results, conclusion }) {
  const held = byId(results);
  const cited = byId(conclusion.findings);
  const findings = [];
  if (!text(questionId) || conclusion.questionId !== questionId) findings.push('question-link-missing');
  for (const result of results) {
    const claim = cited.get(result.id);
    if (!claim || claim.role !== result.role || claim.outcome !== result.outcome || claim.locator !== result.locator ||
        claim.sample !== result.sample || claim.value !== result.value || claim.unit !== result.unit || !text(result.locator)) {
      findings.push(`result-omitted-or-changed:${result.id}`);
    }
  }
  for (const { id } of conclusion.findings) if (!held.has(id)) findings.push(`unknown-result:${id}`);
  if (!results.length || results.some(result => result.sample !== conclusion.inferenceScope)) findings.push('scope-exceeds-sample');
  if (!text(conclusion.limitation?.cause) || !text(conclusion.limitation?.weakenedInference) ||
      !text(conclusion.priorComparisonLimit)) findings.push('missing-interpretation-limit');
  if (conclusion.followUp?.status !== 'future-work' || !text(conclusion.followUp.description)) findings.push('follow-up-not-proposed');
  return findings;
}

export function reportingCrosswalk(record) {
  const blockers = [];
  if (record.family === 'case') {
    if (record.writtenRelease !== 'recorded') blockers.push('written-release-unresolved');
    if (record.indirectIdentifiers !== 'none-declared') blockers.push('indirect-identifier-review-open');
  } else if (record.family === 'trial') {
    if (!text(record.analysisPopulation)) blockers.push('analysis-population-missing');
    const count = value => Number.isSafeInteger(value) && value >= 0;
    if (!count(record.analysisDenominator)) blockers.push('analysis-denominator-missing-or-invalid');
    if (!count(record.flow?.randomized) || !count(record.flow?.analyzed) ||
        record.flow.analyzed > record.flow.randomized) blockers.push('flow-counts-missing-or-invalid');
    else if (count(record.analysisDenominator) && record.analysisDenominator !== record.flow.analyzed) {
      blockers.push('analysis-denominator-does-not-match-flow.analyzed');
    }
  } else throw new TypeError('Expected case or trial manuscript family.');
  return { family: record.family, blockers, complianceVerdict: null };
}

export function normalizationPreview({ format, source, proseBlankLines }) {
  if (format !== 'markdown') return { status: 'unsupported-format', preview: source, changedLines: [] };
  const lines = source.split(/(\r\n|\n|\r)/);
  const changedLines = [];
  const protectedLines = new Set();
  let block = /^﻿?---[\t ]*$/.test(lines[0]) ? { type: 'front' } : null;
  for (let index = 0; index < lines.length; index += 2) {
    const line = lines[index];
    if (block) {
      protectedLines.add(index);
      if (block.type === 'front' && index !== 0 && /^(---|\.\.\.)[\t ]*$/.test(line) ||
          block.type === 'math' && /^ {0,3}\$\$[\t ]*$/.test(line) ||
          block.type === 'code' && new RegExp(`^ {0,3}${block.marker}{${block.length},}[\\t ]*$`).test(line)) block = null;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) block = { type: 'code', marker: fence[0], length: fence.length };
    else if (/^ {0,3}\$\$[\t ]*$/.test(line)) block = { type: 'math' };
    if (block) protectedLines.add(index);
  }
  for (const number of new Set(proseBlankLines)) {
    const index = (number - 1) * 2;
    if (!Number.isSafeInteger(number) || number < 1 || index >= lines.length || protectedLines.has(index) ||
        !/^[\t ]*$/.test(lines[index])) {
      throw new TypeError('Select only declared blank prose gaps.');
    }
    if (lines[index]) { lines[index] = ''; changedLines.push(number); }
  }
  return { status: 'preview', preview: lines.join(''), changedLines };
}

export function theoryBlueprint({ stagedVenue, checkedPlan, sections, notation }) {
  const findings = [];
  const seen = new Set();
  const symbols = byId(notation);
  if (!text(stagedVenue?.revision) || !Number.isSafeInteger(stagedVenue?.cap) || stagedVenue.cap < 1 ||
      checkedPlan.wordBudget !== stagedVenue.cap || !Number.isSafeInteger(checkedPlan.allocatedWords) ||
      checkedPlan.allocatedWords > stagedVenue.cap) findings.push('venue-cap-mismatch');
  if (!same(checkedPlan.sections.map(s => s.id), sections.map(s => s.id))) findings.push('section-order-mismatch');
  for (const row of byId(sections).values()) {
    if (row.dependsOn.some(id => !seen.has(id))) findings.push(`dependency-order:${row.id}`);
    seen.add(row.id);
    if (!['definition', 'derivation', 'theoretical-implication'].includes(row.mode) || row.measuredResultIds.length) {
      findings.push(`non-theoretical-evidence:${row.id}`);
    }
    for (const use of row.symbols) {
      const declared = symbols.get(use.id);
      if (!declared || declared.token !== use.token || !seen.has(declared.introducedIn)) {
        findings.push(`notation-drift:${row.id}:${use.id}`);
      }
    }
  }
  return findings;
}

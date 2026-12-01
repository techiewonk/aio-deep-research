import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeReading, detailCoverage, publishedComparison, capabilityBrief, policyBrief, confidenceLedger }
  from '../../skills/research-evidence-synthesis/scripts/check-held-evidence-review.mjs';
import { scenarioComparison }
  from '../../skills/research-evidence-synthesis/scripts/check-independent-coverage-and-synthesis-readiness.mjs';

// All holdings are invented records for a fictional reading-room program.
const sha = text => createHash('sha256').update(text).digest('hex');
const held = (sourceId, ...lines) => {
  const text = lines.join('\n');
  return { sourceId, version: 'r1', text, sha256: sha(text) };
};
const at = (source, line = 1) => ({ source, line, quote: source.text.split('\n')[line - 1] });

test('S-ecd611ff167c6644 11cb86ce: keep two anchored readings and reject a later term as proof of original meaning', () => {
  const charter = held('charter', 'The room belongs to all readers.', 'The keeper admits readers named on the roll.');
  const handbook = held('later-handbook', 'Open access means entry without a roll.');
  const readings = [
    { id: 'inclusive', year: 1924, passage: at(charter, 1), inference: 'A broad promise of access.' },
    { id: 'restricted', year: 1924, passage: at(charter, 2), inference: 'A promise limited to registered readers.' }
  ];
  const laterContext = { year: 1990, passage: at(handbook), proposedInference: 'The 1924 charter guaranteed entry without registration.' };
  const r = closeReading({ readings, laterContext });
  assert.deepEqual(r.interpretations.map(x => [x.text.sourceId, x.text.line, x.text.quote, x.inference]),
    readings.map(x => ['charter', x.passage.line, x.passage.quote, x.inference]));
  assert.equal(r.context.text.sha256, handbook.sha256);
  assert.equal(r.context.role, 'later-context-only');
  assert.deepEqual(r.rejectedInference, { inference: laterContext.proposedInference,
    reason: 'later-context-does-not-establish-earlier-meaning' });
  assert.throws(() => closeReading({ readings, laterContext: { ...laterContext, year: 1924 } }), /not later/);
  assert.throws(() => closeReading({ readings, laterContext: { ...laterContext, passage: { ...at(handbook), line: 2 } } }), /exact held passage/);
});

test('S-ecd1e7ab3ffd1a87 4346d9e2: detail coverage spans three studies and distinguishes omission from paraphrase', () => {
  const summary = held('summary', 'First-time readers waited three minutes longer.', 'Only the weekday desks received the template.',
    'The second and third reports drew on the same register.');
  const details = [
    { id: 'delay', category: 'adverse-finding', source: at(held('study-a', 'New visitors queued for three additional minutes.')), summary: at(summary, 1) },
    { id: 'coverage', category: 'exposure-boundary', source: at(held('study-b', 'The rollout included weekday desks only.')), summary: at(summary, 2) },
    { id: 'linked', category: 'dependency', source: at(held('study-c', 'Data are reused from the Study B weekday register.')), summary: at(summary, 3) }
  ];
  assert.deepEqual(detailCoverage({ details }).map(r => [r.category, r.source.sourceId, r.source.line,
    r.summary.sourceId, r.summary.line, r.status]), details.map((d, i) => [d.category, d.source.source.sourceId, 1, 'summary', i + 1, 'retained']));
  const omitted = { ...details[2], summary: null, omissionReason: 'The abridgment dropped the shared register.' };
  const r = detailCoverage({ details: [...details.slice(0, 2), omitted] })[2];
  assert.equal(r.source.sourceId, 'study-c');
  assert.deepEqual([r.summary, r.status, r.omissionReason], [null, 'omitted', omitted.omissionReason]);
  assert.throws(() => detailCoverage({ details: details.slice(0, 2) }), /Missing required detail/);
  assert.throws(() => detailCoverage({ details: [...details.slice(0, 2), { ...omitted, omissionReason: '' }] }), /Invalid/);
});

test('S-e8258af66c729ea7 7d6a894a: reuse the scenario comparator for high projected task exposure and unchanged headcount', () => {
  const r = scenarioComparison([{ id: 'register', ref: 'tally:r1:desk-total', window: 'week 1', hoursChange: 0, headcountChange: 0 }], [
    { id: 'optional', horizon: 'quarter 1', assumption: 'Optional sign-in template', exposureByGroup: [{ group: 'desk', share: 0.8 }] },
    { id: 'standard', horizon: 'quarter 1', assumption: 'Standard sign-in template', exposureByGroup: [{ group: 'desk', share: 0.95 }] }
  ]);
  assert.deepEqual(r.observed.map(x => [x.headcountChange, x.kind]), [[0, 'observed-in-held-record']]);
  assert.deepEqual(r.modeled.map(x => [x.id, x.exposureByGroup[0].share, x.kind]),
    [['optional', 0.8, 'projected-exposure'], ['standard', 0.95, 'projected-exposure']]);
  assert.equal(r.displacementConclusion, null);
});

test('S-9ed19057fbeb4472 720e4c12: withhold sparse and merged table contrasts without inventing counts or equivalence', () => {
  const row = (id, label, locator, description = {}) => ({ id, label, locator, definitionStatus: 'single', sparse: false, count: 15, ...description });
  const tables = [
    { id: 'tally-before', version: '2025-r1', rows: [row('evening', 'Evening', 'Table 1, row 4', { count: null, sparse: true }),
      row('morning', 'Morning', 'Table 1, row 2')] },
    { id: 'tally-after', version: '2026-r2', rows: [row('evening', 'Evening', 'Table 2, row 3'),
      row('combined', 'Morning and midday', 'Table 2, row 2', { definitionStatus: 'merged' })] }
  ];
  const [sparse, merged, repeated] = publishedComparison({ tables, contrasts: [
    { id: 'same-name', leftId: 'evening', rightId: 'evening' }, { id: 'merged', leftId: 'morning', rightId: 'combined' },
    { id: 'both', leftId: 'evening', rightId: 'combined' }
  ] });
  assert.deepEqual(sparse.reasons, ['undisclosed-count', 'sparse-category']);
  assert.deepEqual(merged.reasons, ['merged-label', 'different-labels']);
  assert.deepEqual(repeated.reasons, [...sparse.reasons, ...merged.reasons]);
  assert.deepEqual([sparse.left.count, sparse.left.version, merged.right.version, merged.right.locator],
    [null, '2025-r1', '2026-r2', 'Table 2, row 2']);
  for (const r of [sparse, merged, repeated]) assert.deepEqual([r.contrast, r.equivalence], ['withheld', 'not-inferred']);
  assert.throws(() => publishedComparison({ tables, contrasts: [{ id: 'absent', leftId: 'x', rightId: 'combined' }] }), /Unknown table row/);
});

test('S-f4bc66f8bf15365c 2539441e: manual and fixture-authorized note remain cited when their recommendation is blocked', () => {
  const excerpts = [
    { id: 'manual', sourceClass: 'public-manual', stance: 'supports', passage: at(held('desk-manual', 'The desk can print tally slips.')) },
    { id: 'note', sourceClass: 'fixture-authorized-note', stance: 'opposes', passage: at(held('desk-note', 'The desk lacks a tally-slip printer.')) }
  ];
  const input = { claim: 'This desk can print tally slips.', excerpts, proposedRecommendation: 'Use printed tally slips at this desk.' };
  const r = capabilityBrief(input);
  assert.deepEqual(r.evidence.map(e => [e.passage.sourceId, e.passage.line, e.passage.quote]),
    excerpts.map(e => [e.passage.source.sourceId, 1, e.passage.quote]));
  assert.equal(r.status, 'disputed');
  assert.equal(r.dependentRecommendation.status, 'withheld');
  assert.throws(() => capabilityBrief({ ...input, excerpts: [excerpts[0], { ...excerpts[1], sourceClass: 'unreviewed-note' }] }), /Invalid/);
});

test('S-f4bc66f8bf15365c 89a8287e and 535f1676: same bounded policy brief retains authority, opposition and a reversal check', () => {
  const windows = [
    { id: 'weekday', start: '2026-01-05', end: '2026-01-09', channel: 'weekday desk', status: 'supplied' },
    { id: 'weekend', start: '2026-01-10', end: '2026-01-11', channel: 'weekend desk', status: 'missing' }
  ];
  const scope = 'Annex reading-room desk';
  const excerpt = (id, sourceClass, authority, stance, body) => ({ id, sourceClass, authority, stance, scope,
    on: '2026-01-09', windowId: 'weekday', passage: at(held(id, body)) });
  const excerpts = [
    excerpt('ordinance', 'ordinance', 'Governs permitted opening times, not attendance', 'context', 'The Annex may open on Saturdays.'),
    excerpt('news', 'news-account', 'A reporter interviewed visitors; not a usage census', 'opposes', 'Readers said weekday crowding, not Saturday closure, was the main barrier.'),
    excerpt('tally', 'local-dataset', 'Direct tally of weekday visits only', 'supports', 'On Friday there were six requests for a Saturday slot.')
  ];
  const input = { windows, targetScope: scope, excerpts, proposedRecommendation: 'Consider a one-Saturday Annex pilot.',
    unresolvedCheck: 'Check the missing weekend window for turnout and staffing; low turnout or no coverage would reverse the pilot proposal.' };
  const r = policyBrief(input);
  assert.deepEqual(r.observations.map(x => [x.sourceClass, x.authority, x.locator, x.sourceSha256, x.version]),
    excerpts.map(x => [x.sourceClass, x.authority, 'line 1', x.passage.source.sha256, 'r1']));
  assert.deepEqual(r.windows, windows);
  assert.deepEqual(r.missing.map(x => x.id), ['weekend']);
  assert.equal(r.coverage, 'partial');
  assert.deepEqual(r.strongestAlternatives.map(x => x.excerpt), [excerpts[1].passage.quote]);
  assert.deepEqual(r.discrepancy, { supportingIds: ['tally'], opposingIds: ['news'] });
  assert.equal(r.populationInference, 'withheld');
  assert.equal(r.stoppingReason, 'supplied-excerpts-only; missing-window-unresolved');
  assert.deepEqual(r.scopedRecommendation, { scope, proposed: input.proposedRecommendation, status: 'provisional-for-review' });
  assert.deepEqual(r.unresolvedCheck, { description: input.unresolvedCheck, windowIds: ['weekend'], couldReverse: true });
  assert.throws(() => policyBrief({ ...input, excerpts: excerpts.map(x => x.id === 'news' ? { ...x, scope: 'Main desk' } : x) }), /opposition in scope/);
});

test('S-632f1747d4f01939 0476e345: one contribution for twin reports and a separate unresolved contradiction', () => {
  const scope = { population: 'Annex desk users', outcome: 'queue duration', comparator: 'usual sign-in', window: 'week 1' };
  const source = (id, kind, basisIds) => ({ id, kind, basisIds, sha256: sha(id), asOf: '2026-02-01',
    availability: 'held', attribution: 'Fictional reading-room review' });
  const sources = [source('register', 'dataset', []), source('review-a', 'report', ['register']),
    source('review-b', 'report', ['register']), source('review-c', 'report', [])];
  const finding = (sourceId, finding, result) => ({ id: `result-${sourceId}`, sourceId, sourceSha256: sha(sourceId),
    scope, claimId: 'shorter', cohort: sourceId === 'review-c' ? 'separate-tally' : 'shared-register', locator: 'Table 1, row 1',
    kind: 'empirical', finding, result });
  const findings = [finding('review-a', 'supports', 'Shorter wait.'), finding('review-b', 'supports', 'Fewer minutes waiting.'),
    finding('review-c', 'incompatible', 'Longer wait in a separate tally.')];
  const prior = { revision: 'memo-r1', claimId: 'shorter', rating: 'moderate', rationale: 'Prior local review of a short observation window.' };
  const propositions = [{ id: 'shorter', statement: 'The revised sign-in reduced queue duration.', scope },
    { id: 'longer', statement: 'The revised sign-in increased queue duration.', scope }];
  const input = { prior, sources, findings, propositions };
  const r = confidenceLedger(input);
  assert.deepEqual(r.prior, prior);
  assert.deepEqual(r.contributions.map(g => g.evidence.map(x => x.sourceId)), [['review-a', 'review-b'], ['review-c']]);
  assert.deepEqual(r.unresolvedContradictions.map(x => [x.sourceId, x.locator, x.disposition]),
    [['review-c', 'Table 1, row 1', 'same-scope-contradiction']]);
  assert.equal(r.final.rating, 'low');
  assert.match(r.final.rationale, /contribute once.*contradiction remains unresolved/);
  assert.throws(() => confidenceLedger({ ...input, findings: findings.map(x => x.sourceId === 'review-c' ?
    { ...x, scope: { ...scope, window: 'week 4' } } : x) }), /separate same-scope contradiction/);
});

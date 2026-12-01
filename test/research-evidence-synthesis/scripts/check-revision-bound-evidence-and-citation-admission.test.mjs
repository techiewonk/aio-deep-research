import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { corpusCitationAudit, sealPacket, auditPacket, sessionManifest, reconcileReferences,
  adjudicate, mapNeeds, scopedBrief, surveyComparison } from '../../../skills/research-evidence-synthesis/scripts/check-revision-bound-evidence-and-citation-admission.mjs';

const pin = value => createHash('sha256').update(value).digest('hex');
const at = (sourceId, locator = 'p. 2') => ({ sourceId, sourceSha256: pin(sourceId), locator });

test('revision-bound packet: corpus dispositions, draft bind, selective reopen and failed/contrary evidence', () => {
  const exportRow = (id, publishedOn, rev = id) => ({ id, publishedOn, sourceSha256: pin(rev) });
  const inputs = { cutoff: '2025-02-01', catalog: [
    { id: 'base', title: 'Reading room observations north' }, { id: 'other', title: 'Reading room observations south' },
    { id: 'late', title: 'Lamps in study rooms' }, { id: 'diff', title: 'Quiet study' },
  ], exports: [
    { id: 'export-a', sha256: pin('export-a'), records: [exportRow('base', '2025-01-01'), exportRow('diff', '2025-01-01')] },
    { id: 'export-b', sha256: pin('export-b'), records: [exportRow('base', '2025-01-01'), exportRow('late', '2025-02-02'),
      exportRow('diff', '2025-01-01', 'drift')] },
  ], queries: [{ id: 'query', title: 'Reading room observations' }, { id: 'retry', title: 'reading-room observations' }] };
  const init = corpusCitationAudit({ ...inputs, citations: [] });
  assert.deepEqual(init.pool, [['base', pin('base')]]);
  assert.deepEqual(init.titleReview.map(r => [r.status, r.candidates]), Array(2).fill(['ambiguous', ['base', 'other']]));
  assert.equal(init.dispositions.find(r => r.id === 'late').status, 'after-cutoff');
  assert.equal(init.dispositions.filter(r => r.status === 'cross-index-conflict').length, 2);
  const cited = corpusCitationAudit({ ...inputs, citations: [
    { id: 'bad-version', workId: 'base', sourceSha256: pin('older-base'), poolSha256: init.poolSha256 },
    { id: 'late', workId: 'late', sourceSha256: pin('late'), poolSha256: init.poolSha256 },
    { id: 'bad-pool', workId: 'base', sourceSha256: pin('base'), poolSha256: pin('older-pool') },
    { id: 'good', workId: 'base', sourceSha256: pin('base'), poolSha256: init.poolSha256 },
  ] });
  assert.deepEqual(cited.citations.map(r => r.status), ['revision-mismatch', 'outside-pool', 'stale-pool', 'matches-held-pool']);

  const before = { id: 'release-one', evidence: [
    { id: 'north', ...at('base'), stance: 'supporting', excerpt: 'North room visits increased.' },
    { id: 'south', ...at('rival'), stance: 'contrary', excerpt: 'South room visits fell.' },
    { id: 'absent', ...at('closed-register'), stance: 'failed', reason: 'Register unavailable.' },
    { id: 'hours', ...at('hours-list'), stance: 'supporting', excerpt: 'Hours stayed fixed.' },
  ], claims: [{ id: 'visits', evidenceIds: ['north', 'south', 'absent'] }, { id: 'hours', evidenceIds: ['hours'] }] };
  const receipt = sealPacket(before);
  assert.match(receipt.rendered.claims[0].paragraph, /supporting[\s\S]*contrary[\s\S]*Unavailable/);
  for (const [key, diff] of [['north', { excerpt: 'The first north observation was corrected.' }],
    ['north', { sourceSha256: pin('base-revised') }], ['south', { excerpt: 'South room visits stayed flat.' }]]) {
    const after = { ...before, id: 'release-two', evidence: before.evidence.map(r => r.id === key ? { ...r, ...diff } : r) };
    const checked = auditPacket(before, after, receipt);
    assert.deepEqual(checked.answers.map(r => [r.id, r.status]), [['visits', 'reopen'], ['hours', 'unchanged']]);
    assert.deepEqual(checked.changes.map(r => r.id), [key]);
    assert.equal(checked.renderedStatus, 'stale-packet');
    assert.deepEqual(checked.evidence.map(r => r.stance), ['supporting', 'contrary', 'failed', 'supporting']);
    assert.equal(checked.evidence.find(r => r.id === 'south').sourceSha256, pin('rival'));
  }
  const carry = { ...before, id: 'release-two' };
  assert.equal(auditPacket(before, carry, receipt).renderedStatus, 'evidence-current');
  assert.equal(auditPacket(before, carry, { ...receipt, rendered: { ...receipt.rendered, claims: [] } }).renderedStatus, 'invalid-receipt');
});

test('portable session manifest: present empty output is distinct from missing', () => {
  const manifest = { id: 'session', schemaVersion: 1, decision: null, required: ['findings', 'exclusions'], outputs: [
    { id: 'findings', sha256: pin('[]'), rows: [] }, { id: 'exclusions', sha256: pin('[]'), rows: [] },
  ] };
  const complete = sessionManifest(manifest);
  assert.deepEqual([complete.status, complete.missing, complete.decision], ['complete-empty', [], null]);
  assert.equal(complete.outputs.length, 2);
  const partial = sessionManifest({ ...manifest, id: 'partial', outputs: manifest.outputs.slice(0, 1) });
  assert.deepEqual([partial.status, partial.missing, partial.decision], ['incomplete', ['exclusions'], null]);
});

test('versioned toy references keep source vocabulary, unknown coverage and distinct assay units', () => {
  const measurement = (id, unit) => ({ id, ...at(id), design: 'independent', construct: 'indicator', contrast: 'A minus B', unit, effect: 1, se: 0.5 });
  const result = reconcileReferences({ pairs: [{ id: 'pair-one' }, { id: 'pair-two' }], snapshots: [
    { id: 'edition-a', sha256: pin('edition-a'), release: 'one', asOf: '2025-01-01',
      vocabulary: [{ id: 'amber', definition: 'Review category A' }], records: [{ id: 'entry-a', pairId: 'pair-one', label: 'amber', locator: 'row 1' }] },
    { id: 'edition-b', sha256: pin('edition-b'), release: 'two', asOf: '2025-01-02',
      vocabulary: [{ id: 'level-two', definition: 'Locally described category B' }], records: [{ id: 'entry-b', pairId: 'pair-one', label: 'level-two', locator: 'row 4' }] },
  ], target: { construct: 'indicator', contrast: 'A minus B', unit: 'toy-mass-per-volume' },
  measurements: [measurement('assay-a', 'toy-mass-per-volume'), measurement('assay-b', 'toy-count-per-area')] });
  assert.equal(result.pooling, 'blocked');
  assert.equal(result.comparison[1].reason, 'unsupported-unit-conversion');
  assert.equal(result.recommendation, null);
  assert.deepEqual(result.pairs[0].records.map(r => [r.label, r.sourceSha256, r.locator]), [
    ['amber', pin('edition-a'), 'row 1'], ['level-two', pin('edition-b'), 'row 4'],
  ]);
  assert.equal(result.pairs[0].status, 'reported-labels-not-harmonized');
  assert.equal(result.pairs[1].status, 'unknown');
  assert.deepEqual(result.pairs[1].coverage.map(r => r.status), ['uncovered', 'uncovered']);
});

test('dated adjudication keeps missing basis, overlap and located limits visible', () => {
  const src = (id, kind, asOf, basisIds = [], availability = 'held') => ({ id, kind, asOf, basisIds,
    availability, sha256: pin(id), attribution: `Fictional collection ${id}` });
  const scope = { population: 'north visitors', outcome: 'visits', comparator: 'last month', window: 'January' };
  const finding = (id, sourceId, population, cohort, finding, locator = 'p. 2') => ({ id, ...at(sourceId, locator),
    claimId: 'visits', cohort, kind: 'empirical', finding, scope: { ...scope, population }, result: `Reported ${finding}` });
  const result = adjudicate({ sources: [
    src('report-one', 'report', '2025-01-01'), src('data-rev-two', 'dataset', '2025-02-01', ['report-one'], 'unavailable'),
    src('news', 'derivative', '2025-02-02', ['data-rev-two']), src('repeat', 'derivative', '2025-01-04', ['report-one']),
    src('rival', 'report', '2025-01-05'),
  ], propositions: [{ id: 'visits', scope, statement: 'Visits increased' }, { id: 'other', scope, statement: 'Visits were flat' }],
  findings: [finding('original', 'report-one', 'north visitors', 'north', 'supports'),
    finding('updated', 'news', 'north visitors', 'north', 'supports'), finding('duplicate', 'repeat', 'north visitors', 'north', 'supports'),
    finding('opposite', 'rival', 'south visitors', 'south', 'incompatible', 'table 2')], });
  assert.ok(result.families.some(f => ['report-one', 'data-rev-two', 'news', 'repeat'].every(key => f.includes(key)) && !f.includes('rival')));
  assert.deepEqual(result.sources.slice(0, 3).map(r => [r.asOf, r.sha256, r.attribution]), [
    ['2025-01-01', pin('report-one'), 'Fictional collection report-one'],
    ['2025-02-01', pin('data-rev-two'), 'Fictional collection data-rev-two'],
    ['2025-02-02', pin('news'), 'Fictional collection news'],
  ]);
  assert.deepEqual(result.unsupported.map(r => [r.id, r.disposition, r.unavailableBasisIds]), [['updated', 'unsupported', ['data-rev-two']]]);
  const claim = result.claims[0];
  assert.equal(claim.verdict, 'unresolved');
  assert.deepEqual(claim.sharedCohorts, [['north', ['original', 'duplicate']]]);
  assert.deepEqual(claim.comparability, [{ findingId: 'opposite', fields: ['population'], ...at('rival', 'table 2') }]);
});

test('needs map separates a located subgroup referral gap from burden', () => {
  const result = mapNeeds([
    { id: 'burden', ...at('bulletin'), excerpt: 'The condition was recorded in several cases.', subgroup: 'age band A', kind: 'prevalence' },
    { id: 'observed', ...at('register', 'row 5'), excerpt: 'A recorded referral was not made.', subgroup: 'age band B',
      kind: 'documented-missed-referral', transition: 'intake to referral desk' },
  ]);
  assert.deepEqual(result.gaps.map(r => [r.id, r.subgroup, r.locator, r.transition]), [['observed', 'age band B', 'row 5', 'intake to referral desk']]);
  assert.deepEqual(result.burdenOnly.map(r => r.id), ['burden']);
  assert.equal(result.generalFailure, 'not-inferred');
});

test('scoped brief locates direct opposition and missing windows without generalizing', () => {
  const result = scopedBrief({ targetScope: 'north room', windows: [
    { id: 'notes', channel: 'public notice board', start: '2025-01-01', end: '2025-01-10', status: 'supplied' },
    { id: 'gap', channel: 'local bulletin', start: '2025-01-01', end: '2025-01-10', status: 'missing' },
  ], observations: [
    { id: 'first', ...at('notice'), windowId: 'notes', on: '2025-01-04', scope: 'north room', stance: 'supports', excerpt: 'Seats seemed easier to find.' },
    { id: 'second', ...at('context'), windowId: 'notes', on: '2025-01-05', scope: 'north room', stance: 'context', excerpt: 'Posted hours changed.' },
    { id: 'rival', ...at('account', 'notice 3'), windowId: 'notes', on: '2025-01-06', scope: 'north room', stance: 'opposes', excerpt: 'The room still filled before noon.' },
  ] });
  assert.equal(result.coverage, 'partial');
  assert.deepEqual(result.missing.map(r => [r.id, r.start, r.end]), [['gap', '2025-01-01', '2025-01-10']]);
  assert.deepEqual(result.strongestAlternatives.map(r => [r.id, r.on, r.locator]), [['rival', '2025-01-06', 'notice 3']]);
  assert.equal(result.observations.length, 3);
  assert.equal(result.populationInference, 'withheld');
});

test('two-brief survey index and appendix enforce anchors, units, reading depth and profile', () => {
  const papers = ['overview', 'full-one', 'full-two'].map((id, i) => ({ id, sha256: pin(id), depth: i ? 'full-text' : 'abstract' }));
  const briefs = ['shelves', 'timing'].map(id => ({ id, sha256: pin(id), taxonomy: `category:${id}` }));
  const fields = [{ id: 'result', depth: 'abstract', mandatory: true }, { id: 'setup', depth: 'full-text', mandatory: false }];
  const schema = briefs.map(({ id }, i) => ({ id, label: id, unit: i ? 'minutes' : 'counts', subsections: [id], fields }));
  const profile = { id: 'compact', minimumTables: 2, maxRowsPerTable: 3 };
  const row = (id, i, citationKey, mandatory = true, unit = schema[i].unit) => ({ id, tableId: schema[i].id,
    subsectionId: briefs[i].id, citationKey, unit, anchors: [
      ...(mandatory ? [{ id: 'result', value: '12', locator: 'summary', sourceSha256: pin(citationKey) }] : []),
      { id: 'setup', value: 'Evening setup', locator: 'methods', sourceSha256: pin(citationKey) },
    ] });
  const comparisons = [row('abstract-row', 0, 'overview'), row('full-row', 0, 'full-one'), row('unknown-key', 0, 'unknown'),
    row('second-table', 1, 'full-two'), row('missing-anchor', 1, 'full-two', false), row('different-unit', 1, 'full-two', true, 'counts')];
  const draft = [{ id: 'sentence', version: 'survey-one', comparisonId: 'full-row', sourceSha256: pin('full-one'), sentence: 'The shelf comparison reports 12 counts.' }];
  const input = { version: 'survey-one', papers, briefs, schema, profile, comparisons, draft };
  const hold = surveyComparison(input);
  assert.equal(hold.index.length, 6);
  assert.equal(hold.status, 'held');
  assert.deepEqual(hold.index[0].values, [{ id: 'result', value: '12', locator: 'summary' }, { id: 'setup', value: null, locator: null }]);
  assert.deepEqual(hold.index[0].gaps, [{ field: 'setup', reason: 'reading-depth' }]);
  assert.ok(hold.index[2].blockers.includes('unknown-citation-key'));
  assert.deepEqual(hold.index[4].blockers, ['mandatory-anchor:result']);
  assert.equal(hold.index[4].routeTo, 'timing');
  assert.deepEqual(hold.index[5].blockers, ['incompatible-unit']);
  assert.deepEqual(hold.appendix.map(t => t.rowIds), [['abstract-row', 'full-row'], ['second-table']]);
  assert.match(hold.appendix[0].markdown, /\| 12 \|  \| overview \|/);
  assert.match(hold.appendix[1].markdown, /minutes[\s\S]*\| full-two \|/);
  assert.equal(hold.minimumMet, true);
  assert.deepEqual(hold.crosswalk.map(r => [r.status, r.taxonomy, r.sourceSha256, r.fields[0].locator]),
    [['linked', 'category:shelves', pin('full-one'), 'summary']]);
  assert.equal(surveyComparison({ ...input, draft: [{ ...draft[0], sourceSha256: pin('full-one-previous') }] }).crosswalk[0].status, 'held');
  assert.equal(surveyComparison({ ...input, comparisons: comparisons.slice(0, 2) }).minimumMet, false);
  assert.equal(surveyComparison({ ...input, profile: { ...profile, maxRowsPerTable: 1 } }).layoutIssues[0].reason, 'too-many-rows');
  assert.equal(surveyComparison({ ...input, comparisons: hold.index.filter(r => !r.blockers.length)
    .map(r => comparisons.find(c => c.id === r.id)) }).status, 'ready-on-held-records');
});

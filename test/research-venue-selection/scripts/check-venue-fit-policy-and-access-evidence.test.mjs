import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accessEvidence, assessVenues, comparePreprints, countSimilar, reviseRequirements,
} from '../../../skills/research-venue-selection/scripts/check-venue-fit-policy-and-access-evidence.mjs';

const asOf = '2026-05-15';
const audience = 'local economics';
const articleType = 'research note';
const contribution = 'library lending costs';
const located = (source, extras = {}) => ({ source, revision: 'r1', checkedOn: '2026-05-01', ...extras });
const evidence = (kind, subject, extras = {}) => located(`${subject}/${kind}#record`, { kind, subject, ...extras });
const paper = (id, venueId) => located(`archive/${id}#abstract`, {
  id, venueId, title: `Library lending comparison ${id}`, publishedOn: '2026-02-03', articleType, contribution,
});
const index = 'regional list';
const lookup = (id, edition, state, checkedOn = '2026-05-01') => evidence('index', id, {
  index, edition, state, checkedOn, revision: edition, source: `regional-list/${edition}#${id}`,
});
const rule = (id, requirement) => evidence('article-rule', id, { articleType, requirement });
const venue = (id, plan, amount = 0) => ({
  id, plan, nearestId: `${id}1`, delta: 'Adds changes across lending seasons to the nearest single-season paper',
  scope: evidence('official-scope', id, { audience, access: 'open-access', publisher: `${id}-publisher` }),
  fee: evidence('official-fee', id, { amount, currency: 'USD', publisher: `${id}-publisher` }),
  independent: evidence('independent-legitimacy', id, { state: 'confirmed', publisher: 'fictional library directory' }),
  lookups: [lookup(id, '2026 annual', 'confirmed')], intake: evidence('official-intake', id, { state: 'accepting' }),
});
const study = () => ({
  asOf, recentFrom: '2025-01-01', manuscript: { audience, articleType, contribution, design: ['cost appendix'] },
  criteria: { openAccess: true, maxFee: 100, currency: 'USD', requireIndependent: true, index },
  venues: [
    { ...venue('A', { effort: 1, change: 'Summarize data limitations in the discussion' }, 50),
      deskRisk: 'Editors might prefer a broader survey', rule: rule('A', 'cost appendix') },
    venue('B', { effort: 2, change: 'Move the sensitivity analysis to Supplement S1' }),
    { ...venue('C', { effort: 1, change: 'Expand the methods note' }, 250), lookups: [], independent: null },
  ],
  papers: [paper('A1', 'A'), paper('A2', 'A'), paper('B1', 'B'),
    paper('C1', 'C'), paper('C2', 'C'), paper('C3', 'C'),
    { ...paper('C1', 'C'), source: 'discovery/duplicates#C1' }],
});

test('contribution gate, evidence-backed OA alternatives, unknown editorial chance and concrete fallback', () => {
  const seed = study();
  const { ranked, fallback, decisions, actionable } = assessVenues(seed);
  assert.deepEqual(ranked.map(row => [row.id, row.rank]), [['A', 1], ['B', 2]]);
  assert.deepEqual(actionable, ['A', 'B']);
  assert.deepEqual(fallback, { id: 'B', change: 'Move the sensitivity analysis to Supplement S1', conditional: false });
  const [a, b, c] = decisions;
  assert.equal(a.nearest.source, 'archive/A1#abstract');
  assert.equal(b.nearest.source, 'archive/B1#abstract');
  assert.deepEqual(a.contributionGate, { status: 'supported', delta: seed.venues[0].delta });
  assert.equal(a.rule.source, 'A/article-rule#record');
  assert.equal(b.rule, null);
  assert.equal(a.conjecture, 'Editors might prefer a broader survey');
  assert.equal(a.editorialChance, 'unknown');
  for (const row of [a, b]) {
    assert.equal(row.scope.access, 'open-access');
    assert.equal(row.fee.source, `${row.id}/official-fee#record`);
    assert.equal(row.legitimacy.source, `${row.id}/independent-legitimacy#record`);
  }
  assert.equal(b.fee.amount, 0); // zero is supported by explicit fee evidence
  assert.equal(c.legitimacy, null);
  assert.equal(c.indexing.state, 'unknown');
  const equalFit = assessVenues({ ...seed, papers: seed.papers.filter(row => row.id !== 'A2') });
  assert.equal(equalFit.ranked[0].id, 'A'); // same match counts; less rework wins
  const noDelta = structuredClone(seed);
  noDelta.venues[0].delta = '';
  assert.equal(assessVenues(noDelta).decisions[0].actionable, false);
});

test('design feasibility and verified active status are distinct from match counts and metrics', () => {
  const seed = study();
  seed.venues[2] = { ...venue('C', seed.venues[2].plan), lookups: [], rule: rule('C', 'longitudinal panel') };
  let result = assessVenues(seed);
  assert.equal(result.decisions[2].missingDesign, 'longitudinal panel');
  assert.ok(result.decisions[2].reasons.includes('missing-design'));
  assert.equal(result.fallback.change, 'Move the sensitivity analysis to Supplement S1');
  seed.venues[1].intake = { ...seed.venues[1].intake, checkedOn: '2026-06-01' }; // outside snapshot
  seed.venues[2].intake = evidence('official-intake', 'C', { state: 'closed' });
  seed.metrics = [
    located('metric/a#value', { id: 'A', label: 'impact', value: 2, provider: 'Local A', field: 'economics', period: '2025', window: '2 years' }),
    located('metric/c#value', { id: 'C', label: 'impact', value: 99, provider: 'Local B', field: 'planning', period: '2025', window: '5 years' }),
  ];
  result = assessVenues(seed);
  assert.deepEqual(result.actionable, ['A']);
  assert.deepEqual(result.decisions.map(row => row.intake), ['accepting', 'unknown', 'closed']);
  assert.equal(result.decisions[2].intakeEvidence.source, 'C/official-intake#record');
  assert.equal(result.fallback.conditional, true);
  assert.deepEqual(result.metrics.pairs[0].differences, ['provider', 'field', 'window']);
  assert.equal(result.metrics.pairs[0].directComparison, false);
  assert.equal(result.metrics.metrics[1].source, 'metric/c#value');
});

test('deduplicate paper hits before counting, then reject the frequency leader over budget', () => {
  const seed = study();
  seed.venues[2].independent = venue('C', seed.venues[2].plan).independent;
  const result = assessVenues(seed);
  assert.deepEqual(result.decisions.map(row => [row.id, row.similarCount]), [['A', 2], ['B', 1], ['C', 3]]);
  assert.deepEqual(result.decisions[2].reasons, ['over-budget']);
  assert.deepEqual(result.actionable, ['A', 'B']);
  seed.venues[2].fee.amount = 100;
  assert.equal(assessVenues(seed).ranked[0].id, 'C');
  const conflicting = countSimilar([...seed.papers, paper('C1', 'B')], asOf);
  assert.deepEqual(conflicting.conflicts, ['C1']);
  assert.equal(conflicting.counts.get('C'), 2);
});

test('retain conflicting edition and lookup dates without using index disagreement as a fit verdict', () => {
  const seed = study();
  seed.criteria.requireIndex = true;
  seed.venues[1].lookups.push(lookup('B', '2025 annual', 'not-listed', '2025-10-03'));
  const result = assessVenues(seed);
  const b = result.decisions[1];
  assert.deepEqual(b.indexing.evidence.map(row => [row.edition, row.checkedOn, row.source]), [
    ['2026 annual', '2026-05-01', 'regional-list/2026 annual#B'],
    ['2025 annual', '2025-10-03', 'regional-list/2025 annual#B'],
  ]);
  assert.equal(b.indexing.conflict, true);
  assert.equal(b.indexing.state, 'unknown');
  assert.deepEqual(b.unresolved, ['indexing']);
  assert.equal(b.contributionGate.status, 'supported');
  assert.equal(b.nearest.source, 'archive/B1#abstract');
  assert.deepEqual(result.actionable, ['A']);
});

test('preprint policies: explicit conflict versus insufficient evidence, no deposit', () => {
  const journal = located('journal/planned#preprints', { allowed: {
    license: ['attribution'], moderation: ['scope-check'], updates: ['versioned'], anonymization: ['hide-authors'],
  } });
  const servers = [
    located('server/a#deposit', { id: 'A', policy: {
      license: 'all-rights-reserved', moderation: 'scope-check', updates: 'no-updates', anonymization: 'show-authors',
    } }),
    located('server/b#deposit', { id: 'B', checkedOn: '2026-04-02', policy: {
      license: 'attribution', moderation: 'scope-check', updates: 'versioned',
    } }),
  ];
  const [a, b] = comparePreprints({ journal, servers, asOf });
  assert.deepEqual([a.status, b.status], ['incompatible', 'unverified']);
  assert.deepEqual(Object.values(a.checks).map(check => check.status), ['incompatible', 'compatible', 'incompatible', 'incompatible']);
  assert.deepEqual(Object.values(b.checks).map(check => check.status), ['compatible', 'compatible', 'compatible', 'unverified']);
  assert.equal(a.journal.source, 'journal/planned#preprints');
  assert.equal(b.server.checkedOn, '2026-04-02');
  assert.deepEqual([a.upload, b.upload], [false, false]);
  servers[1].policy.anonymization = 'hide-authors';
  const [, compatible] = comparePreprints({ journal, servers, asOf });
  assert.equal(compatible.status, 'compatible');
  assert.equal(compatible.upload, false);
});

test('directory inclusion, article access labels and official fees are separate evidence', () => {
  const venueId = 'A';
  const issn = 'toy-ISSN-A';
  const articleId = 'A1';
  const directory = evidence('directory', issn, { venueId, state: 'listed' });
  const article = evidence('article-metadata', articleId, { venueId, issn, accessLabel: 'open-access' });
  const args = { venueId, issn, directory, articleId, article, asOf };
  const result = accessEvidence(args);
  assert.equal(result.directoryInclusion, 'listed');
  assert.equal(result.listing.checkedOn, '2026-05-01');
  assert.equal(result.metadata.issn, result.issn);
  assert.equal(result.metadata.subject, result.articleId);
  assert.equal(result.articleAccessLabel, 'open-access');
  assert.equal(result.articleAccess, 'unknown');
  assert.equal(result.feeStatus, 'unknown');
  assert.equal(result.charge, null);
  assert.equal('quality' in result, false);
  const mismatch = accessEvidence({ ...args, article: { ...article, issn: 'toy-ISSN-B' } });
  assert.equal(mismatch.articleAccessLabel, 'unknown');
});

test('versioned profiles preserve policy locators and require passages in the manuscript', () => {
  const oldProfile = located('guide/initial', { venueId: 'A', articleType,
    abstractLimit: { words: 200, section: 'abstract' },
    declarations: [{ id: 'funding', section: 'mandatory/funding' }],
  });
  const newProfile = located('guide/revised', { venueId: 'A', articleType, revision: 'r2',
    abstractLimit: { words: 150, section: 'length/abstract' },
    declarations: [{ id: 'funding', section: 'required/funding' }, { id: 'materials', section: 'required/materials' }],
  });
  const manuscript = { abstractWords: 175, passages: [{ id: 'funding', locator: 'draft#funding', text: 'No dedicated funding.' }],
    coverMetadata: { materials: 'Provided' },
  };
  const [old, current] = reviseRequirements({ oldProfile, newProfile, manuscript, asOf });
  assert.deepEqual([old.stale, current.stale], [true, false]);
  assert.deepEqual([old.abstract.status, current.abstract.status], ['pass', 'over-limit']);
  assert.deepEqual([old.abstract.policy, current.abstract.policy], [
    { source: 'guide/initial', revision: 'r1', checkedOn: '2026-05-01', section: 'abstract' },
    { source: 'guide/revised', revision: 'r2', checkedOn: '2026-05-01', section: 'length/abstract' },
  ]);
  assert.deepEqual(current.declarations.map(row => [row.status, row.policy.section, row.passage?.locator ?? null]), [
    ['located', 'required/funding', 'draft#funding'], ['missing-passage', 'required/materials', null],
  ]);
});

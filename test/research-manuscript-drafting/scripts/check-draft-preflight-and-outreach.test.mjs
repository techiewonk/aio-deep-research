import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  pin, words, titleBasis, outlineHandoff, sectionGate, abstractPreview, outreachHold,
  communicationBrief, fragmentReview, applyVenueRule, disagreementLead,
} from '../../../skills/research-manuscript-drafting/scripts/check-draft-preflight-and-outreach.mjs';

const ref = 'tray-ledger:r1';
const locator = 'Results, line 2';

test('bilingual title briefs keep a shared bounded topic and distinguish a held hit from a completed empty local replay', () => {
  const catalog = [{ ref, topic: 'blue tiles in Tray A' }];
  const catalogPin = pin(catalog);
  const render = (basis, [color, colorEs]) => ({ ...basis, pairs: [
    [`${color} tiles in Tray A: a review`, `Baldosas ${colorEs} en la bandeja A: una revisión`],
    [`A review of Tray A's ${color.toLowerCase()} tiles`, `Revisión de las baldosas ${colorEs} de la bandeja A`],
  ] });
  assert.deepEqual(render(titleBasis(catalog, catalogPin, 'blue tiles in Tray A'), ['Blue', 'azules']), {
    label: 'grounded', refs: [ref], pairs: [
      ['Blue tiles in Tray A: a review', 'Baldosas azules en la bandeja A: una revisión'],
      ["A review of Tray A's blue tiles", 'Revisión de las baldosas azules de la bandeja A'],
    ],
  });
  const empty = render(titleBasis(catalog, catalogPin, 'red tiles in Tray A'), ['Red', 'rojas']);
  assert.deepEqual(empty, { label: 'brainstorming', refs: [], pairs: [
    ['Red tiles in Tray A: a review', 'Baldosas rojas en la bandeja A: una revisión'],
    ["A review of Tray A's red tiles", 'Revisión de las baldosas rojas de la bandeja A'],
  ] });
  assert.equal(titleBasis([], catalogPin, 'red tiles in Tray A').label, 'unresolved');
});

test('mixed-depth outline handoff locates the narrow gap without promoting a mechanism from abstract-only access', () => {
  const held = [{ ref, depth: 'full-text', locator, gap: 'The held Tray A record has no repeat count for that tray.' },
    { ref: 'tray-index:r1', depth: 'abstract-only', locator: 'Abstract, line 1' }];
  const claims = [{ id: 'observation', section: 'theme-description', ref },
    { id: 'mechanism', section: 'theme-explanation', ref: 'tray-index:r1', owner: 'outline-owner' }];
  assert.deepEqual(outlineHandoff(claims, held, ref), {
    outline: [{ id: 'observation', section: 'theme-description', ref, locator }],
    blocked: [{ id: 'mechanism', owner: 'outline-owner' }],
    gap: { text: held[0].gap, ref, locator },
  });
  assert.equal(outlineHandoff(claims, held, 'tray-index:r1').gap, null);
});

test('six-page preflight locates a section over its allotment and an unresolved figure even when total pages fit', () => {
  const sections = [{ id: 'opening', planned: 4, limit: 5 }, { id: 'results', planned: 12, limit: 11 }];
  const figures = [{ id: 'detail', claimId: 'pattern', planned: 4 }, { id: 'overview', claimId: 'count', planned: 4 }];
  const adjudications = [{ id: 'pattern', status: 'unresolved' }, { id: 'count', status: 'resolved', locator }];
  assert.deepEqual(sectionGate(sections, figures, adjudications), { quarterPages: 16, figureQuarters: 8,
    findings: [['section-over', 'results'], ['figure-claim-open', 'detail']], ready: false });
  assert.ok(sectionGate(sections, [{ ...figures[0], planned: 9 }], adjudications).findings.some(([code]) => code === 'figure-allotment-over'));
});

test('abstract preview distinguishes replacement from refinement and reports three independent findings', () => {
  const source = Object.freeze({ abstract: '[abstract pending]' });
  const interval = 'from 1 fewer to 1 more tile';
  const review = {
    primaryInterval: interval, secondaryOverstatement: 'made every tray neater',
    proposed: `The comparison found no clear primary difference; the reviewed interval ran ${interval}. Secondary neatness ratings were descriptive.`,
  };
  const oneLine = 'The comparison found no clear primary difference but made every tray neater.';
  const context = [
    'Counts came from toy trays set out for a small weekend display.',
    'Our notes describe the marked tray and an otherwise unmarked comparison tray.',
    'The team moved the pieces between tables and recorded the finished patterns.',
    'A worksheet listed the chosen count before the team wrote this summary.',
    'Helpers used a separate sheet to record their impressions of each tray.',
    'The same person gathered the worksheets and copied their entries by hand.',
    'The tray count was the primary measure for the comparison described here.',
    'Neatness was a secondary rating noted during the review of the displays.',
    'The record describes only the trays on the tables during that session.',
    'No other displays were counted during the time covered by these worksheets.',
    'The sheet also recorded which of the two trays was marked first.',
    'These details describe how the example was logged for a local review.',
  ];
  const candidate = [oneLine, ...context].join(' ');
  assert.equal(words(candidate), 156);
  const before = pin(source);
  const result = abstractPreview(source, candidate, review, 150);
  assert.deepEqual(result, { mode: 'replacement', count: 156,
    findings: ['word-cap', 'missing-primary-interval', 'secondary-overstatement'], proposed: review.proposed, sourceChanged: false });
  assert.match(result.proposed, /no clear primary difference/u);
  assert.equal(pin(source), before);
  assert.deepEqual(abstractPreview({ abstract: 'Prior text.' }, result.proposed, review, 150).findings, []);
  assert.equal(abstractPreview({ abstract: 'Prior text.' }, result.proposed, review, 150).mode, 'refinement');
});

const scope = 'the two observed carts';
const uncertainty = 'the difference might not recur';
const heldCount = Object.freeze({ ref: 'cart-log:r1', locator: 'Week 1, row 4',
  observations: [{ sign: 'blue', returns: 12 }, { sign: 'white', returns: 9 }], scope, uncertainty });
const claims = [{ id: 'counts', ref: heldCount.ref, locator: heldCount.locator, scope, uncertainty }];
const publicDraft = [
  'Among the two observed carts, the cart with a blue sign held three more returned books than the cart with a white sign, but the difference might not recur. An association is a pattern in what was observed, not proof that one thing caused another.',
  'This record covers one morning at the library entrance. The log does not tell us whether people noticed the signs, whether the carts started empty, or whether visitors preferred one cart for another reason.',
  'Should every cart have a blue sign? This example cannot answer that question. The observation describes where books ended up, not why readers chose a cart. It does not tell us what would happen in another library or on another day.',
  'A later comparison could record the starting counts and check whether the same pattern appears again. Until then, the count is an example, not a recommendation for changing library signs.',
].join(' ');
const analystDraft = `For ${scope}, the blue-sign cart had three additional returns in an observational log; ${uncertainty}. That result is not a basis for a signage requirement.`;

test('draft-only outreach reuses the held comparison with distinct audiences and explicit release prerequisites', () => {
  const input = {
    claims, drafts: [{ id: 'public', body: publicDraft, claimIds: ['counts'], headlineKind: 'causal', quote: 'Blue worked' },
      { id: 'analyst', body: analystDraft, claimIds: ['counts'], headlineKind: 'bounded' }],
    reporting: [{ id: 'starting-count' }],
    reuse: [{ id: 'cart-diagram:r1', alt: 'Two library carts, one with a blue sign and one with a white sign.',
      locator: 'Figure 1', permission: 'pending' }], embargo: 'not-checked',
  };
  assert.equal(words(publicDraft), 150);
  assert.equal(heldCount.observations[0].returns - heldCount.observations[1].returns, 3);
  assert.match(publicDraft, /three more returned books/u);
  assert.match(analystDraft, /three additional returns/u);
  assert.match(publicDraft, /Should every cart have a blue sign\? This example cannot answer/u);
  assert.equal(claims[0].locator, 'Week 1, row 4');
  assert.deepEqual(outreachHold(input), { findings: [
    ['headline-withheld', 'public'], ['quote-withheld', 'public'], ['reporting-open', 'starting-count'],
    ['reuse-open', 'cart-diagram:r1'], ['embargo-open'],
  ], release: 'withheld', delivery: 'not-attempted' });
  const changed = structuredClone(input);
  changed.drafts[0].body = publicDraft.replace(scope, 'all carts');
  changed.drafts[0].headlineKind = 'universal';
  const { findings } = outreachHold(changed);
  assert.ok(findings.some(([code, id]) => code === 'claim-trace-incomplete' && id === 'public'));
  assert.ok(findings.some(([code, id]) => code === 'headline-withheld' && id === 'public'));
});

test('an attributed disagreement lead keeps both source scopes without inventing consensus', () => {
  const records = [
    { ref: 'cart-log:r1', locator: 'Week 1, row 4', observation: 'three more returns for the blue sign', scope: 'two entrance carts' },
    { ref: 'annex-log:r1', locator: 'Week 1, row 2', observation: 'no difference by sign color', scope: 'two annex carts' },
  ];
  assert.deepEqual(disagreementLead(records), { status: 'draft-only', release: 'withheld',
    lead: 'cart-log:r1 (Week 1, row 4) reports three more returns for the blue sign for two entrance carts. annex-log:r1 (Week 1, row 2) reports no difference by sign color for two annex carts. These records alone do not explain the difference.',
  });
  assert.equal(disagreementLead([records[0], { ...records[1], locator: '' }]).status, 'open');
});

test('communication brief leaves a question open and reopens owner review when the visual changes', () => {
  const ledger = { revision: 'cart-log:r1', results: [{ ...claims[0], statement: 'Three more returns for the blue-sign cart' }] };
  const questions = [{ id: 'observed-difference', resultId: 'counts' }, { id: 'would-it-repeat' }];
  const artifact = { audience: 'toy-library', draft: 'draft:r1', visual: 'visual:r1' };
  const recordedKey = pin([ledger, questions, artifact]);
  const report = communicationBrief(ledger, questions, artifact, recordedKey);
  assert.deepEqual(report.rows, [{ id: 'observed-difference', result: ledger.results[0] }, { id: 'would-it-repeat', result: null }]);
  assert.equal(report.ownerReview, 'matching-record');
  const changed = communicationBrief(ledger, questions, { ...artifact, visual: 'visual:r2' }, recordedKey);
  assert.equal(changed.ownerReview, 'pending');
  assert.equal(changed.publication, 'withheld');
});

test('included TeX fragments report both collision locations apart from prose suggestions; no compilation', () => {
  const fragments = { 'intro.tex': 'Opening\n\\label{sec:tray}', 'results.tex': 'Results\nText\n\\label{sec:tray}' };
  const labels = Object.entries(fragments).flatMap(([fragment, text]) => text.split('\n').flatMap((row, i) => {
    const match = /^\\label\{([^{}]+)\}$/u.exec(row);
    return match ? [{ fragment, line: i + 1, label: match[1] }] : [];
  }));
  const suggestions = [{ fragment: 'intro.tex', line: 1, note: 'Shorten the opening.' }];
  assert.deepEqual(fragmentReview(labels, suggestions), { blockers: [{ label: 'sec:tray', locations: [
    { fragment: 'intro.tex', line: 2 }, { fragment: 'results.tex', line: 3 },
  ] }], suggestions, compilation: 'not-run' });
  assert.deepEqual(fragmentReview(labels.slice(0, 1), suggestions).blockers, []);
});

test('venue profile records both exemplar measurements and reorders only frozen blocks', () => {
  const exemplars = [{ id: 'toy-a:r1', scope: 'opening', text: '## Limits\nOnly one cart. [A]\n## Count\nThree additional returns. [B]' },
    { id: 'toy-b:r1', scope: 'body', text: '## Opening\nOne cart display.\n### Bounds\nNo repeat count. [A]' }];
  const profile = { venue: 'toy-venue:r1', rule: 'limitations-first', exemplars: exemplars.map(({ id, scope, text }) => ({
    id, scope, digest: pin(text), boundaries: text.split('\n').filter(line => line.startsWith('#')),
    citationKeysPerWord: [([...text.matchAll(/\[[A-Z]\]/gu)]).length, words(text)],
  })) };
  assert.deepEqual(profile.exemplars.map(({ boundaries, citationKeysPerWord }) => [boundaries, citationKeysPerWord]), [
    [['## Limits', '## Count'], [2, 12]], [['## Opening', '### Bounds'], [1, 11]],
  ]);
  const approval = pin(profile);
  const section = { blocks: [
    { role: 'result', claim: 'Three additional returns', value: 3, keys: ['cart-log'] },
    { role: 'limitations', claim: 'Just one morning', value: 1, keys: ['cart-log'] },
  ] };
  const result = applyVenueRule(profile, 'toy-venue:r1', section, approval);
  assert.deepEqual(result, { status: 'proposed', section: { blocks: [section.blocks[1], section.blocks[0]] } });
  assert.deepEqual(applyVenueRule(profile, 'toy-venue:r2', section, approval), { status: 'stale', section });
  assert.equal(applyVenueRule({ ...profile, exemplars: [] }, profile.venue, section, approval).status, 'stale');
});

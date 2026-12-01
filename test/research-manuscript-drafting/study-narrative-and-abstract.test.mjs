import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { extract, profiles, shorten } from '../../skills/research-manuscript-drafting/scripts/check-evidence-linked-abstract-replay.mjs';
import { digest, reviewAbstract, reviewDiscussion, reviewTransition } from '../../skills/research-manuscript-drafting/scripts/check-study-narrative-and-abstract.mjs';

const asset = new URL('../../skills/research-manuscript-drafting/assets/study-narrative-and-abstract.md', import.meta.url);
const [narrative, abstract] = [...readFileSync(asset, 'utf8').matchAll(/^```json\r?\n([\s\S]*?)\r?\n```$/gm)]
  .map(([, block]) => JSON.parse(block));
const { source, metadata } = abstract;
const paper = profiles.paper;
const findPassage = (draft, locator = source.resultLocator) => draft.flatMap(section => section.excerpts).find(row => row.locator === locator);
const codes = review => review.findings.map(row => row.code);

function expectAbstractRejection(review, code) {
  assert.equal(review.headingsPass, true);
  assert.equal(review.lengthPass, true);
  assert.equal(review.pass, false);
  assert.ok(codes(review).includes(code));
}

// F-1af873d28c1f566f

test('S-6d6eba9050c684d0: reject an untested rival and connect E2 to the motivating E1 result', () => {
  const { studies, draft } = narrative.transition;
  assert.match(draft.sentence, /Experiment 2 rules out prior route familiarity/);
  const review = reviewTransition(studies, draft);
  assert.deepEqual(review.findings, [{ code: 'rival-untested', rival: 'prior route familiarity' }]);
  assert.deepEqual(review.replacement, {
    from: 'E1/Table 1/turns', observation: 'Visitors took fewer wrong turns on color-labeled routes.',
    to: 'E2/Protocol/question', rationale: 'Does the E1 pattern also appear when routes have more junctions?',
  });
  const broken = structuredClone(studies);
  broken[1].motivation.result = 'E1/Table 1/completion';
  assert.deepEqual(reviewTransition(broken, draft), { findings: [{ code: 'missing-rationale-link' }], replacement: null });
});

test('36620b63: trace main and contradictory evidence to prior work and separate an untested prediction', () => {
  const { evidence, draft } = narrative.discussion;
  const review = reviewDiscussion(evidence, draft);
  assert.deepEqual(review.crosswalk.map(row => [row.locator, row.priorWork[0].locator, row.priorWork[0].stance, row.designLimit]), [
    ['E1/Table 1/turns', 'Fictional note A/Table 2/turns', 'consistent', 'Route assignment was observational.'],
    ['E1/Table 1/completion', 'Fictional note B/Table 3/completion', 'conflicting', 'Completion time was recorded in one building only.'],
  ]);
  assert.equal(review.followUp, 'Test whether the pattern recurs in a different building.');
  assert.ok(codes(review).includes('prediction-not-tested'));
  assert.ok(codes(review).includes('omitted-result'));
  assert.equal(review.hypothesis, 'Color labels may help visitors remember route branches.');
});

test('f2afec5b: record an omitted prespecified null and unmeasured mechanism independently', () => {
  const { evidence, draft } = narrative.discussion;
  const review = reviewDiscussion(evidence, draft);
  assert.deepEqual(review.findings.filter(row => ['omitted-result', 'missing-prior-link', 'mechanism-not-measured'].includes(row.code)), [
    { code: 'omitted-result', locator: 'E1/Table 1/completion' },
    { code: 'missing-prior-link', locator: 'E1/Table 1/completion', prior: 'Fictional note B/Table 3/completion' },
    { code: 'mechanism-not-measured', id: 'memory' },
  ]);
  assert.equal(review.crosswalk[1].role, 'prespecified secondary');
  assert.match(review.crosswalk[1].outcome, /interval included zero/);
  assert.equal(review.hypothesis, draft.mechanism.text);
  assert.ok(review.crosswalk.every(row => row.outcome !== review.hypothesis));
  assert.equal(review.followUp, draft.prediction.text);
  const repaired = { results: review.crosswalk.map(row => ({ ...row, priorLocators: row.priorWork.map(work => work.locator) })),
    mechanism: { ...draft.mechanism, as: 'hypothesis' }, prediction: { ...draft.prediction, as: 'follow-up' } };
  assert.deepEqual(reviewDiscussion(evidence, repaired).findings, []);
});

test('02889716: enforce 250-word structure, retain effect and interval, and propose scoped metadata', () => {
  const draft = extract(source, paper);
  const input = { source, profile: paper, draft, title: metadata.title, metadata };
  const review = reviewAbstract(input);
  assert.equal(review.pass, true);
  assert.deepEqual(review.headings, ['Background', 'Methods', 'Results', 'Limitations', 'Conclusions']);
  assert.equal(review.cap, 250);
  assert.ok(review.words > 0 && review.words <= 250);
  assert.equal(findPassage(draft).text, 'Color-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).');
  assert.deepEqual(review.proposal.indexTerms, ['wayfinding', 'color-labeled routes', 'wrong turns', 'observational comparison']);
  assert.equal(review.proposal.title, 'Color-labeled routes and wrong turns: an observational comparison');
  const wrongHeading = structuredClone(draft);
  wrongHeading[0].heading = 'Purpose';
  assert.ok(codes(reviewAbstract({ ...input, draft: wrongHeading })).includes('headings-mismatch'));
  const tooLong = structuredClone(draft);
  tooLong[0].excerpts[0].text += ' extra'.repeat(250);
  assert.ok(codes(reviewAbstract({ ...input, draft: tooLong })).includes('over-cap'));
  const drift = structuredClone(draft);
  findPassage(drift).text = findPassage(drift).text.replace('per visit', 'per minute');
  expectAbstractRejection(reviewAbstract({ ...input, draft: drift }), 'source-text-mismatch');
});

// F-b2d30e297a135618
const { components, unresolvedMethod } = abstract;
const pins = { Method: digest(components.Method.text), Experiments: digest(components.Experiments.text) };

test('701b5b48: a matching pin and complete results do not clear an unresolved Method', () => {
  const profile = { ...paper, requireReady: true, noCitations: true };
  const draft = extract(source, profile);
  const input = { source, profile, draft, components, pins };
  const unresolved = reviewAbstract({ ...input, components: { ...components, Method: unresolvedMethod },
    pins: { ...pins, Method: digest(unresolvedMethod.text) } });
  assert.deepEqual(unresolved.findings, [{ code: 'component-unresolved', name: 'Method' }]);
  expectAbstractRejection(unresolved, 'component-unresolved');
  assert.ok(unresolved.links.some(link => link.locator === source.resultLocator));
  const resolved = reviewAbstract(input);
  assert.equal(resolved.pass, true);
  assert.ok(resolved.words <= resolved.cap);
  assert.equal(findPassage(draft).text, 'Color-labeled routes averaged 1.2 fewer wrong turns per visit (95% CI: 0.4 to 2.0 fewer).');
  assert.equal(findPassage(draft, 'Discussion/1').text, 'The study was observational and limited to one building.');
  const drift = structuredClone(draft);
  findPassage(drift).text = findPassage(drift).text.replace('per visit', 'per building');
  expectAbstractRejection(reviewAbstract({ ...input, draft: drift }), 'source-text-mismatch');
});

test('b478034d: revise causal title and abstract together without weakening the observational limit', () => {
  const draft = extract(source, paper);
  const initial = structuredClone(draft);
  findPassage(initial, 'Conclusion/1').text = abstract.initialConclusion;
  const input = { source, profile: paper, draft, metadata, title: metadata.title };
  const causal = reviewAbstract({ ...input, title: abstract.initialTitle, draft: initial });
  expectAbstractRejection(causal, 'title-not-aligned');
  assert.ok(codes(causal).includes('source-text-mismatch'));
  assert.equal(reviewAbstract({ ...input, draft: initial }).pass, false);
  assert.equal(reviewAbstract({ ...input, title: abstract.initialTitle }).pass, false);
  const revised = reviewAbstract(input);
  assert.equal(revised.pass, true);
  assert.equal(revised.proposal.title, 'Color-labeled routes and wrong turns: an observational comparison');
  assert.equal(revised.proposal.rationale, 'The observations compare existing routes without assigning signage; report an association, not a causal effect.');
  assert.equal(findPassage(draft, 'Conclusion/1').text, 'Color labels were associated with fewer wrong turns on the observed routes.');
  assert.equal(findPassage(draft, 'Discussion/1').text, 'The study was observational and limited to one building.');
  const broadened = structuredClone(draft);
  findPassage(broadened, 'Discussion/1').text = 'The study was observational and included multiple buildings.';
  expectAbstractRejection(reviewAbstract({ ...input, draft: broadened }), 'source-text-mismatch');
});

test('d8616ff2: pin Spanish inputs and independently flag unsupported numbers, units and citation markers', () => {
  const profile = { language: 'es', cap: 100, requireReady: true, noCitations: true, sections: [
    ['Contexto', 'background'], ['Método', 'method'], ['Resultados', 'result'], ['Conclusión', 'limitation', 'conclusion'],
  ] };
  const draft = extract(source, profile);
  const input = { source, profile, draft, components, pins };
  assert.equal(reviewAbstract(input).pass, true);
  assert.deepEqual(reviewAbstract(input).headings, ['Contexto', 'Método', 'Resultados', 'Conclusión']);
  for (const name of ['Method', 'Experiments']) {
    const changed = { ...components, [name]: { ...components[name], text: `${components[name].text}\nDifferent revision.` } };
    assert.deepEqual(reviewAbstract({ ...input, components: changed }).findings, [{ code: 'component-pin-mismatch', name }]);
  }
  const wrongNumber = structuredClone(draft);
  findPassage(wrongNumber).text = findPassage(wrongNumber).text.replace('1,2', '4,2');
  expectAbstractRejection(reviewAbstract({ ...input, draft: wrongNumber }), 'source-text-mismatch');
  assert.ok(!codes(reviewAbstract({ ...input, draft: wrongNumber })).includes('venue-citation-prohibited'));
  const cited = structuredClone(draft);
  findPassage(cited).text += ' [@fictional-note]';
  expectAbstractRejection(reviewAbstract({ ...input, draft: cited }), 'venue-citation-prohibited');
  assert.ok(!codes(reviewAbstract({ ...input, profile: { ...profile, noCitations: false }, draft: cited })).includes('venue-citation-prohibited'));
  const wrongUnit = structuredClone(draft);
  findPassage(wrongUnit).text = findPassage(wrongUnit).text.replace('por visita', 'por minuto');
  expectAbstractRejection(reviewAbstract({ ...input, draft: wrongUnit }), 'source-text-mismatch');
  // Even a matching revised pin cannot connect an excerpt absent from that revision.
  const missing = { ...components.Experiments, text: components.Experiments.text.split('\n').slice(0, 2).join('\n') };
  assert.deepEqual(reviewAbstract({ ...input, components: { ...components, Experiments: missing },
    pins: { ...pins, Experiments: digest(missing.text) } }).findings,
  [{ code: 'component-excerpt-missing', name: 'Experiments', locator: source.resultLocator }]);
});

test('fc076408: trim optional material, rejecting short candidates that sacrifice uncertainty or scope', () => {
  const profile = { ...paper, cap: 60 };
  const initial = extract(source, profile, { expanded: true });
  const audit = draft => reviewAbstract({ source, profile, draft });
  assert.ok(audit(initial).words > profile.cap);
  assert.deepEqual(audit(initial).findings, [{ code: 'over-cap' }]);
  const draft = shorten(source, profile, initial);
  assert.equal(audit(draft).pass, true);
  assert.equal(findPassage(draft, 'Method/appendix'), undefined);
  assert.deepEqual(findPassage(draft), findPassage(initial));
  assert.deepEqual(findPassage(draft, 'Discussion/1'), findPassage(initial, 'Discussion/1'));
  const noInterval = structuredClone(draft);
  findPassage(noInterval).text = findPassage(noInterval).text.replace(' (95% CI: 0.4 to 2.0 fewer)', '');
  expectAbstractRejection(audit(noInterval), 'source-text-mismatch');
  const noLimit = structuredClone(draft);
  noLimit.find(section => section.heading === 'Limitations').excerpts = [];
  expectAbstractRejection(audit(noLimit), 'unverified-required-passage');
  const tooTight = { ...profile, cap: 10 };
  const impossible = shorten(source, tooTight, initial);
  assert.deepEqual(impossible, draft);
  assert.deepEqual(reviewAbstract({ source, profile: tooTight, draft: impossible }).findings, [{ code: 'over-cap' }]);
});

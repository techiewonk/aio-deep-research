import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { eligibilityReview, exportChapter, pageReview, previewFramingEdit, proofTextReview,
  sha256, strengthenedPageReview, texFindings, textMetrics }
  from '../../../skills/research-manuscript-drafting/scripts/check-offline-manuscript-text-and-page-checks.mjs';

const fixtureMd = readFileSync(new URL('../../../skills/research-manuscript-drafting/assets/offline-manuscript-text-and-page-checks.md', import.meta.url), 'utf8');
const fixtures = [...fixtureMd.matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm)].map(([, json]) => JSON.parse(json));
const [first] = fixtures;

const texPins = {
  source: 'f56986806cd77821cf598a21d50808910de6b7c12549b2b740385c58c78660c9',
  target: '1951168337bafb2599ec1f3a9e03dc8457ca83500facae1de663edc0086f9ff2',
  drift: '26520362e917595bf4c9e315c1bb40fd08529fda83f2c3662d31615be04ecae2',
};
const pagePins = {
  source: 'ce95586b60f517efaaf3b5d4e4515602b4f215190ac7fcd2e3288739ba79054b',
  target: '336d0678472b5aa9260c2daa0d50ae9794fb6813525cc59d3a6f4dabf76ea825',
};
const f1 = 'F-5eb1ba0f70d1f3f1';

test(`${f1} metrics: original contraction/punctuation counts; consolidated named empty receipt`, () => {
  for (const { text, words, sentences, wordsPerSentence } of first.metrics) {
    const actual = textMetrics(text);
    assert.deepEqual(actual, { tokenizer: 'ascii-apostrophe/1', words, sentences, wordsPerSentence,
      readability: words === 0 ? 'unavailable' : 'words-per-sentence' });
  }
  assert.deepEqual(textMetrics(''), { tokenizer: 'ascii-apostrophe/1', words: 0, sentences: 0,
    wordsPerSentence: null, readability: 'unavailable' });
});

test(`${f1} tutorial: recompute worked result and exercise and retain caveat in Markdown export`, () => {
  const seed = first.tutorial;
  assert.equal(sha256(JSON.stringify(seed.rows)), '2ef52394331eb39dcd0446dfcef666dd8661520811dda4189cb51b19338bb6e9');
  const exported = exportChapter(seed);
  assert.equal(exported, `# Comparing two toy rows\n\nSeed: toy-counter-v1\n\n`
    + `Worked example: A = [2, 4, 6]; its mean is **${seed.workedMean}**.\n\n`
    + `Exercise: B = [3, 6, 9]. By how much does its mean exceed A's?\n\n`
    + `Answer: **${seed.exerciseDifference}**.\n\nCaveat: ${seed.caveat}\n`);
  assert.match(exportChapter({ ...seed, rows: { ...seed.rows, B: [3, 6, 12] } }), /Answer: \*\*3\*\*/);
  assert.throws(() => exportChapter({ ...seed, caveat: ' ' }), /caveat missing/);
});

test(`${f1} TeX original: prose can change while label, cite key and equation remain exact`, () => {
  const { source, target, drift } = first.tex;
  assert.notEqual(source, target);
  assert.deepEqual(texFindings(source, target, texPins), []);
  assert.deepEqual(texFindings(source, drift, { ...texPins, target: texPins.drift }), [
    { kind: 'label', before: ['\\label{sec:timing}'], after: ['\\label{sec:delay}'] },
    { kind: 'citation', before: ['\\cite{counter}'], after: ['\\cite{counter2}'] },
    { kind: 'equation', before: ['$y=x-1$'], after: ['$y=x+1$'] },
  ]);
  assert.throws(() => texFindings(source, drift, texPins), /target digest mismatch/);
});

test(`${f1} translation consolidated: pinned page-text map, changed sign and key, layout unverified`, () => {
  const { source, target } = first.pages;
  const review = pageReview(source, target, pagePins, 'pond');
  const location = { anchor: 'pond', originalPage: 2, derivativePage: 3 };
  assert.deepEqual(review.location, location);
  assert.equal(review.layout, 'unverified');
  assert.deepEqual(review.findings.filter(f => f.kind !== 'figure-reference-reflow'), [
    { kind: 'equation', before: ['$x-1$'], after: ['$x+1$'], ...location },
    { kind: 'citation', before: ['[@pond]'], after: ['[@pond2]'], ...location },
  ]);
  assert.throws(() => pageReview(source + '\n', target, pagePins, 'pond'), /source digest mismatch/);
});

test(`${f1} page excerpt original: locate sign drift and moved figure reference on original page`, () => {
  const { source, target } = first.pages;
  const { findings } = pageReview(source, target, pagePins, 'pond');
  assert.equal(findings.find(f => f.kind === 'equation')?.originalPage, 2);
  assert.deepEqual(findings.find(f => f.kind === 'figure-reference-reflow'), {
    kind: 'figure-reference-reflow', ref: '[fig:pond]', originalLine: 4, derivativeLine: 5,
    anchor: 'pond', originalPage: 2, derivativePage: 3,
  });
});

const f2 = 'F-c721bac30d0a5016';
const second = fixtures[1];
const strengthPins = {
  source: 'b1c9ab9376d15675de08db36b6474742c6317407bdb20ad6bb0aa57664cbc9f0',
  target: '03ff3c04cde10c314252da94bd989119f41c40404682612e74ecc5e79231f50f',
};
const proofPins = {
  source: 'f27145d5edd39d05fb09f0dc12ad9f81f5e39a7e22a19ae7fc1de0b945d4de5e',
  target: 'cc148ca49273d7acffe0c27901d0422a1295bde606f7ef705fea1a3379af2bdd',
};
const eligibilityPins = {
  source: '6cccdfe7b92ad5801a168f6abff057250b44d9a11a7c2d4caced14014918e5f0',
  target: 'f8112ca0f4f58dab40edbd2e97b622e66928ad1a5072fb3d2d9136d8f6d1145a',
};

test(`${f2} shifted-page excerpt original: locate strengthening against the authoritative source`, () => {
  const { source, target } = second.strength;
  const review = strengthenedPageReview(source, target, strengthPins, 'queue');
  assert.equal(review.authority, 'original');
  assert.deepEqual(review.findings.find(f => f.kind === 'qualifier'), {
    kind: 'qualifier', before: { phrase: 'may vary', meaning: 'tentative' },
    after: { phrase: 'varie nécessairement', meaning: 'certain' },
    anchor: 'queue', originalPage: 2, derivativePage: 3,
  });
  const tentative = target.replace('varie nécessairement', 'peut varier');
  assert.deepEqual(strengthenedPageReview(source, tentative, { ...strengthPins, target: sha256(tentative) }, 'queue')
    .findings.map(f => f.kind), ['citation']);
});

test(`${f2} shifted-page consolidated: pin the excerpt pair, locate changed key, and leave layout unverified`, () => {
  const { source, target } = second.strength;
  const review = strengthenedPageReview(source, target, strengthPins, 'queue');
  const loc = { anchor: 'queue', originalPage: 2, derivativePage: 3 };
  assert.deepEqual(review.location, loc);
  assert.deepEqual(review.findings.find(f => f.kind === 'citation'), {
    kind: 'citation', before: ['[@queue]'], after: ['[@queue2]'], ...loc,
  });
  assert.equal(review.layout, 'unverified');
  assert.throws(() => strengthenedPageReview(source, target + '\n', strengthPins, 'queue'), /target digest mismatch/);
  const duplicate = `${target}\f{#queue}\n`;
  assert.throws(() => strengthenedPageReview(source, duplicate, { ...strengthPins, target: sha256(duplicate) }, 'queue'),
    /exactly one page anchor/);
});

test(`${f2} text proof: detect changed unit, marker and certainty with exact source/derivative pins`, () => {
  const { source, target } = second.proof;
  assert.deepEqual(proofTextReview(source, target, proofPins), {
    sourceSha256: proofPins.source, derivativeSha256: proofPins.target,
    translation: 'unverified', layout: 'unverified', findings: [
      { kind: 'quantity', before: ['8 ms'], after: ['8 s'] },
      { kind: 'citation', before: ['[@toy-queue]'], after: ['[@toy-delay]'] },
      { kind: 'qualifier', before: { phrase: 'may be', meaning: 'tentative' },
        after: { phrase: 'est certainement de', meaning: 'certain' } },
    ],
  });
  assert.throws(() => proofTextReview(source + '\n', target, proofPins), /source digest mismatch/);
  assert.throws(() => proofTextReview(source, target + '\n', proofPins), /target digest mismatch/);
  const corrected = 'Le délai fictif pourrait être de 8 ms [@toy-queue].\n';
  const replay = proofTextReview(source, corrected, { ...proofPins, target: sha256(corrected) });
  assert.deepEqual(replay.findings, []);
  assert.deepEqual([replay.translation, replay.layout], ['unverified', 'unverified']);
});

test(`${f2} copyedit: 2 ms, interval, caveat and cite key survive; unrelated bytes are unchanged`, () => {
  const { prefix, verbose, plain, claim, suffix } = second.copyedit;
  const source = Buffer.from(prefix + verbose + claim + suffix);
  assert.equal(sha256(source), '0d281226f1757763d610a669fe9ac6639f06b86c2806707f5bc6ac0bc9126786');
  const start = Buffer.byteLength(prefix);
  const edited = previewFramingEdit(source, start, verbose, plain);
  assert.equal(sha256(edited), 'c0bc88a569bb898aa772a1f371636283d8e4c951236e8e7a4879e9095061bf5b');
  assert.ok(edited.length < source.length);
  assert.deepEqual(edited.subarray(0, start), source.subarray(0, start));
  assert.deepEqual(edited.subarray(start + Buffer.byteLength(plain)), source.subarray(start + Buffer.byteLength(verbose)));
  for (const token of ['2 ms', '−3 to 7 ms', 'The interval includes zero', 'cannot rule out no difference', '[@toy-clock]']) {
    assert.ok(edited.includes(token));
  }
  assert.deepEqual(edited.subarray(-Buffer.byteLength(suffix)), Buffer.from(suffix));
  assert.throws(() => previewFramingEdit(source, prefix.length, verbose, plain), /stale framing anchor/);
});

test(`${f2} eligibility: flag reversed negation, retain dose units and route the unresolved term`, () => {
  const { source, target } = second.eligibility;
  const report = eligibilityReview(source, target, eligibilityPins);
  assert.deepEqual(report.findings, [{ kind: 'eligibility-negation',
    before: { phrase: 'must not be included', meaning: 'excluded' },
    after: { phrase: 'doivent être inclus', meaning: 'included' } }]);
  assert.ok(source.includes('5 mg') && target.includes('5 mg'));
  assert.deepEqual(report.open, [{ term: 'Luma class', owner: 'bilingual-reviewer', status: 'unresolved', retainedInDerivative: true }]);
  const corrected = target.replace('doivent être inclus', 'ne doivent pas être inclus');
  const replay = eligibilityReview(source, corrected, { ...eligibilityPins, target: sha256(corrected) });
  assert.deepEqual(replay, { findings: [], open: report.open });
  const unitAndTermDrift = corrected.replace('5 mg', '5 g').replace('[OPEN: Luma class]', 'Luma class');
  const drift = eligibilityReview(source, unitAndTermDrift, { ...eligibilityPins, target: sha256(unitAndTermDrift) });
  assert.deepEqual(drift.findings.map(f => f.kind), ['quantity']);
  assert.deepEqual(drift.open, [{ ...report.open[0], retainedInDerivative: false }]);
});

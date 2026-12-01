import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveClosure, auditArgument, communicationBrief, introductionFollowups, readEditions,
  replayDiagnostics, sha, surveyPatterns } from '../../../skills/research-manuscript-drafting/scripts/check-manuscript-revision-evidence.mjs';

const pin = text => ({ text, sha256: sha(text) });
const member = (file, text) => ({ file, snapshot: pin(text) });
const codes = report => report.findings.map(row => row.code);

test('non-IMRaD excerpt keeps two incompatible page numbers and two interpretive readings', () => {
  const excerpt = 'The lantern waited by the door.';
  const editions = [{ edition: 'Workshop edition', translator: 'Translator A', page: 14, line: 2, snapshot: pin(`Chapter 1\n${excerpt}`) },
    { edition: 'Pocket edition', translator: 'Translator B', page: 39, line: 1, snapshot: pin(excerpt) }];
  const input = { editions, excerpt, reading: 'The lantern can suggest welcome.', counterreading: 'The pause can suggest hesitation instead.' };
  const report = readEditions(input);
  assert.equal(report.excerpt, excerpt);
  assert.deepEqual(report.sources, editions.map(({ edition, translator, page, line, snapshot }) => ({ edition, translator, page, line, sha256: snapshot.sha256 })));
  assert.deepEqual(report.readings, [{ kind: 'interpretation', text: input.reading }, { kind: 'interpretation', text: input.counterreading }]);
  assert.throws(() => readEditions({ ...input, excerpt: 'The lantern went out.' }), /locator/);
});

test('archive-only dependency walk finds a transitive outside reference and never runs TeX', () => {
  const main = member('main.tex', String.raw`\input{sections/trays.tex}`);
  const section = member('sections/trays.tex', String.raw`\includegraphics{../../author/tray.pdf}`);
  const outside = member('author/tray.pdf', 'synthetic outside copy');
  const report = archiveClosure({ entry: main.file, members: [main, section, outside] });
  assert.deepEqual(report, { status: 'blocked', build: 'not-run', findings: [{ code: 'outside-archive', reference: '../../author/tray.pdf',
    source: { file: section.file, line: 1, sha256: section.snapshot.sha256 } }] });
  const internal = member(section.file, String.raw`\includegraphics{../figures/tray.pdf}`);
  assert.deepEqual(codes(archiveClosure({ entry: main.file, members: [main, internal] })), ['missing-member']);
  assert.deepEqual(archiveClosure({ entry: main.file, members: [main, internal, member('figures/tray.pdf', 'held figure bytes')] }),
    { status: 'declared-references-resolved', build: 'not-run', findings: [] });
});

const manifest = rows => sha(JSON.stringify(rows.map(({ file, snapshot }) => [file, snapshot.sha256])));
test('held TeX diagnostics retain error/warning source lines and require the repaired record pair', () => {
  const main = member('main.tex', String.raw`\input{trays.tex}`);
  const broken = member('trays.tex', 'Trays\nSee \\ref{width}.\nThe width is $x_{.$');
  const fixed = member('trays.tex', 'Trays\\label{width}\nSee \\ref{width}.\nThe width is $x_{1}$.');
  const members = [main, broken];
  const repaired = [main, fixed];
  const log = pin(JSON.stringify({ manifestSha256: manifest(members), exit: 1, outputSha256: null, diagnostics: [
    { severity: 'warning', code: 'unresolved-label', file: broken.file, line: 2, quote: '\\ref{width}' },
    { severity: 'error', code: 'malformed-math', file: broken.file, line: 3, quote: '$x_{.$' },
  ] }));
  const stale = pin('fictional earlier output');
  const failure = replayDiagnostics({ members, log, output: stale });
  assert.equal(failure.status, 'not-ready');
  assert.equal(failure.outputSha256, null);
  assert.deepEqual(failure.findings, [{ code: 'build-failed' },
    { code: 'unresolved-label', severity: 'warning', source: { file: broken.file, line: 2, sha256: broken.snapshot.sha256 } },
    { code: 'malformed-math', severity: 'error', source: { file: broken.file, line: 3, sha256: broken.snapshot.sha256 } }]);
  const output = pin('fictional repaired output bytes');
  const repairedLog = pin(JSON.stringify({ manifestSha256: manifest(repaired), exit: 0, outputSha256: output.sha256, diagnostics: [] }));
  assert.equal(replayDiagnostics({ members: repaired, log, output }).status, 'not-ready');
  assert.deepEqual(codes(replayDiagnostics({ members: repaired, log: repairedLog, output: stale })), ['current-output-needed']);
  assert.deepEqual(replayDiagnostics({ members: repaired, log: repairedLog, output }), { manifestSha256: manifest(repaired),
    logSha256: repairedLog.sha256, outputSha256: output.sha256, findings: [], status: 'held-records-current', compiler: 'not-run' });
});

const introText = 'Los ensayos con bandejas estrechas son comunes.\nEste es el primer ensayo de etiquetas.\nLas etiquetas mejoran la clasificación.\nDefinir «clasificación estable».';
const introduction = pin(introText);
const related = { scope: 'narrow-trays', rows: [
  { category: 'printed labels', role: 'close counterexample in wide trays', snapshot: pin('Printed labels were tried in wide trays.'), line: 1, quote: 'wide trays' },
  { category: 'colored dividers', role: 'alternative method, not a label trial', snapshot: pin('Dividers partition the trays.'), line: 1, quote: 'Dividers' },
] };
test('Introduction and Related Work retain reference roles, distinct searches and the outdated Abstract', () => {
  const input = { introduction, abstract: { snapshot: pin('This is the first label trial.'), quote: 'first label trial', line: 1, scope: 'all' },
    unsupported: [{ line: 1, quote: 'son comunes', query: 'frequency of narrow-tray trials in the toy catalog' },
      { line: 2, quote: 'Este es el primer ensayo de etiquetas', query: 'prior tray label trials by tray width' }], related,
    contribution: { gapLine: 2, gapQuote: 'Este es el primer ensayo de etiquetas', gapScope: 'all', line: 3, quote: 'mejoran la clasificación' },
    term: { quote: 'clasificación estable', line: 4 },
    rationale: { text: 'Repeat the label comparison on narrow trays, which the held comparisons did not cover.', population: 'narrow-trays', topic: 'sorting',
      result: { population: 'narrow-trays', topic: 'sorting', status: 'completed', snapshot: pin('Narrow trays needed fewer moves.'), line: 1, quote: 'fewer moves' } } };
  const report = introductionFollowups(input);
  assert.equal(report.status, 'not-ready');
  assert.deepEqual(codes(report), ['evidence-needed', 'evidence-needed', 'related-gap-conflict', 'abstract-novelty-stale', 'experiment-needed', 'author-terminology-review']);
  assert.deepEqual(report.findings.slice(0, 2).map(row => [row.source.line, row.query, row.state]), input.unsupported.map(row => [row.line, row.query, 'not-run']));
  assert.equal(report.findings[3].source.sha256, input.abstract.snapshot.sha256);
  assert.equal(report.findings[5].owner, 'author');
  assert.deepEqual(report.boundedRationale, { population: 'narrow-trays', text: input.rationale.text,
    result: { line: 1, sha256: input.rationale.result.snapshot.sha256 } });
  assert.equal(introductionFollowups({ ...input, rationale: { ...input.rationale, population: 'all' } }).boundedRationale, null);
  assert.deepEqual(report.roles.map(row => [row.category, row.role, row.sha256]), related.rows.map(row => [row.category, row.role, row.snapshot.sha256]));
  assert.throws(() => introductionFollowups({ ...input, unsupported: input.unsupported.map(row => ({ ...row, query: 'same' })) }), /distinct/);
});

const sections = [
  { section: 'title', snapshot: pin('Labels improve sorting in every tray.') },
  { section: 'introduction', snapshot: pin('The held comparisons do not cover narrow trays.\n\\label{trays}') },
  { section: 'results', snapshot: pin('Narrow trays needed fewer moves.\nRemoving the divider gave no clear change.\nBlue paint dried overnight.\n\\label{trays}') },
  { section: 'conclusion', snapshot: pin('The tested narrow trays needed fewer moves.\nIn the same trays, the divider check found no clear change.') },
];
const results = [
  { id: 'moves', topic: 'sorting', population: 'narrow-trays', section: 'results', line: 1, quote: 'needed fewer moves', outcome: 'descriptive', disclosed: true },
  { id: 'divider', topic: 'sorting', population: 'narrow-trays', section: 'results', line: 2, quote: 'no clear change', outcome: 'null', disclosed: false },
  { id: 'paint', topic: 'paint', population: 'narrow-trays', section: 'results', line: 3, quote: 'Blue paint', outcome: 'descriptive', disclosed: true },
];
const scoped = { id: 'bounded', section: 'conclusion', line: 1, quote: 'tested narrow trays', topic: 'sorting', population: 'narrow-trays', results: ['moves'] };
test('reverse outline and contribution audit retain orphan, omitted null, title scope and assembly issues separately', () => {
  const headline = { id: 'headline', section: 'title', line: 1, quote: 'in every tray', topic: 'sorting', population: 'all', results: ['moves'] };
  const report = auditArgument({ sections, results, claims: [headline, { ...scoped, results: ['moves', 'paint'] }], pdf: 'fictional earlier PDF' });
  assert.equal(report.status, 'not-ready');
  assert.deepEqual(codes(report), ['scope-mismatch', 'unrelated-result', 'orphan-result', 'omitted-null-result', 'orphan-result']);
  assert.equal(report.findings[0].supportedPopulation, 'narrow-trays');
  assert.deepEqual(report.findings.at(-1), { code: 'orphan-result', id: 'paint', source: { section: 'results', line: 3, sha256: sections[2].snapshot.sha256 } });
  assert.deepEqual(report.staticAssembly, [{ code: 'duplicate-label', label: 'trays',
    first: { section: 'introduction', line: 2, sha256: sections[1].snapshot.sha256 }, source: { section: 'results', line: 4, sha256: sections[2].snapshot.sha256 } }]);
  assert.deepEqual(report.reverseOutline.at(-1).claims[0].results, ['moves']);
  const nullClaim = { ...scoped, id: 'ablation', line: 2, quote: 'no clear change', results: ['divider'] };
  const alignedResult = { ...sections[2], snapshot: pin(sections[2].snapshot.text.replace('\\label{trays}', '')) };
  const aligned = auditArgument({ sections: [sections[3], alignedResult, sections[1]], claims: [scoped, nullClaim],
    results: [results[0], { ...results[1], disclosed: true }] });
  assert.equal(aligned.status, 'no-declared-blockers');
  assert.deepEqual(aligned.reverseOutline[0].claims.map(row => row.results), [['moves'], ['divider']]);
});

test('three permitted survey samples count documents, keep section locators and label advice separately', () => {
  const scan = (id, pattern, section) => ({ id, permitted: true, snapshot: pin(`${section}\n${pattern}`), occurrences: [{ pattern, section, line: 2, quote: pattern }] });
  const surveys = [scan('A', 'scope before catalog', 'Overview'), scan('B', 'scope before catalog', 'Introduction'), scan('C', 'comparison table', 'Synthesis')];
  surveys[0].occurrences.push({ ...surveys[0].occurrences[0] });
  const report = surveyPatterns({ surveys: [...surveys, { id: 'withheld', permitted: false }], recommendation: 'Consider a scope statement first.' });
  assert.deepEqual(report.observations.map(({ pattern, surveyCount, corpusSize }) => [pattern, surveyCount, corpusSize]), [['scope before catalog', 2, 3], ['comparison table', 1, 3]]);
  assert.deepEqual(report.observations.flatMap(row => row.locators).map(row => [row.id, row.section, row.line, row.sha256]),
    [surveys[0], ...surveys].map(row => [row.id, row.occurrences[0].section, 2, row.snapshot.sha256]));
  assert.deepEqual(report.recommendation, { kind: 'template-advice', text: 'Consider a scope statement first.' });
});

test('public brief binds plain result, scope and uncertainty and reopens review after visual changes', () => {
  const result = { id: 'moves', snapshot: pin('Three toy runs; mean difference -1 move; uncertain.'), line: 1, quote: 'mean difference -1 move',
    plainText: 'Sorting took one fewer move on average.', scope: 'Three toy runs only.', uncertainty: 'We do not know if the difference would recur.' };
  const questions = [{ question: 'What changed in the toy runs?', resultId: 'moves' }, { question: 'Did labels cause the change?' }];
  const summary = pin(`${result.plainText} ${result.scope} ${result.uncertainty}`);
  const visual = pin(`Proposed caption only. ${summary.text}`);
  const review = { resultSha256: result.snapshot.sha256, summarySha256: summary.sha256, visualSha256: visual.sha256 };
  const input = { result, questions, summary, visual, review };
  const baseline = communicationBrief(input);
  assert.equal(baseline.ownerReview, 'matching-held-record');
  assert.equal(baseline.release, 'not-authorized');
  assert.deepEqual(baseline.rows, [{ question: questions[0].question, resultId: 'moves', source: { line: 1, sha256: result.snapshot.sha256 },
    plainText: result.plainText, scope: result.scope, uncertainty: result.uncertainty }, { question: questions[1].question, status: 'open' }]);
  const revised = communicationBrief({ ...input, visual: pin(visual.text.replace(result.uncertainty, '')) });
  assert.equal(revised.ownerReview, 'required');
  assert.deepEqual(revised.findings, [{ code: 'missing-result-qualification', part: 'visual' }]);
  assert.equal(communicationBrief({ ...input, visual: pin(`${visual.text} New caption order proposed.`) }).ownerReview, 'required');
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as legacy from '../../../skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs';
import * as canonical from '../../../skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const legacyScript = 'skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs';
const script = 'skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs';
const result = Object.freeze({ resultId: 'R-waterwheel', revision: 'ledger-v3', locator: 'fictional-ledger.tsv:row 7',
  text: 'Among small demonstration waterwheels, the lever was associated with a lag of 1497.6 ms in 8 of 20 runs. Tentative estimate. Indoor bench only. “The wheel turned slowly.”',
  population: 'small demonstration waterwheels', count: 8, denominator: 20,
  display: Object.freeze({ amount: '1.50', unit: 's' }), relation: 'association', certainty: 'tentative',
  uncertainty: 'tentative estimate', limitation: 'indoor bench only', quotation: 'The wheel turned slowly.' });
const base = 'Among small demonstration waterwheels, the lever was associated with a lag of 1.50 s in 8 of 20 runs. Tentative estimate. Indoor bench only. “The wheel turned slowly.”';
const draft = (id, brief, prose = base, observed = {}, extras = {}) => ({ id, brief, resultId: result.resultId,
  revision: `${id}-v2`, locator: `${id}.txt:lines 4–5`, text: prose,
  observed: { population: result.population, count: result.count, denominator: result.denominator,
    display: result.display, relation: result.relation, certainty: result.certainty, quotation: result.quotation, ...observed }, ...extras });
function invoke(entry, input) {
  const { error, status, signal, stdout, stderr } = spawnSync(process.execPath, [entry], { cwd: root, input, encoding: 'utf8' });
  if (error) throw error;
  return { status, signal, stdout, stderr };
}
function paired(input) {
  const output = invoke(script, input);
  assert.deepEqual(invoke(legacyScript, input), output);
  return output;
}
function run(drafts, status, results = [result]) {
  const input = JSON.stringify({ kind: 'derivative-fidelity-worklist', schemaVersion: 1, results, drafts });
  const output = paired(input);
  assert.equal(output.status, status, output.stderr);
  if (status === 2) {
    assert.equal(output.stdout, '');
    return output.stderr;
  }
  assert.equal(output.stderr, '');
  const report = JSON.parse(output.stdout);
  assert.deepEqual(Object.keys(report).sort(), ['contradictions', 'findings', 'inputSha256', 'status']);
  assert.equal(report.inputSha256, createHash('sha256').update(input).digest('hex'));
  assert.equal(report.status, status === 0 ? 'declared-fields-match' : 'blocked');
  assert.equal(report.findings.length, drafts.length);
  return report;
}
function expect(finding, candidate, issues) {
  assert.deepEqual(finding.issues, issues);
  assert.equal(finding.status, issues.length ? 'blocked' : 'declared-fields-match');
  assert.deepEqual(finding.source, result);
  assert.deepEqual([finding.draftId, finding.brief, finding.revision, finding.locator],
    [candidate.id, candidate.brief, candidate.revision, candidate.locator]);
}

test('release and canonical imports expose only the same checker', () => {
  assert.deepEqual(Object.keys(legacy), ['checkDerivativeWorklist']);
  assert.deepEqual(Object.keys(canonical), ['checkDerivativeWorklist']);
  assert.equal(legacy.checkDerivativeWorklist, canonical.checkDerivativeWorklist);
});

test('both entry points reject invalid UTF-8 without emitting a receipt', () => {
  const output = paired(Buffer.from([0xff]));
  assert.equal(output.status, 2);
  assert.equal(output.stdout, '');
  assert.match(output.stderr, /not valid for encoding utf-8/i);
});

// First fragment, tested before extending the fixtures to the second.
test('F1.1 original: rounded display with wrong denominator and missing limitation', () => {
  const technical = draft('technical', 'technical brief');
  const lay = draft('brief', 'plain-language brief', base.replace('of 20', 'of 24').replace('Indoor bench only. ', ''), { denominator: 24 });
  const { findings } = run([technical, lay], 1);
  expect(findings[0], technical, []);
  expect(findings[1], lay, ['denominator', 'limitation']);
});

test('F1.1 consolidated: technical and plain-language receipts retain their locators when subgroup and uncertainty disappear', () => {
  const technical = draft('technical', 'technical brief');
  const lay = draft('brief', 'plain-language brief', base.replace('Among small demonstration waterwheels, the', 'The')
    .replace('Tentative estimate. ', ''), { population: null });
  const { findings } = run([technical, lay], 1);
  expect(findings[0], technical, []);
  expect(findings[1], lay, ['population', 'uncertainty']);
});

function editorialCandidates(variant) {
  const lay = draft(`lay-${variant}`, 'lay summary', `${base} The result is certain.`, { certainty: 'certain' });
  const slide = draft(`slide-${variant}`, 'slide brief', `${base} ${variant === 'original' ? 'This was a Miracle Machine.' : 'MIRACLE-MACHINE demo.'}`,
    {}, { vocabulary: { approved: ['demonstration waterwheel'], prohibited: ['miracle machine'] } });
  return [lay, slide];
}

for (const variant of ['original', 'consolidated']) {
  test(`F1.2 ${variant}: certainty and prohibited vocabulary anchored to their own briefs`, () => {
    const [lay, slide] = editorialCandidates(variant);
    const clean = draft('clean-slide', 'slide brief', `${base} Miracle machinery is unrelated.`, {}, { vocabulary: slide.vocabulary });
    const { findings } = run([lay, slide, clean], 1);
    expect(findings[0], lay, ['overstated-certainty']);
    expect(findings[1], slide, ['prohibited-term']);
    expect(findings[2], clean, []);
    assert.deepEqual(findings[1].approvedTerms, ['demonstration waterwheel']);
    assert.deepEqual(findings[1].prohibitedTerms, ['miracle machine']);
    assert.deepEqual(findings[2].prohibitedTerms, []);
  });
}

test('F1.3 original: edited quotation and missing denominator rejected; qualified draft retained for offline review', () => {
  const bad = draft('bad-quote', 'plain-language draft', base.replace(' of 20', '').replace('turned slowly', 'turned rapidly'),
    { denominator: undefined, quotation: 'The wheel turned rapidly.' });
  const qualified = draft('qualified', 'plain-language draft');
  const { findings } = run([bad, qualified], 1);
  expect(findings[0], bad, ['denominator', 'quotation']);
  expect(findings[1], qualified, []);
  assert.equal(findings[1].source.uncertainty, 'tentative estimate');
});

function equivalentAndDrift(prefix) {
  const formatted = base.replace('1.50 s', '1500.0 ms');
  const display = { amount: '1500.0', unit: 'ms' };
  return [draft(`${prefix}-equivalent`, 'plain-language draft', formatted, { display }),
    draft(`${prefix}-population`, 'plain-language draft', formatted.replace(result.population, 'all waterwheels'), { display, population: 'all waterwheels' }),
    draft(`${prefix}-quote`, 'plain-language draft', formatted.replace('turned slowly', 'turned quickly'), { display, quotation: 'The wheel turned quickly.' }),
    draft(`${prefix}-cause`, 'plain-language draft', formatted.replace('was associated with', 'caused'), { display, relation: 'causation' })];
}

function verifyEquivalentAndDrift(prefix) {
  const candidates = equivalentAndDrift(prefix);
  expect(run([candidates[0]], 0).findings[0], candidates[0], []);
  const { findings } = run(candidates, 1);
  [[], ['population'], ['quotation'], ['stronger-causality']].forEach((issues, i) => expect(findings[i], candidates[i], issues));
}

test('F1.3 consolidated: exact unit equivalence does not excuse claim drift', () => verifyEquivalentAndDrift('f1'));

test('F1.4 original: different cohort counts identify both updates and the canonical revision and row', () => {
  const first = draft('update-a', 'stakeholder update');
  const second = draft('update-b', 'stakeholder update', base.replace('8 of 20', '9 of 20'), { count: 9 });
  const { findings, contradictions } = run([first, second], 1);
  expect(findings[0], first, []);
  expect(findings[1], second, ['count']);
  assert.deepEqual(contradictions, [{ source: result, occurrences: [
    { draftId: first.id, brief: first.brief, revision: first.revision, locator: first.locator, count: 8 },
    { draftId: second.id, brief: second.brief, revision: second.revision, locator: second.locator, count: 9 },
  ] }]);
});

function talkAndSummary(prefix) {
  return [draft(`${prefix}-talk`, 'talk', base.replace('of 20', 'of 19'), { denominator: 19 }),
    draft(`${prefix}-summary`, 'summary', base.replace('was associated with', 'caused'), { relation: 'causation' })];
}

test('F1.4 consolidated: talk and summary drift point to the exact shared result row', () => {
  const [talk, summary] = talkAndSummary('f1');
  const { findings } = run([talk, summary], 1);
  expect(findings[0], talk, ['denominator']);
  expect(findings[1], summary, ['stronger-causality']);
});

// Second fragment: separate original and consolidated witnesses.
test('F2.1 original: block the standalone variant broadening a subgroup-only result', () => {
  const kept = draft('standalone-a', 'standalone bulletin');
  const broad = draft('standalone-b', 'standalone bulletin', base.replace('Among small demonstration waterwheels, the', 'The'), { population: null });
  const { findings } = run([kept, broad], 1);
  expect(findings[0], kept, []);
  expect(findings[1], broad, ['population']);
});

test('F2.1 consolidated: subgroup or uncertainty loss blocks individually with exact locators', () => {
  const subgroup = draft('lost-subgroup', 'standalone note', base.replace(result.population, 'all waterwheels'), { population: 'all waterwheels' });
  const uncertainty = draft('lost-caveat', 'standalone note', base.replace('Tentative estimate. ', ''));
  const { findings } = run([subgroup, uncertainty], 1);
  expect(findings[0], subgroup, ['population']);
  expect(findings[1], uncertainty, ['uncertainty']);
});

test('F2.2 original: paper, talk and summary use the same result ID with two discrepancies', () => {
  const paper = draft('paper', 'paper');
  const candidates = [paper, ...talkAndSummary('f2-original')];
  assert.deepEqual(candidates.map(candidate => candidate.resultId), Array(3).fill(result.resultId));
  const { findings } = run(candidates, 1);
  [[], ['denominator'], ['stronger-causality']].forEach((issues, i) => expect(findings[i], candidates[i], issues));
});

test('F2.2 consolidated: the wrong talk denominator and causal summary resolve to one exact row, not its neighbor', () => {
  const [talk, summary] = talkAndSummary('f2-consolidated');
  const neighbor = { ...result, resultId: 'R-other', denominator: 19, relation: 'causation', locator: 'fictional-ledger.tsv:row 8' };
  const { findings } = run([talk, summary], 1, [neighbor, result]);
  expect(findings[0], talk, ['denominator']);
  expect(findings[1], summary, ['stronger-causality']);
});

test('F2.3 original: condense a synthetic abstract; check budget, uncertainty, and an unsupported causal edit', () => {
  const background = 'The bench was assembled for a fictional fair. Its wooden housing was painted before the public event.';
  const abstract = `${background} ${base}`;
  const concise = abstract.slice(background.length + 1);
  const budget = { wordLimit: 34 };
  const long = draft('long', 'abstract', abstract, {}, budget);
  const kept = draft('short', 'public summary', concise, {}, budget);
  const causal = draft('short-causal', 'public summary', concise.replace('was associated with', 'caused'), { relation: 'causation' }, budget);
  const { findings } = run([long, kept, causal], 1);
  expect(findings[0], long, ['word-limit']);
  expect(findings[1], kept, []);
  expect(findings[2], causal, ['stronger-causality']);
  assert.ok(findings[0].wordCount > budget.wordLimit);
  assert.ok(findings[1].wordCount <= budget.wordLimit);
  assert.ok(findings[2].wordCount <= budget.wordLimit);
  assert.match(kept.text, /Tentative estimate/);
});

test('F2.3 consolidated: equivalent units pass but drift in each protected field fails', () => verifyEquivalentAndDrift('f2-short'));

test('F2.4 original: short draft loses an exact excerpt caveat; block then recheck its restoration', () => {
  const dropped = draft('note', 'short audience-facing draft', base.replace('Tentative estimate. ', ''));
  expect(run([dropped], 1).findings[0], dropped, ['uncertainty']);
  const revised = { ...dropped, revision: 'note-v3', text: base };
  expect(run([revised], 0).findings[0], revised, []);
});

test('F2.4 consolidated: twice-shortened drafts lose different qualifiers; preserve both tracebacks', () => {
  const broad = draft('card', 'short card', base.replace('Among small demonstration waterwheels, the', 'The'), { population: null });
  const certain = draft('blurb', 'short blurb', base.replace('Tentative estimate. ', ''));
  const { findings } = run([broad, certain], 1);
  expect(findings[0], broad, ['population']);
  expect(findings[1], certain, ['uncertainty']);
});

test('boundary: duplicate canonical IDs and unknown result IDs fail without a receipt', () => {
  assert.match(run([draft('a', 'paper')], 2, [result, { ...result, locator: 'elsewhere:1' }]), /duplicate canonical result/);
  assert.match(run([{ ...draft('a', 'paper'), resultId: 'missing' }], 2), /no canonical result/);
});

test('boundary: near-equivalent display value is not rounded again and unrelated counts do not contradict', () => {
  const first = draft('a', 'paper', base.replace('1.50 s', '1500.000001 ms'), { display: { amount: '1500.000001', unit: 'ms' } });
  const other = { ...result, resultId: 'R-other', count: 9, locator: 'fictional-ledger.tsv:row 8' };
  const second = { ...draft('b', 'paper', base.replace('8 of 20', '9 of 20'), { count: 9 }), resultId: other.resultId };
  const { findings, contradictions } = run([first, second], 1, [result, other]);
  expect(findings[0], first, ['display-value']);
  assert.deepEqual(findings[1].issues, []);
  assert.deepEqual(findings[1].source, other);
  assert.deepEqual(contradictions, []);
});

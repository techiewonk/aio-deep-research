import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-statistical-analysis/', import.meta.url);
const doc = readFileSync(new URL('assets/two-outcome-family-replay.md', skill), 'utf8');
const fixtureLine = doc.split(/\r?\n/u).find(line => line.startsWith('{'));
const variant = change => {
  const fixture = JSON.parse(fixtureLine);
  change(fixture);
  return doc.replace(fixtureLine, () => JSON.stringify(fixture));
};
const run = (mode, input = doc) => spawnSync(process.execPath,
  [fileURLToPath(new URL('scripts/check-two-outcome-family-replay.mjs', skill)), mode], { input, encoding: 'utf8' });
const stdout = process => {
  assert.ifError(process.error);
  assert.equal(process.status, 0, process.stderr);
  assert.equal(process.stderr, '');
  return process.stdout;
};
function rejects(process, message) {
  assert.ifError(process.error);
  assert.equal(process.status, 1);
  assert.equal(process.stdout, '');
  assert.match(process.stderr, message);
}

const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 2e-9,
  `${label}: got ${actual}, expected ${expected}`);
// Pinned from SciPy 1.15.3 (two-sided ttest_ind/ttest_rel and confidence_interval)
// and a separate two-rank Holm calculation on the SciPy raw p-values.
const references = {
  independent: [
    [3.3928571428571432, 2.771341376159787, 21.912167765770743, 0.8532960692155975, 5.932418216498689,
      0.011161577901856286, 0.022323155803712573, true],
    [1.2023809523809526, 1.3141271084158164, 22.489735201216106, -0.6927484674782618, 3.097510372240167,
      0.20205007290637864, 0.20205007290637864, false],
  ],
  repeated: [
    [2, 2.6457513110645907, 7, 0.21251208176379, 3.7874879182362102, 0.033145500263773664, 0.05092712336647853, false],
    [4, 2.82842712474619, 7, 0.6559163134811543, 7.344083686518846, 0.025463561683239266, 0.05092712336647853, false],
  ],
};
const outcomes = ['primary', 'secondary'];

function checkFamily(mode, method, estimand, fixtureSha256) {
  const result = JSON.parse(stdout(run(mode)));
  const { schemaVersion, kind, design, analysisUnit, effectUnit, family, results } = result;
  assert.deepEqual([schemaVersion, kind, design, analysisUnit, effectUnit], [1, 'synthetic-two-outcome-family', mode, 'device', 'points']);
  assert.equal(result.method, method);
  assert.equal(result.estimand, estimand);
  assert.equal(result.fixtureSha256, fixtureSha256);
  assert.deepEqual(family, { outcomes, alternative: 'two-sided', method: 'Holm', alpha: 0.05 });
  assert.deepEqual(results.map(row => row.outcome), outcomes);
  for (const [i, row] of results.entries()) {
    assert.equal(row.intervalLevel, 0.95);
    assert.equal(row.intervalType, 'marginal');
    const ref = references[mode][i];
    [row.effect, row.t, row.df, ...row.interval, row.rawP, row.adjustedP].forEach((value, j) => {
      close(value, ref[j], `${row.outcome} ${['effect', 't', 'df', 'CI low', 'CI high', 'raw p', 'Holm p'][j]}`);
    });
    assert.equal(row.rejectAtFamilyAlpha, ref[7]);
  }
  return results;
}

function diagnostic(actual, [n, mean, variance, min, max, skew]) {
  assert.equal(actual.n, n);
  assert.deepEqual(actual.range, [min, max]);
  close(actual.mean, mean, 'mean');
  close(actual.variance, variance, 'variance');
  close(actual.skew, skew, 'skew');
}

test('independent devices: both outcomes use Welch, retain arm diagnostics and match independent references', () => {
  const [primary, secondary] = checkFamily('independent', 'welch-t', 'mean B minus mean A',
    '5d29b97b5c78832b219ec680db924a4a5f01c9eeedc50b95b84e7bc10ef7c094');
  diagnostic(primary.diagnostics.A, [12, 3.75, 5.4772727272727275, 0, 7, -0.3083253922416167]);
  diagnostic(primary.diagnostics.B, [14, 7.142857142857143, 14.593406593406595, 2, 12, -0.11361721551002378]);
  diagnostic(secondary.diagnostics.A, [12, 8.083333333333334, 5.9015151515151505, 4, 12, -0.0611709822841487]);
  diagnostic(secondary.diagnostics.B, [14, 9.285714285714286, 4.835164835164835, 6, 13, 0.07354907590507984]);
});

test('repeated devices: keyed differences, paired t and rank-reversing Holm adjustment match references', () => {
  const [primary, secondary] = checkFamily('repeated', 'paired-t', 'mean candidate minus baseline within device',
    '48d8990018fe14b401775102eb0735d07948ac5b88853ac1163e238c2162dbc9');
  const roster = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08'];
  assert.deepEqual(primary.diagnostics.roster, roster);
  assert.deepEqual(secondary.diagnostics.roster, roster);
  assert.deepEqual(primary.diagnostics.differences, [-1, 0, 1, 2, 2, 3, 3, 6]);
  assert.deepEqual(secondary.diagnostics.differences, [6, 4, 0, 2, -2, 10, 4, 8]);
  diagnostic(primary.diagnostics.summary, [8, 2, 4.571428571428571, -1, 6, 0.46875]);
  diagnostic(secondary.diagnostics.summary, [8, 4, 16, -2, 10, 0]);
  assert.ok(secondary.rawP < primary.rawP && primary.rawP < 0.05 && primary.adjustedP > 0.05);
  assert.equal(primary.adjustedP, secondary.adjustedP);
});

test('the existing design-bound replay agrees on route labels and reused first paired outcome', () => {
  const old = JSON.parse(stdout(spawnSync(process.execPath,
    [fileURLToPath(new URL('scripts/check-design-bound-inference-replay.mjs', skill))],
    { input: readFileSync(new URL('assets/design-bound-inference-replay.md', skill)), encoding: 'utf8' })));
  const repeated = JSON.parse(stdout(run('repeated')));
  const independent = JSON.parse(stdout(run('independent')));
  assert.equal(repeated.method, old.paired.method);
  assert.equal(independent.method, old.independent.method);
  assert.notEqual(repeated.method, independent.method);
  assert.deepEqual(repeated.results[0].diagnostics.differences, old.paired.differences);
  repeated.results[0].interval.forEach((value, i) => close(value, old.paired.interval[i], 'reused paired interval'));
});

test('both routes refuse undefined or changed families before emitting any results', () => {
  for (const change of [x => { delete x.family; }, x => { x.family.outcomes.pop(); },
    x => { x.family.outcomes[1] = 'primary'; }, x => { x.family.outcomes[1] = 'exploratory'; },
    x => { x.family.method = 'none'; }, x => { x.family.alpha = 0.10; }]) {
    const input = variant(change);
    for (const mode of ['independent', 'repeated']) rejects(run(mode, input), /Undefined or changed two-outcome confirmatory family/u);
  }
});

test('a changed pairing key blocks repeated output but leaves independent output byte-identical', () => {
  const corrupt = variant(x => { x.repeated.candidate[2][0] = 'P09'; });
  rejects(run('repeated', corrupt), /Pairing roster mismatch; paired analysis blocked/u);
  assert.equal(stdout(run('independent', corrupt)), stdout(run('independent')));
  const duplicate = variant(x => { x.repeated.candidate[2][0] = 'P01'; });
  rejects(run('repeated', duplicate), /Invalid or duplicate pairing key/u);
  const missing = variant(x => { x.repeated.candidate.pop(); });
  rejects(run('repeated', missing), /Expected eight rows per visit/u);
});

test('changed records, ambiguous JSON, and over-limit payloads yield no output', () => {
  rejects(run('independent', variant(x => { x.independent.A[0][0]++; })), /Frozen route records differ/u);
  rejects(run('repeated', variant(x => { x.repeated.candidate[0][2]++; })), /Frozen route records differ/u);
  rejects(run('independent', doc.replace('"schemaVersion":1', '"schemaVersion":0,"schemaVersion":1')),
    /Expected canonical version 1 fixture JSON/u);
  rejects(run('independent', `${doc}\n\`\`\`two-outcome-family-v1\n${fixtureLine}\n\`\`\`\n`),
    /Expected one canonical two-outcome replay block/u);
  rejects(run('independent', doc + 'x'.repeat(8192)), /Replay exceeds 8 KiB/u);
});

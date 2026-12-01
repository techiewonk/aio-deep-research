import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-statistical-analysis/', import.meta.url);
const asset = readFileSync(new URL('assets/design-bound-inference-replay.md', skill));
const document = asset.toString('utf8').replaceAll('\r\n', '\n');
const replay = new URL('scripts/check-design-bound-inference-replay.mjs', skill);
const reportedValues = new URL('../../../skills/research-claim-audit/scripts/check-reported-values.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (script, input) => {
  const result = spawnSync(process.execPath, [fileURLToPath(script)], { input, encoding: 'utf8', timeout: 10000 });
  if (result.error) throw result.error;
  return result;
};
const success = result => {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
};
const near = (actual, expected) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-10, `${actual} not within 1e-10 of ${expected}`);
};
const interval = (actual, expected) => {
  assert.equal(actual.length, 2);
  actual.forEach((endpoint, i) => near(endpoint, expected[i]));
};

// Independent reference pins from local SciPy 1.15.3 (not a test dependency):
// ttest_ind(B, A, equal_var=False), ttest_1samp(d, 0), t.ppf, norm.ppf/cdf/sf,
// fisher_exact and two binomtest(...).proportion_ci(.975) intervals.
test('seeded skewed unequal-variance contrast preserves the mean estimand and matches Welch references', () => {
  const ledger = success(run(replay, asset));
  assert.equal(ledger.kind, 'synthetic-design-bound-inference');
  assert.equal(ledger.schemaVersion, 1);
  assert.equal(ledger.inputSha256, sha(asset));
  assert.equal(ledger.fixtureSha256, 'e1a73cfa03a1874b4a98b5fd4a315f3f56ec64ee3b91c352613195a78228e32d');
  const r = ledger.independent;
  assert.deepEqual([r.method, r.independentUnit, r.unit, r.estimand, r.nA, r.nB, r.confidence, r.targetEffect],
    ['welch-t', 'device', 'points', 'mean B minus mean A', 30, 40, 0.95, 4]);
  near(r.A.skew, 0.6549273553496514);
  near(r.B.skew, 1.2635350233225495);
  near(r.A.variance, 9.840229885057472);
  near(r.B.variance, 38.34871794871795);
  near(r.effect, 4.533333333333333);
  near(r.t, 3.9964527339390834);
  near(r.df, 60.69665475240911);
  near(r.critical, 1.9998257178447765);
  interval(r.interval, [2.264852460139757, 6.80181420652691]);
  assert.equal(r.rejectsZero, true);
});

test('different designs keep distinct routes, paired units and sparse denominators', () => {
  const { independent, paired, sparse } = success(run(replay, asset));
  assert.deepEqual([independent.method, paired.method, sparse.method], ['welch-t', 'paired-t', 'fisher-exact']);
  assert.deepEqual([paired.independentUnit, paired.unit, paired.estimand, paired.nPairs, paired.confidence, paired.targetEffect],
    ['device pair', 'points', 'mean candidate minus baseline within device', 8, 0.95, 2]);
  assert.deepEqual(paired.differences, [-1, 0, 1, 2, 2, 3, 3, 6]);
  assert.equal(paired.effect, 2);
  assert.equal(paired.df, 7);
  near(paired.t, 2.6457513110645907);
  near(paired.critical, 2.3646242515927844);
  interval(paired.interval, [0.21251208176379, 3.7874879182362102]);
  assert.equal(paired.rejectsZero, true);
  const precision = paired.planning;
  assert.equal(precision.plannedDifferenceSD, 2);
  assert.equal(precision.targetHalfWidth, 1.7);
  near(precision.plannedHalfWidth, 1.6720418432594226);
  assert.ok(precision.plannedHalfWidth < precision.targetHalfWidth);

  assert.deepEqual([sparse.independentUnit, sparse.unit, sparse.estimand, sparse.nA, sparse.nB, sparse.xA, sparse.xB,
    sparse.confidence, sparse.targetEffect], ['device', 'percentage points', 'risk B minus risk A', 8, 9, 0, 3, 0.95, 20]);
  // Of the four possible tables the weights are 84, 288, 252, and 56.
  assert.deepEqual([sparse.tailWeight, sparse.assignmentWeight, sparse.rejectsZero], [140, 680, false]);
  near(sparse.pValue, 0.20588235294117646);
  near(sparse.effect, 100 / 3);
  interval(sparse.interval, [-36.38830363072028, 73.89492752502661]);
});

test('independent design planning uses fixed inputs and discloses the target shortfall', () => {
  const r = success(run(replay, asset)).independent;
  const p = r.planning;
  assert.deepEqual([p.nA, p.nB, p.sigmaA, p.sigmaB, p.alpha, p.power, p.target, p.model],
    [30, 40, 4, 8, 0.05, 0.8, 4, 'two-sided known-variance normal approximation']);
  near(p.zAlpha, 1.959963984540054);
  near(p.zPower, 0.8416212335729143);
  near(p.plannedSE, 1.4605934866804429);
  near(p.detectableEffect, 4.09197712195601);
  near(p.powerAtDetectableEffect, 0.8000009605622266);
  near(p.powerAtTarget, 0.7819079987319799);
  assert.equal(p.target, r.targetEffect);
  assert.ok(p.detectableEffect > p.target && p.powerAtTarget < p.power && p.powerAtDetectableEffect >= p.power);
});

function tableRows(text) {
  const sections = text.split(/^## Results\n\n/m);
  assert.equal(sections.length, 2);
  const [heading, separator, ...data] = sections[1].split('\n\n')[0].split('\n');
  assert.equal(heading, '| Design | Route | Effect unit | n A | n B | n pairs | Effect | 95% lower | 95% upper | Target |');
  assert.equal(separator, '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  assert.equal(data.length, 3);
  return data.map(row => {
    const cells = row.split(' | ');
    assert.equal(cells.length, 10);
    assert.match(cells[0], /^\| (independent|paired|sparse)$/);
    assert.match(cells[9], /^-?(?:0|[1-9][0-9]*)\.[0-9]{3} \|$/);
    cells[0] = cells[0].slice(2);
    cells[9] = cells[9].slice(0, -2);
    assert.ok(cells.slice(3, 6).every(x => /^(?:[1-9][0-9]*|—)$/.test(x)));
    assert.ok(cells.slice(6).every(x => /^-?(?:0|[1-9][0-9]*)\.[0-9]{3}$/.test(x)));
    return cells;
  });
}

test('the checked ledger reconciles with the display table and catches a seeded table drift', () => {
  const result = run(replay, asset);
  const ledger = success(result);
  const fields = ['effect', 'lower', 'upper', 'target'];
  function worklist(text) {
    const expected = [];
    const observed = [];
    const rows = tableRows(text);
    assert.deepEqual(rows.map(row => row[0]), ['independent', 'paired', 'sparse']);
    for (const [id, method, unit, nA, nB, pairs, ...values] of rows) {
      const r = ledger[id];
      assert.equal(method, r.method);
      const counts = [nA, nB, pairs].map(x => x === '—' ? undefined : Number(x));
      assert.deepEqual(counts, [r.nA, r.nB, r.nPairs]);
      const numbers = [r.effect, ...r.interval, r.targetEffect];
      for (const [i, field] of fields.entries()) {
        const metricId = `${id}-${field}`;
        expected.push({ metricId, displayValue: numbers[i].toFixed(3), unit: r.unit,
          denominator: r.nPairs ?? (r.nA + r.nB), requiredIn: ['table'] });
        observed.push({ id: metricId, metricId, displayValue: values[i], unit,
          denominator: counts[2] ?? (counts[0] + counts[1]), location: 'table', locator: `Results / ${id} / ${field}` });
      }
    }
    return JSON.stringify({ kind: 'reported-values-worklist', schemaVersion: 1, manuscriptSha256: sha(text),
      resultsSha256: sha(result.stdout), expected, observed });
  }
  assert.equal(success(run(reportedValues, worklist(document))).status, 'declared-values-match');
  const drift = run(reportedValues, worklist(document.replace('4.533 | 2.265', '4.534 | 2.265')));
  assert.equal(drift.status, 1);
  assert.deepEqual(JSON.parse(drift.stdout).findings.map(x => [x.metricId, x.issues]), [['independent-effect', ['displayValue']]]);
  assert.throws(() => worklist(document.replace('30 | 40 | —', '31 | 39 | —')), /deep-equal/);
});

test('broken IDs block the whole replay before any alternate result can be emitted', () => {
  for (const [text, diagnostic] of [
    [document.replace('P04:27', 'P09:27'), /Pairing roster mismatch/],
    [document.replace('P04:27', 'P01:27'), /Duplicate pairing ID/],
    [document.replace('P04:27', 'P09:27').replace('P04:25', 'P09:25'), /Pairing roster mismatch/],
  ]) {
    const result = run(replay, text);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, diagnostic);
  }
});

test('malformed, unseeded, oversized and unfrozen inputs emit no ledger', () => {
  for (const [input, diagnostic] of [
    [document.replace('seed|27', 'seed|27\nseed|27'), /block length/],
    [document + '\n```design-bound-inference-v1\n', /one canonical replay block/],
    [document.replace('independent-A|3,6', 'independent-A|03,6'), /Invalid independent values/],
    [document.replace('independent-A|3,6', 'independent-A|4,6'), /seeded fixture/],
    [document.replace('P08:55', 'P08:54'), /Frozen replay payload differs/],
    [document.replace('0.80|4', '0.80|5'), /planning inputs/],
    [Buffer.concat([asset, Buffer.from([0xff])]), /UTF-8/],
    [Buffer.alloc(16385, 'x'), /exceeds 16 KiB/],
  ]) {
    const result = run(replay, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, diagnostic);
  }
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replay } from '../../../skills/research-model-evaluation/scripts/check-frozen-retrieval-ranking-replay.mjs';

const markdown = readFileSync(new URL(
  '../../../skills/research-model-evaluation/assets/frozen-retrieval-ranking-replay.md', import.meta.url), 'utf8');
const block = markdown.split(/\r?\n```json\r?\n/)[1].split(/\r?\n```/)[0].replace(/\r\n/g, '\n');
const fixture = JSON.parse(block);
const pin = 'aae20ab64c16693324dd0ac8501b742a011df90547c2a4e1c240e34c017bc4e8';

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-12, `expected ${expected}, got ${actual}`);
}

test('original: pinned corpus and labeled held queries, equal-k configuration comparison, named errors', () => {
  assert.equal(createHash('sha256').update(block).digest('hex'), pin);
  assert.deepEqual(Object.keys(fixture.heldQueries), ['q-dimmer', 'q-tray']);
  assert.deepEqual(Object.keys(fixture.grades), Object.keys(fixture.heldQueries));
  assert.equal(Object.keys(fixture.corpus).length, 4);
  assert.equal(fixture.k, 3);
  for (const judgments of Object.values(fixture.grades)) {
    assert.deepEqual(Object.keys(judgments).sort(), Object.keys(fixture.corpus).sort());
  }
  for (const ranks of Object.values(fixture.rankings)) {
    assert.deepEqual(Object.keys(ranks), Object.keys(fixture.heldQueries));
    for (const top of Object.values(ranks)) {
      assert.equal(top.length, fixture.k);
      assert.equal(new Set(top).size, fixture.k);
      assert.ok(top.every(docId => Object.hasOwn(fixture.corpus, docId)));
    }
  }

  const report = replay();
  assert.equal(report.fixture, 'toy-held-rankings-v1');
  assert.equal(report.fixtureSha256, pin);
  assert.equal(report.k, fixture.k);
  assert.equal(report.baselineId, 'toy-baseline-v1');
  assert.equal(report.candidateId, 'toy-candidate-v1');
  assert.deepEqual(report.queries.map(row => row.queryId), ['q-dimmer', 'q-tray']);
  const [dimmer, tray] = report.queries;
  assert.deepEqual(dimmer.baseline, { recall: 1, ndcg: 1 });
  close(dimmer.candidate.recall, 2 / 3);
  close(dimmer.candidate.ndcg, 0.5766666455144387);
  assert.deepEqual(dimmer.misses, [{ docId: 'd-green', grade: 2, baselineRank: 2 }]);
  assert.deepEqual(dimmer.inversions, [{ higher: 'd-oak', lower: 'd-blue', baselineRanks: [1, 3], candidateRanks: [2, 1] }]);
  assert.deepEqual(tray, { queryId: 'q-tray', baseline: { recall: 1, ndcg: 1 }, candidate: { recall: 1, ndcg: 1 }, misses: [], inversions: [] });
});

test('consolidated: independently recompute both metrics at equal k and verify diagnostics against judgments', () => {
  // Independent references: count by iterating judgments, and use hand-derived
  // gains and ideal DCGs rather than the checker's gain formula or ideal sort.
  const gain = [0, 1, 3, 7];
  const discounts = [1, Math.log(2) / Math.log(3), 0.5];
  const idealDcg = { 'q-dimmer': 7 + 3 * discounts[1] + 0.5, 'q-tray': 7 };
  const report = replay();
  assert.equal(report.k, discounts.length);
  assert.deepEqual(report.queries.map(row => row.queryId), Object.keys(idealDcg));
  for (const row of report.queries) {
    const { queryId } = row;
    const grades = fixture.grades[queryId];
    const relevant = Object.keys(grades).filter(docId => grades[docId] > 0);
    for (const [role, configId] of [['baseline', report.baselineId], ['candidate', report.candidateId]]) {
      const [first, second, third] = fixture.rankings[configId][queryId].slice(0, fixture.k);
      const top = new Set([first, second, third]);
      close(row[role].recall, relevant.filter(docId => top.has(docId)).length / relevant.length);
      const dcg = gain[grades[first]] + gain[grades[second]] * discounts[1] + gain[grades[third]] * discounts[2];
      close(row[role].ndcg, dcg / idealDcg[queryId]);
    }
  }

  const { queryId, misses: [miss], inversions: [inversion] } = report.queries[0];
  const base = fixture.rankings[report.baselineId][queryId].slice(0, fixture.k);
  const candidate = fixture.rankings[report.candidateId][queryId].slice(0, fixture.k);
  const grades = fixture.grades[queryId];
  assert.ok(grades[miss.docId] > 0 && !candidate.includes(miss.docId));
  assert.equal(base[miss.baselineRank - 1], miss.docId);
  assert.ok(grades[inversion.higher] > grades[inversion.lower]);
  assert.ok(inversion.baselineRanks[0] < inversion.baselineRanks[1]);
  assert.ok(inversion.candidateRanks[0] > inversion.candidateRanks[1]);
  for (const [ranking, ranks] of [[base, inversion.baselineRanks], [candidate, inversion.candidateRanks]]) {
    assert.deepEqual(ranks.map(rank => ranking[rank - 1]), [inversion.higher, inversion.lower]);
  }
});

test('pin guard rejects revised content, cutoffs, judgments and rank order', () => {
  for (const [before, after] of [
    ['Oak lamp with a dimmer', 'Oak lamp'],
    ['"k": 3', '"k": 2'],
    ['"d-green": 2', '"d-green": 1'],
    ['["d-blue", "d-oak", "d-tray"]', '["d-oak", "d-blue", "d-tray"]'],
  ]) {
    assert.ok(markdown.includes(before));
    assert.throws(() => replay(markdown.replace(before, after)), /fixture SHA-256 mismatch/);
  }
});

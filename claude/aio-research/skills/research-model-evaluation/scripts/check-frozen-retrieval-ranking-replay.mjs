import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const asset = new URL('../assets/frozen-retrieval-ranking-replay.md', import.meta.url);
const fixtureSha256 = 'aae20ab64c16693324dd0ac8501b742a011df90547c2a4e1c240e34c017bc4e8';

export function readFrozenFixture(markdown = readFileSync(asset, 'utf8')) {
  const blocks = [...markdown.replace(/\r\n/g, '\n').matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  assert.equal(blocks.length, 1, 'expected exactly one JSON fixture');
  const json = blocks[0][1];
  assert.equal(createHash('sha256').update(json).digest('hex'), fixtureSha256, 'fixture SHA-256 mismatch');
  return JSON.parse(json);
}

function dcg(grades) {
  return grades.reduce((sum, grade, i) => sum + (2 ** grade - 1) / Math.log2(i + 2), 0);
}

function score(top, grades, k) {
  const ideal = Object.values(grades).sort((a, b) => b - a);
  const observed = top.map(id => grades[id]);
  return {
    recall: observed.filter(grade => grade > 0).length / ideal.filter(grade => grade > 0).length,
    ndcg: dcg(observed) / dcg(ideal.slice(0, k)),
  };
}

export function replay(markdown) {
  const { id, k, heldQueries, grades, rankings } = readFrozenFixture(markdown);
  const [[baselineId, baseline], [candidateId, candidate]] = Object.entries(rankings);
  return {
    fixture: id, fixtureSha256, k, baselineId, candidateId,
    queries: Object.keys(heldQueries).map(queryId => {
      const judgments = grades[queryId];
      const base = baseline[queryId].slice(0, k);
      const next = candidate[queryId].slice(0, k);
      const misses = Object.entries(judgments).filter(([docId, grade]) => grade > 0 && !next.includes(docId))
        .map(([docId, grade]) => ({ docId, grade, baselineRank: base.includes(docId) ? base.indexOf(docId) + 1 : null }));
      const inversions = [];
      for (const [i, lower] of next.entries()) {
        for (const [j, higher] of next.entries()) {
          if (j <= i || judgments[lower] >= judgments[higher]) continue;
          const baseLower = base.indexOf(lower);
          const baseHigher = base.indexOf(higher);
          if (baseHigher >= 0 && baseHigher < baseLower) {
            inversions.push({ higher, lower, baselineRanks: [baseHigher + 1, baseLower + 1], candidateRanks: [j + 1, i + 1] });
          }
        }
      }
      return { queryId, baseline: score(base, judgments, k), candidate: score(next, judgments, k), misses, inversions };
    }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 2, 'this checker accepts no arguments');
  console.log(JSON.stringify(replay(), null, 2));
}

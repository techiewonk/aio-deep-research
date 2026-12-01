import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';

const maxBytes = 16 * 1024;
const marker = '```adjustment-and-overlap-replay-v1';
const recordSha256 = 'd9d30bb4dc8bca4a9d1b6d3f871e3c4c11785e294be2e87b97efbf6504e9a777';
const fixture = new URL('../assets/adjustment-and-overlap-replay.md', import.meta.url);
const estimand = 'E[Y(1) - Y(0) | G = g]';

function readRecord(bytes) {
  if (bytes.length > maxBytes) throw new Error('Replay exceeds 16 KiB.');
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r?\n/);
  const start = lines.indexOf(marker);
  if (start < 0 || start !== lines.lastIndexOf(marker)) throw new Error('Expected exactly one replay block.');
  const end = lines.indexOf('```', start + 1);
  if (end < 0) throw new Error('Unclosed replay block.');
  const block = lines.slice(start + 1, end).join('\n');
  if (createHash('sha256').update(block).digest('hex') !== recordSha256) throw new Error('Replay record digest mismatch.');
  return JSON.parse(block);
}

const mean = (rows, field) => rows.length ? rows.reduce((sum, row) => sum + row[field], 0) / rows.length : null;
const describe = rows => ({ n: rows.length, meanMinutes: mean(rows, 'Y') });
const workloadMeans = (control, treated) => ({ control: mean(control, 'C'), treated: mean(treated, 'C') });

function reviewDesk(G, rows) {
  const control = rows.filter(row => row.A === 0);
  const treated = rows.filter(row => row.A === 1);
  const cells = [...new Set(rows.map(row => row.C))].sort().map(C => {
    const standard = control.filter(row => row.C === C);
    const express = treated.filter(row => row.C === C);
    const pairs = Array.from({ length: Math.min(standard.length, express.length) }, (_, i) => [standard[i], express[i]]);
    return { C, nControl: standard.length, nTreated: express.length, pairs };
  });
  const pairs = cells.flatMap(cell => cell.pairs);
  const hasOverlap = cells.every(cell => cell.pairs.length > 0);
  const matchedContrastMinutes = hasOverlap ? cells.reduce((sum, cell) => {
    const contrast = cell.pairs.reduce((total, [a, b]) => total + b.Y - a.Y, 0) / cell.pairs.length;
    return sum + (cell.nControl + cell.nTreated) / rows.length * contrast;
  }, 0) : null;
  return {
    G,
    observed: { control: describe(control), treated: describe(treated) },
    cells: cells.map(({ C, nControl, nTreated, pairs }) => ({ C, nControl, nTreated, pairs: pairs.map(([a, b]) => [a.id, b.id]) })),
    meanWorkload: {
      before: workloadMeans(control, treated),
      after: workloadMeans(pairs.map(([a]) => a), pairs.map(([, b]) => b)),
    },
    status: hasOverlap ? 'contrast-under-toy-assumptions' : 'unidentified-no-overlap',
    matchedContrastMinutes,
  };
}

// This checks one pinned example, not arbitrary DAGs or external datasets.
export function replayAdjustmentAndOverlap(bytes, adjustment = ['C']) {
  const { revision, edges, rows } = readRecord(bytes);
  const arrow = (from, to) => edges.some(([a, b]) => a === from && b === to);
  const sharedParents = ['C', 'G'].filter(node => arrow(node, 'A') && arrow(node, 'Y'));
  const colliders = ['R'].filter(node => arrow('A', node) && arrow('Y', node));
  if (colliders.some(node => adjustment.includes(node))) {
    throw new Error('Reject R: conditioning on the collider opens A -> R <- Y.');
  }
  if (adjustment.length !== sharedParents.length || !sharedParents.every(node => adjustment.includes(node))) {
    throw new Error('Within desk type G, adjust for C to block A <- C -> Y.');
  }
  const records = rows.map(([id, G, C, A, Y]) => ({ id, G, C, A, Y }));
  const desks = [...new Set(records.map(row => row.G))].sort().map(G => reviewDesk(G, records.filter(row => row.G === G)));
  return {
    revision, recordSha256, estimand, adjustmentWithinDesk: sharedParents, colliders,
    adjustmentReason: 'C blocks A <- C -> Y within G.',
    desks,
    overall: desks.some(desk => desk.matchedContrastMinutes === null) ? 'unidentified-no-overlap' : 'overlap-in-all-desks',
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of createReadStream(fixture)) {
      size += chunk.length;
      if (size > maxBytes) throw new Error('Replay exceeds 16 KiB.');
      chunks.push(chunk);
    }
    const args = process.argv.slice(2);
    console.log(JSON.stringify(replayAdjustmentAndOverlap(Buffer.concat(chunks), args.length ? args : undefined), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const asset = new URL('../../../skills/research-algorithm-benchmarking/assets/published-benchmark-comparability.md', import.meta.url);
const checker = fileURLToPath(new URL('../../../skills/research-evidence-synthesis/scripts/check-handoff.mjs', import.meta.url));
const pins = {
  A: 'a1b877859e09883b76cefbec9280b5b882bac8903d5884cead1f49cb05d65d7a',
  B: '6089c36f10c8bbd94470febc356c5c2240a00f9bed0d3e88b2579797c8b999ce',
};
const measureFields = ['benchmark', 'task', 'metric'];
const windowFields = ['benchmarkVersion', 'split', 'runConditions', 'targetLabelAccess'];

function snapshot(markdown, name) {
  const fence = `### Snapshot ${name}\n\n\`\`\`json\n`;
  const start = markdown.indexOf(fence);
  assert.notEqual(start, -1, `Missing snapshot ${name}`);
  const offset = start + fence.length;
  const end = markdown.indexOf('```\n', offset);
  assert.notEqual(end, -1, `Unterminated snapshot ${name}`);
  return Buffer.from(markdown.slice(offset, end), 'latin1');
}

function verify(bytes, expected) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, 'Snapshot SHA-256 mismatch');
  const paper = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  for (const key of ['paper', 'revision', ...measureFields, 'unit', ...windowFields]) {
    assert.ok(typeof paper[key] === 'string' && paper[key].trim(), `Missing snapshot field: ${key}`);
  }
  assert.ok(Number.isFinite(paper.score), 'Missing finite reported score');
  return paper;
}

function run(aBytes, bBytes, bPin = pins.B, separated = false) {
  const evidence = [[aBytes, pins.A], [bBytes, bPin]].map(([bytes, pin]) => {
    const paper = verify(bytes, pin);
    return {
      id: paper.revision,
      sourceId: paper.revision,
      sourceSha256: pin,
      locator: '/score',
      definition: {
        measure: JSON.stringify(measureFields.map(key => paper[key])),
        unit: paper.unit,
        window: JSON.stringify(windowFields.map(key => paper[key])),
      },
      reportedDirection: 'unclear',
      reportedResult: String(paper.score),
    };
  });
  const strata = separated ? evidence.map(row => ({ id: row.id, evidenceIds: [row.id] })) :
    [{ id: 'shared', evidenceIds: evidence.map(row => row.id) }];
  return spawnSync(process.execPath, [checker], {
    input: JSON.stringify({ kind: 'evidence-synthesis-handoff', schemaVersion: 1, evidence, proposal: { mode: 'stratified', strata } }),
    encoding: 'utf8', timeout: 5000,
  });
}

// Latin-1 provides a reversible byte view for locating the ASCII fences without line ending conversion.
const markdown = readFileSync(asset).toString('latin1');
const a = snapshot(markdown, 'A');
const b = snapshot(markdown, 'B');

function assertAccepted(result, incompatible, anchors) {
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.disposition.mode, 'stratified');
  assert.equal(report.incompatibleOutcomeDefinitions, incompatible);
  assert.deepEqual(report.disposition.strata.map(stratum => stratum.evidence.map(row => [row.sourceId, row.sourceSha256, row.locator])), anchors);
}

test('distinct pinned local sources match on recorded conditions in the control', () => {
  assert.notEqual(pins.A, pins.B);
  for (const [name, bytes] of [['A', a], ['B', b]]) {
    const paper = verify(bytes, pins[name]);
    assert.ok(markdown.includes(`| ${name} | \`${paper.revision}\` | \`${pins[name]}\` |`));
  }
  assertAccepted(run(a, b), false, [[['paper-a-r1', pins.A, '/score'], ['paper-b-r1', pins.B, '/score']]]);
});

for (const [field, from, to, pin] of [
  ['benchmarkVersion', 'cards-v1', 'cards-v2', '144048fcb851ca29b9a501f6d091dbade94b0490aed32124f9e84470719ee06b'],
  ['split', 'test-locked-a', 'test-locked-b', 'd239ee07d7b69ce4786ef272b510e7e913bfd019b77d67bbedfe82141e6c8f89'],
  ['targetLabelAccess', 'Training labels only; test labels evaluator-only', 'Test labels available during method selection', '670e70411c230b0de7dea323e938af34cb772ed2d94b7ee8330ee2abbf570583'],
]) {
  test(`${field} alone blocks a shared stratum while retaining both source anchors separately`, () => {
    const changed = Buffer.from(b.toString('utf8').replace(`"${field}":"${from}"`, `"${field}":"${to}"`));
    assert.deepEqual(verify(changed, pin), { ...verify(b, pins.B), [field]: to });
    const declined = run(a, changed, pin);
    assert.ifError(declined.error);
    assert.equal(declined.status, 1);
    assert.equal(declined.stdout, '');
    assert.match(declined.stderr, /^Stratum shared mixes incompatible outcome definitions\./);
    assertAccepted(run(a, changed, pin, true), true, [[['paper-a-r1', pins.A, '/score']], [['paper-b-r1', pin, '/score']]]);
  });
}

test('each source fails independently on a byte change with identical parsed content', () => {
  const changed = bytes => Buffer.concat([bytes, Buffer.from(' ')]);
  assert.throws(() => run(changed(a), b), /Snapshot SHA-256 mismatch/);
  assert.throws(() => run(a, changed(b)), /Snapshot SHA-256 mismatch/);
});

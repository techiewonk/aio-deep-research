import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../../bin/aio-deep-research.mjs', import.meta.url));
const statistics = new URL('../../../skills/research-statistical-analysis/', import.meta.url);
const studyDesign = new URL('../../../skills/research-study-design/', import.meta.url);
const checker = 'scripts/check-incident-panel-and-count-audit-replays.mjs';
const replay = 'scripts/panel-design-replay.mjs';
const fixture = 'assets/panel-design-replay.md';

function run(cwd, script, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr || `Node exited with signal ${result.signal}`);
  return result.stdout;
}

test('bundled panel replay preserves the producer receipts, pins and line-ending behavior', async () => {
  const local = await import(new URL(replay, statistics));
  const producer = await import(new URL('scripts/check-quasi-experimental-identification-and-handoff.mjs', studyDesign));
  const producerMarkdown = await readFile(new URL('assets/quasi-experimental-identification-and-handoff.md', studyDesign), 'utf8');
  const localBytes = await readFile(new URL(fixture, statistics));
  const blocks = producerMarkdown.match(/^```quasi-experimental-[^\r\n]+\r?\n[\s\S]*?^```\r?\n/gm);
  assert.equal(blocks?.length, 2);
  assert.deepEqual(localBytes, Buffer.from(blocks.join('')));

  const first = producer.replayFirst(producerMarkdown);
  const { review, robustness } = producer.replaySecond(producerMarkdown);
  const expectedFirst = { revision: first.revision, fixtureSha256: first.fixtureSha256,
    did: { clean: first.did.clean, staggered: first.did.staggered, placebo: first.did.placebo },
    iv: { weak: first.iv.weak }, rd: { manipulated: first.rd.manipulated } };
  const expectedSecond = { review, robustness };
  const lf = localBytes.toString('utf8').replaceAll('\r\n', '\n');
  for (const markdown of [lf, lf.replaceAll('\n', '\r\n')]) {
    assert.deepEqual(local.replayFirst(markdown), expectedFirst);
    assert.deepEqual(local.replaySecond(markdown), expectedSecond);
    const changedReview = markdown.replace('counter-replay-r1', 'counter-replay-r0');
    const changedHandoff = markdown.replace('counter-handoff-r2', 'counter-handoff-r0');
    for (const implementation of [local, producer]) {
      assert.throws(() => implementation.replayFirst(changedReview), /Pinned quasi-experimental-review-v1 fixture digest mismatch/);
      assert.throws(() => implementation.replaySecond(changedReview), /Pinned quasi-experimental-review-v1 fixture digest mismatch/);
      assert.throws(() => implementation.replaySecond(changedHandoff), /Pinned quasi-experimental-handoff-v1 fixture digest mismatch/);
    }
  }
});

test('the offline starter install runs the statistics replay without the study-design skill', async t => {
  const project = await mkdtemp(join(tmpdir(), 'aio-starter-statistics-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  run(project, cli, 'install', '--project', project, '--pack', 'starter');
  const installed = join(project, '.agents', 'skills');
  assert.deepEqual((await readdir(installed)).sort(), [
    'research-figure-planning', 'research-paper-retrieval', 'research-statistical-analysis',
  ]);
  const installedStatistics = join(installed, 'research-statistical-analysis');
  for (const path of [checker, replay, fixture]) {
    assert.deepEqual(await readFile(join(installedStatistics, path)), await readFile(new URL(path, statistics)), path);
  }
  const result = JSON.parse(run(project, join(installedStatistics, checker)));
  const checkout = JSON.parse(run(project, fileURLToPath(new URL(checker, statistics))));
  assert.deepEqual(result, checkout);
});

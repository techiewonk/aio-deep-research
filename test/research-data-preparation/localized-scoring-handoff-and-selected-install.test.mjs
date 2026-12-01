import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const owner = 'research-data-preparation';
const script = 'check-survey-handoff-and-keyed-materialization.mjs';
const installer = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function runNode(cwd, args) {
  const { status, stdout, stderr, error } = spawnSync(process.execPath, args, {
    cwd, encoding: 'utf8', timeout: 15_000,
  });
  assert.ifError(error);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  return stdout;
}

test('localized scoring handoff matches the instrument-design fixture byte for byte', async () => {
  const { scoringReport } = await import('../../skills/research-instrument-design/scripts/check-scoring-invariance-and-screener-routing.mjs');
  const { scoringHandoff, verifySampleTable } = await import('../../skills/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.mjs');
  const { scoring, rules, scored, reliability, denominator: { excludedIds } } = scoringReport();
  const instrument = { revision: 'toy-transport-questionnaire@1', prompts: [
    ['A', 'The bus stop is easy to find.'], ['B', 'The bus instructions are hard to follow.'],
    ['C', 'The bus times are easy to read.'],
  ] };
  const instrumentDigest = hash({ instrument, scoring, diagnosticRules: rules });
  const excluded = [...excludedIds.map(id => ({ id, reason: 'too-few-answered' })),
    { id: 'p7', reason: 'fixture quality flag' }];
  const inputDigest = hash({ instrumentDigest, rows: scored, excluded });
  const eligible = scored.filter(row => row.score !== null && row.id !== 'p7');
  const sampleTable = { instrumentDigest, inputDigest, presented: scored.length, scored: eligible.length,
    excluded: excluded.length, reliabilityN: reliability.n, scoreSum: eligible.reduce((sum, row) => sum + row.score, 0) };
  const expectedBytes = JSON.stringify({ instrumentDigest, inputDigest, excluded,
    reversed: scored.map(row => [row.id, row.rawReverse, row.keyed[1]]),
    reliability: { ...reliability, instrumentDigest, inputDigest }, sampleTable });

  const actual = scoringHandoff();
  assert.equal(JSON.stringify(actual), expectedBytes);
  const sampleBytes = JSON.stringify(sampleTable);
  assert.equal(verifySampleTable(JSON.parse(sampleBytes), actual.sampleTable), undefined);
  for (const key of Object.keys(sampleTable)) {
    assert.throws(() => verifySampleTable({ ...JSON.parse(sampleBytes), [key]: null }, actual.sampleTable),
      { name: 'Error', message: `sample table mismatch: ${key}` });
  }
  const inconsistent = { ...sampleTable, presented: sampleTable.presented + 1 };
  assert.throws(() => verifySampleTable(inconsistent, { ...inconsistent }), { name: 'Error', message: 'denominator mismatch' });

  actual.reliability.ids.pop();
  actual.reliability.suspect.status = 'changed by caller';
  assert.equal(JSON.stringify(scoringHandoff()), expectedBytes);
});

test('selected preparation install executes the scoring handoff and rejects a stale input pin', async t => {
  const project = await mkdtemp(join(tmpdir(), 'aio-preparation-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  runNode(project, [installer, 'install', '--project', project, owner]);
  const skills = join(project, '.agents', 'skills');
  const entries = await readdir(skills, { withFileTypes: true });
  assert.deepEqual(entries.map(entry => [entry.name, entry.isDirectory()]), [[owner, true]]);
  const installed = join(skills, owner, 'scripts', script);
  assert.equal(runNode(project, [installed]), '');
  assert.equal(runNode(project, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    const checker = await import(process.argv[1]);
    assert.deepEqual(Object.keys(checker), ['checkMaterializations', 'featureExport', 'materialize',
      'observedPeak', 'rankToyReferences', 'scoringHandoff', 'surveyHandoff', 'verifySampleTable']);
    const { scoringHandoff, verifySampleTable } = checker;
    const { sampleTable, excluded, reversed, reliability } = scoringHandoff();
    assert.deepEqual(sampleTable, {
      instrumentDigest: 'cf5caf5c5493e2b162c12eb1344bdf8adc160fe50a7a114ef92a48a809ae447d',
      inputDigest: '7cc2dea3dff138098be8454290d41cb30573f075400ef41f2855949974dc21c2',
      presented: 8, scored: 6, excluded: 2, reliabilityN: 6, scoreSum: 18.333333333333332,
    });
    assert.deepEqual(excluded, [{ id: 'p8', reason: 'too-few-answered' }, { id: 'p7', reason: 'fixture quality flag' }]);
    assert.deepEqual(reversed[0], ['p1', 5, 1]);
    assert.equal(reliability.cronbachAlpha, -3);
    assert.equal(reliability.status, 'unreliable-in-fixture');
    const candidate = JSON.parse(JSON.stringify(sampleTable));
    assert.equal(verifySampleTable(candidate, sampleTable), undefined);
    candidate.inputDigest = '0'.repeat(64);
    assert.throws(() => verifySampleTable(candidate, sampleTable), { name: 'Error', message: 'sample table mismatch: inputDigest' });
  `, pathToFileURL(installed).href]), '');
});

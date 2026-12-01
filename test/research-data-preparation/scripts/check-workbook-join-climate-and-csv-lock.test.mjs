import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  climateReceipt, joinToyTables, lockToyCsv, parseToyCsv, sampleMatrixReceipt, sha256, verifyToyCsvLock,
} from '../../../skills/research-data-preparation/scripts/check-workbook-join-climate-and-csv-lock.mjs';

const audit = fileURLToPath(new URL('../../../skills/research-data-quality-audit/scripts/check-join-grain.mjs', import.meta.url));
const hash = value => sha256(JSON.stringify(value));

// Generate and reopen two actual XLSX files entirely in memory. Neither Python nor
// openpyxl is required unless the caller explicitly opts in to this local check.
const workbookFixture = `
from io import BytesIO
from openpyxl import Workbook, load_workbook
import json

def roundtrip(duplicate):
    workbook = Workbook()
    observations = workbook.active
    observations.title = 'Observations'
    observations.append(['observation', 'station'])
    for row in [('obs1', 'A'), ('obs2', 'A'), ('obs3', 'B'), ('obs4', 'missing')]:
        observations.append(row)
    stations = workbook.create_sheet('Stations')
    stations.append(['station', 'zone'])
    for row in [('A', 'north'), ('B', 'unmapped'), ('C', 'south')]:
        stations.append(row)
    if duplicate:
        stations.append(('A', 'south'))
    stream = BytesIO()
    workbook.save(stream)
    stream.seek(0)
    readback = load_workbook(stream, read_only=True, data_only=True)
    try:
        tables = {}
        for name in readback.sheetnames:
            rows = readback[name].values
            header = next(rows)
            tables[name] = [dict(zip(header, row)) for row in rows]
        return tables
    finally:
        readback.close()

print(json.dumps([roundtrip(False), roundtrip(True)]))
`;

test('join two real toy workbook sheets with a CSV and reconcile the export', {
  skip: process.env.AIO_FRAGMENT_XLSX !== '1' && 'Set AIO_FRAGMENT_XLSX=1 with trusted preinstalled Python/openpyxl',
}, () => {
  const fixture = spawnSync('python', ['-I', '-B', '-c', workbookFixture], { encoding: 'utf8', timeout: 20000, maxBuffer: 65536 });
  assert.ifError(fixture.error);
  assert.equal(fixture.status, 0, fixture.stderr);
  const [valid, invalid] = JSON.parse(fixture.stdout);
  assert.deepEqual(Object.keys(valid), ['Observations', 'Stations']);
  assert.deepEqual(invalid.Observations, valid.Observations);
  const lookup = 'zone,label\nnorth,North\nsouth,South\n';
  assert.throws(() => joinToyTables(invalid.Observations, invalid.Stations, lookup), /Undeclared many-to-many: station/);
  assert.throws(() => joinToyTables(valid.Observations, valid.Stations, `${lookup}north,Extra\n`), /Undeclared many-to-many: zone/);
  const { csv, worklists, receipt } = joinToyTables(valid.Observations, valid.Stations, lookup);
  const readback = parseToyCsv(csv);
  assert.deepEqual(readback, { columns: ['observation', 'station', 'zone', 'label'], rows: [
    ['obs1', 'A', 'north', 'North'], ['obs2', 'A', 'north', 'North'], ['obs3', 'B', 'unmapped', ''], ['obs4', 'missing', '', ''],
  ] });
  assert.deepEqual(receipt, {
    stations: { matchedLeft: 3, unmatchedLeft: 1, unmatchedRight: 1 },
    zones: { matchedLeft: 2, unmatchedLeft: 2, unmatchedRight: 1 },
    export: { rows: 4, matched: 2, unmatched: 2, sha256: sha256(csv) },
  });
  assert.equal(receipt.export.rows, receipt.export.matched + receipt.export.unmatched);
  assert.equal(worklists[1].leftSha256, worklists[0].outputSha256);
  for (const [index, worklist] of worklists.entries()) {
    const input = JSON.stringify(worklist);
    const run = spawnSync(process.execPath, [audit], { input, encoding: 'utf8', timeout: 5000, maxBuffer: 65536 });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout);
    assert.equal(report.status, 'declared-join-counts-match');
    assert.deepEqual(report.issues, []);
    assert.equal(report.predictedOutputRows, '4');
    assert.equal(report.unmatchedLeftGroups, index + 1);
    assert.equal(report.inputSha256, sha256(input));
  }
});

test('declared calendar, unit, scenario and baseline pins reproduce the weighted toy anomaly', () => {
  const scenarioPin = { model: 'ToyModel', experiment: 'toy-scenario', revision: 'future-v1', calendar: '360_day', unit: 'K', year: '2040' };
  const baselinePin = { model: 'ToyModel', experiment: 'toy-control', revision: 'reference-v1', calendar: 'noleap', unit: 'degC', year: '2000' };
  const scenario = { ...scenarioPin, rows: [
    { date: '2040-01-30', cell: 'A', value: 285.15 }, { date: '2040-01-30', cell: 'B', value: 297.15 },
    { date: '2040-02-30', cell: 'A', value: 287.15 }, { date: '2040-02-30', cell: 'B', value: 301.15 },
  ] };
  const baseline = { ...baselinePin, rows: [
    { date: '2000-02-28', cell: 'B', value: 20 }, { date: '2000-02-28', cell: 'A', value: 10 },
    { date: '2000-01-31', cell: 'B', value: 20 }, { date: '2000-01-31', cell: 'A', value: 10 },
  ] };
  const plan = { alignment: 'declared-month-end', scenario: scenarioPin, baseline: baselinePin,
    months: ['01', '02'], weights: { A: 1, B: 3 } };
  assert.throws(() => climateReceipt(scenario, baseline, { ...plan, alignment: 'exact-date' }), /Cross-calendar/);
  assert.throws(() => climateReceipt({ ...scenario, experiment: 'different' }, baseline, plan), /pin mismatch: experiment/);
  assert.throws(() => climateReceipt(scenario, { ...baseline, revision: 'different' }, plan), /pin mismatch: revision/);
  assert.throws(() => climateReceipt({ ...scenario, unit: 'degC' }, baseline, plan), /pin mismatch: unit/);
  assert.throws(() => climateReceipt(scenario, { ...baseline, rows: baseline.rows.slice(1) }, plan), /Incomplete comparison grid/);
  const receipt = climateReceipt(scenario, baseline, plan);
  const { anomaly, ...metadata } = receipt;
  assert.deepEqual(metadata, { planSha256: hash(plan), scenarioSha256: hash(scenario), baselineSha256: hash(baseline),
    scenario: scenarioPin, baseline: baselinePin, months: ['01', '02'], cellsCompared: 4, weightTotal: 8, unit: 'degC' });
  assert.ok(Math.abs(anomaly - 5.25) < 1e-10); // (1*2 + 3*4 + 1*4 + 3*8) / 8
  assert.deepEqual(climateReceipt(scenario, baseline, plan), receipt);
});

test('a pinned logical CSV lock allows LF/CRLF but blocks a changed cell until relock', () => {
  const lf = 'sample,level\na,01\nb,02\n';
  const crlf = lf.replaceAll('\n', '\r\n');
  const lock = lockToyCsv(lf);
  assert.equal(lock.rawSha256, sha256(lf));
  assert.equal(lock.logicalSha256, hash(['toy-csv-v1:ascii,comma,unquoted,ordered,lf-or-crlf', {
    columns: ['sample', 'level'], rows: [['a', '01'], ['b', '02']],
  }]));
  const same = verifyToyCsvLock(lock, crlf);
  assert.equal(same.status, 'reusable');
  assert.equal(same.reusable, true);
  assert.notEqual(same.observed.rawSha256, lock.rawSha256);
  assert.equal(same.observed.logicalSha256, lock.logicalSha256);
  const changed = crlf.replace('b,02', 'b,2');
  const stale = verifyToyCsvLock(lock, changed);
  assert.equal(stale.status, 're-lock-required');
  assert.equal(stale.reusable, false);
  assert.notEqual(stale.observed.logicalSha256, lock.logicalSha256);
  assert.equal(verifyToyCsvLock(lockToyCsv(changed), changed).reusable, true);
  assert.equal(verifyToyCsvLock(lock, changed).reusable, false, 'verification must not update the old lock');
  assert.equal(verifyToyCsvLock(lock, lf.replace('level', 'grade')).reusable, false);
  assert.throws(() => verifyToyCsvLock(lock, lf.replaceAll('\n', '\r')), /violates toy-csv-v1/);
});

test('a benchtop sensor matrix links known samples and flags an orphan and stale platform release', () => {
  const study = { id: 'toy-sensor-study', revision: 'study-v2' };
  const platforms = [{ platform: 'meter-A', release: 'r2' }, { platform: 'meter-B', release: 'r1' }];
  const samples = ['A1', 'B1', 'A2'].map((sample, index) => ({ sample, study: study.id, studyRevision: study.revision, ...platforms[index % 2] }));
  const matrix = [
    { sample: 'B1', platform: 'meter-B', release: 'r1', readings: [3, 2] },
    { sample: 'A1', platform: 'meter-A', release: 'r2', readings: [1, 4] },
    { sample: 'A2', platform: 'meter-A', release: 'r1', readings: [4, 2] },
    { sample: 'C1', platform: 'meter-A', release: 'r2', readings: [4, 5] },
  ];
  const input = { study, samples, platforms, matrix };
  assert.deepEqual(sampleMatrixReceipt(input), {
    inputs: { studySha256: hash(study), samplesSha256: hash(samples), platformsSha256: hash(platforms), matrixSha256: hash(matrix) },
    counts: { matrix: 4, samples: 3, linked: 2, flaggedRows: 2, missingRows: 0 },
    linked: [{ sample: 'B1', index: 0, platform: 'meter-B', release: 'r1' },
      { sample: 'A1', index: 1, platform: 'meter-A', release: 'r2' }],
    issues: [{ kind: 'platform-release-mismatch', sample: 'A2', expected: 'r2', matrixRelease: 'r1', sampleRelease: 'r2' },
      { kind: 'orphan-matrix-row', sample: 'C1', index: 3 }],
  });
  const corrected = sampleMatrixReceipt({ ...input, matrix: [...matrix.slice(0, 2), { ...matrix[2], release: 'r2' }] });
  assert.deepEqual(corrected.issues, []);
  assert.equal(corrected.counts.linked, 3);
});

const fragmentScript = name => import(`../../../skills/research-data-preparation/scripts/${name}.mjs`);

test('legacy fragment exports are exactly the canonical bindings', async () => {
  const legacy = await fragmentScript('check-workbook-join-climate-and-csv-lock');
  assert.deepEqual(Object.keys(legacy), [
    'climateReceipt', 'joinToyTables', 'lockToyCsv', 'parseToyCsv', 'sampleMatrixReceipt', 'sha256', 'verifyToyCsvLock',
  ]);
  for (const [module, names] of [
    ['fixture-digests', ['sha256']],
    ['check-toy-csv-lock', ['lockToyCsv', 'parseToyCsv', 'verifyToyCsvLock']],
    ['check-keyed-workbook-csv-joins', ['joinToyTables']],
    ['check-climate-comparability', ['climateReceipt']],
    ['check-sample-matrix-lineage', ['sampleMatrixReceipt']],
  ]) {
    const canonical = await fragmentScript(module);
    for (const name of names) assert.equal(legacy[name], canonical[name], name);
  }
});

test('digest contracts and the bounded CSV grammar preserve exact bytes and row order', async () => {
  const { jsonDigest, serializedUtf8Digest } = await fragmentScript('fixture-digests');
  const raw = Buffer.from([0xc3, 0xa9, 0x0a]);
  const rawPin = 'edd3a863872a04239eb29ad4bc12fc892b3d4ae57cc7e786a3697816f8e141c2';
  assert.equal(sha256(raw), rawPin);
  assert.equal(serializedUtf8Digest(raw), rawPin);
  assert.equal(serializedUtf8Digest('é\n'), rawPin);
  assert.equal(jsonDigest('é\n'), 'd7cacaecd26f631e9e758a76af59fe7887cb0ec8b0e5d54ff7012653c2c5de95');

  const lf = 'k,v\nb,01\na,\n';
  assert.deepEqual(parseToyCsv(lf), { columns: ['k', 'v'], rows: [['b', '01'], ['a', '']] });
  const lock = lockToyCsv(lf);
  assert.deepEqual(lock, { rules: 'toy-csv-v1:ascii,comma,unquoted,ordered,lf-or-crlf',
    rawSha256: 'a1881407c05553d11533d315ac134ae2dbe048916b683254e0b1252b46b73389',
    logicalSha256: '095caf8de66dd797b63eb06fbd66ee81b67e8f8281dc5e8b7157c21e0a125f5e' });
  assert.equal(verifyToyCsvLock(lock, lf.replaceAll('\n', '\r\n')).reusable, true);
  assert.equal(verifyToyCsvLock(lock, 'k,v\na,\nb,01\n').reusable, false);
  assert.throws(() => parseToyCsv('x'.repeat(64 * 1024 + 1)), { message: 'Unsupported CSV input' });
  for (const bad of ['k,k\na,b\n', 'k,v\na,"b"\n', 'k,v\na, b\n', '﻿k,v\na,b\n', 'k,v\na,b\n\n']) {
    assert.throws(() => parseToyCsv(bad), { message: 'CSV violates toy-csv-v1' });
  }
});

test('frozen join bytes and worklist preserve the checkout audit CLI contract', () => {
  const observations = [{ observation: 'o1', station: 's' }, { observation: 'o2', station: 'none' }];
  const stations = [{ station: 's', zone: 'n' }];
  const lookup = 'zone,label\nn,North\n';
  const { csv, worklists, receipt } = joinToyTables(observations, stations, lookup);
  assert.equal(csv, 'observation,station,zone,label\no1,s,n,North\no2,none,,\n');
  assert.deepEqual(receipt.export, { rows: 2, matched: 1, unmatched: 1,
    sha256: '855950280196566619f674c79d00e72ad8ad16340ef5ab33fb252291dea0bb63' });
  assert.deepEqual(worklists.map(row => [row.leftSha256, row.rightSha256, row.outputSha256]), [
    ['b5f23dce05ed5cf78909fbbb3e66e92816c06f41fd75a034a42055ef26502561',
      '05039ec26d7b77bb4500c4ee188cd1540fd830ec1a9027aeff3a8f5496ce4cdd',
      '61261e6c5588c06dad49397db0289809c7275587b858879a5468fdcc9d7ec207'],
    ['61261e6c5588c06dad49397db0289809c7275587b858879a5468fdcc9d7ec207',
      '5ca757078a8ce23d66c207b84259b6e902cf74197cd325263ea81bae3e6b487f',
      '9f33d5915fbf200f9349287538f6ec0110d4247abc830e5394a3e56d9aa46bc8'],
  ]);
  assert.throws(() => joinToyTables(observations, stations, 'label,zone\nNorth,n\n'), { message: 'Invalid zone schema' });
  assert.throws(() => joinToyTables([observations[0], observations[0]], stations, lookup), { message: 'Duplicate observation key' });
  assert.throws(() => joinToyTables(observations, [stations[0], stations[0]], lookup), { message: 'Expected many-to-one: station' });

  const run = (input, args = []) => {
    const result = spawnSync(process.execPath, [audit, ...args], { input, encoding: 'utf8', timeout: 5000, maxBuffer: 65536 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  };
  for (const [outputRows, status, label, issues] of [
    [2, 0, 'declared-join-counts-match', []],
    [3, 1, 'discrepancies-recorded', ['output-count-mismatch']],
  ]) {
    const input = JSON.stringify({ ...worklists[1], outputRows });
    const result = run(input);
    assert.equal(result.status, status);
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, label);
    assert.deepEqual(report.issues, issues);
    assert.equal(report.inputSha256, sha256(input));
    assert.equal(report.predictedOutputRows, '2');
  }
  for (const [input, args, message] of [
    [Buffer.from([0xff]), [], 'Worklist must be valid UTF-8 JSON.'],
    [JSON.stringify(worklists[1]), ['unexpected'], 'Pipe the join grain worklist JSON into this checker.'],
  ]) {
    const result = run(input, args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, `${message}\n`);
  }
});

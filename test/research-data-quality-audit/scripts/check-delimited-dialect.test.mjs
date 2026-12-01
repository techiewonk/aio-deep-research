import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-data-quality-audit/scripts/check-delimited-dialect.mjs', import.meta.url));
const plan = '{"schemaVersion":1,"idColumns":[1],"suspectSentinels":["HOLD_AMBER"]}\n';
const table = 'private_key;private_note;private_measure;private_state;private_day\r\n' +
  '"00419";"juniper,stone; ""spark""\r\nfern";"2,50";"HOLD_AMBER";2028-04-16\r\n' +
  '"00419";"cedar";"7.25";;16/04/2028\r\n' +
  '"419";"linden";"1,234";"recorded";2028-04-18\r\n';
const conflict = 'apple;pebble,stage\nquartz;maple,47\namber;fern,paused\n';
const clean = 'id;memo\n"00309";"sage,trail"\n309;"pine;hill"\n';
const binary = Buffer.from([0x89, 0x51, 0x00, 0x3b, 0xff]);

// Fixed independently of the temporary files read by the checker.
const pins = {
  plan: 'db702bf4e655400ca31a67eed9ebe9bd776b296d473f4618d72ae3841a911031',
  table: '00b4c472087cd1fe9191117958ab3c8643a8a1fa3e8707e28ca1b70089775286',
  conflict: 'c08a0d81fe53071002dc785c013510128af2f3948cb00c4ccdf1c7635fd7c1b9',
  clean: 'fcf4d5e26fd2c17d4490adf0b12b3e5bcc43a0ddf13a728771231ef60cffa7fa',
  binary: '139af9fa66f0af37ff6363c260a0fffcba2aa8bd0cca921bba0b9790eb8ffcd4',
};
const expectedPin = bytes => createHash('sha256').update(bytes).digest('hex');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dialect-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dataPath = join(dir, 'concealed-input.xlsx');
  const planPath = join(dir, 'private-plan.json');
  function invoke(args, status) {
    const child = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 8000 });
    assert.ifError(child.error);
    assert.equal(child.stderr, '');
    assert.equal(child.status, status, child.stdout);
    assert.ok(!child.stdout.includes('concealed-input') && !child.stdout.includes('private-plan'));
    return { result: JSON.parse(child.stdout), raw: child.stdout };
  }
  function run(data, dataPin, status, planText = plan, planPin = pins.plan) {
    writeFileSync(dataPath, data);
    writeFileSync(planPath, planText);
    return invoke(['--profile', dataPath, dataPin, planPath, planPin], status);
  }
  return { run, invoke, dataPath, planPath };
}

const selected = result => result.candidates.find(c => c.delimiter === result.candidateDialect);

test('quoted semicolons under the wrong extension: lexical evidence only', t => {
  const { result, raw } = fixture(t).run(table, pins.table, 1);
  assert.equal(result.status, 'review-required');
  assert.equal(result.candidateDialect, 'semicolon');
  assert.deepEqual(result.issues, ['column-review-required']);
  const report = selected(result);
  assert.equal(report.dataRows, 3);
  assert.equal(report.width, 5);
  assert.equal(report.quotedFields, 11);
  assert.equal(report.quotedLineBreaks, 1);
  assert.deepEqual(report.quotedSeparatorCounts, { semicolon: 1, comma: 3, tab: 0, pipe: 0 });
  const [id, , measure, state, day] = report.fields;
  assert.equal(id.retainAsText, true);
  assert.equal(id.counts.padded, 2);
  assert.equal(id.duplicateOccurrences, 1); // 00419 twice, distinct from 419.
  assert.deepEqual(id.issues, ['duplicate-id-text']);
  assert.equal(state.counts.blank, 1);
  assert.equal(state.counts.unresolvedSentinel, 1);
  assert.deepEqual(state.issues, ['unresolved-sentinel']);
  assert.equal(measure.counts.decimalComma, 1);
  assert.equal(measure.counts.decimalDot, 1);
  assert.equal(measure.counts.decimalOrGrouping, 1);
  assert.deepEqual(measure.issues, ['ambiguous-numeric-format']);
  assert.equal(day.counts.yearFirstDate, 2);
  assert.equal(day.counts.yearLastDate, 1);
  assert.deepEqual(day.issues, ['mixed-date-formats']);
  for (const secret of ['private_', '00419', '419', 'juniper', 'spark', 'fern', '7.25', '1,234', 'HOLD_AMBER', 'recorded', '2028', pins.table, pins.plan]) {
    assert.ok(!raw.includes(secret), `unexpected disclosure: ${secret}`);
  }
  assert.ok(!('schema' in result) && !('rows' in report));
});

test('two rectangular candidates and mixed-type evidence require review, with no selected dialect', t => {
  const { result, raw } = fixture(t).run(conflict, pins.conflict, 1);
  assert.equal(result.status, 'review-required');
  assert.equal(result.candidateDialect, null);
  assert.deepEqual(result.issues, ['dialect-conflict', 'column-review-required']);
  const options = result.candidates.filter(c => c.plausible);
  assert.deepEqual(options.map(c => [c.delimiter, c.dataRows, c.width]), [['semicolon', 2, 2], ['comma', 2, 2]]);
  assert.deepEqual(options[1].fields[1].issues, ['mixed-type-shapes']);
  assert.equal(options[1].fields[1].counts.integerLike, 1);
  assert.equal(options[1].fields[1].counts.otherText, 1);
  assert.ok(!raw.includes('paused') && !raw.includes('quartz') && !('schema' in result));
});

test('opt-in required; a clean profile infers padding but never accepts a schema', t => {
  const { invoke, run, dataPath, planPath } = fixture(t);
  const noIdPlan = '{"schemaVersion":1,"idColumns":[],"suspectSentinels":[]}';
  const { result } = run(clean, pins.clean, 0, noIdPlan, expectedPin(noIdPlan));
  assert.equal(result.status, 'profile-only');
  assert.equal(selected(result).fields[0].retainAsText, true);
  assert.equal(selected(result).fields[0].duplicateOccurrences, 0);
  assert.deepEqual(result.issues, []);
  assert.ok(!('schema' in result));
  assert.deepEqual(invoke([dataPath, pins.clean, planPath, pins.plan], 2).result.issues, ['opt-in-required']);
});

test('a suspect token alone stops review; declared opaque duplicates use exact text', t => {
  const { run } = fixture(t);
  const sentinelOnly = 'id;state\n"atlas-Z";"HOLD_AMBER"\n"atlas-z";\n';
  const { result, raw } = run(sentinelOnly, expectedPin(sentinelOnly), 1);
  const [id, state] = selected(result).fields;
  assert.equal(id.retainAsText, true);
  assert.deepEqual(id.issues, []);
  assert.equal(id.duplicateOccurrences, 0);
  assert.deepEqual(state.issues, ['unresolved-sentinel']);
  assert.equal(state.counts.unresolvedSentinel, 1);
  assert.equal(state.counts.blank, 1);
  assert.ok(!raw.includes('atlas') && !raw.includes('HOLD_AMBER'));
  const duplicate = sentinelOnly.replace('atlas-z', 'atlas-Z');
  const repeated = selected(run(duplicate, expectedPin(duplicate), 1).result).fields[0];
  assert.equal(repeated.duplicateOccurrences, 1);
  assert.deepEqual(repeated.issues, ['duplicate-id-text']);
});

test('opaque or control-bearing binary is rejected even with matching pins', t => {
  const { run } = fixture(t);
  for (const [data, pin] of [[binary, pins.binary], ['a;b\nc;d\u0000\n'], ['%PDF-1.5;label\ntext;looks-rectangular\n']]) {
    assert.deepEqual(run(data, pin ?? expectedPin(data), 2).result,
      { schemaVersion: 1, status: 'rejected', issues: ['unsupported-binary-or-encoding'] });
  }
});

test('independent pins catch exact-byte changes to the source and to the plan', t => {
  const { run } = fixture(t);
  assert.deepEqual(run(table.replaceAll('\r\n', '\n'), pins.table, 2).result.issues, ['data-pin-mismatch']);
  assert.deepEqual(run(table, pins.table, 2, plan.trimEnd(), pins.plan).result.issues, ['plan-pin-mismatch']);
  assert.deepEqual(run(table, `${pins.table}\n`, 2).result.issues, ['invalid-arguments']);
});

test('repeated JSON keys, including escaped aliases and nested keys, are rejected', t => {
  const { run } = fixture(t);
  for (const duplicate of [
    '{"schemaVersion":1,"idColumns":[1],"idColumns":[2],"suspectSentinels":[]}',
    '{"schemaVersion":1,"idColumns":[1],"id\\u0043olumns":[2],"suspectSentinels":[]}',
    '{"schemaVersion":1,"idColumns":[{"concealed":0,"concealed":1}],"suspectSentinels":[]}',
  ]) {
    const { result, raw } = run(clean, pins.clean, 2, duplicate, expectedPin(duplicate));
    assert.deepEqual(result.issues, ['duplicate-plan-key']);
    assert.ok(!raw.includes('concealed') && !raw.includes('idColumns'));
  }
  const malformed = plan.trimEnd().replace('}', ',}');
  assert.deepEqual(run(clean, pins.clean, 2, malformed, expectedPin(malformed)).result.issues, ['invalid-plan-json']);
  const deep = '['.repeat(10) + '0' + ']'.repeat(10);
  assert.deepEqual(run(clean, pins.clean, 2, deep, expectedPin(deep)).result.issues, ['plan-depth-limit']);
});

test('byte, record and field limits reject without producing a partial table', t => {
  const { run } = fixture(t);
  const oversized = 'a'.repeat(512 * 1024 + 1);
  assert.deepEqual(run(oversized, expectedPin(oversized), 2).result.issues, ['data-byte-limit']);
  const oversizedPlan = plan + ' '.repeat(8 * 1024);
  assert.deepEqual(run(clean, pins.clean, 2, oversizedPlan, expectedPin(oversizedPlan)).result.issues, ['plan-byte-limit']);
  for (const [input, reason] of [['a;b\n' + 'x;y\n'.repeat(1001), 'row-limit'], ['x;'.repeat(64) + 'x\na;b\n', 'column-limit']]) {
    const { result } = run(input, expectedPin(input), 2);
    assert.deepEqual(result.candidates[0], { delimiter: 'semicolon', plausible: false, reason });
    assert.ok(result.candidates.every(c => !c.plausible && !('fields' in c)));
  }
});

test('rejects a directory, broken quoting and ragged input without echoing values', t => {
  const { invoke, run, dataPath, planPath } = fixture(t);
  for (const [input, reason] of [['a;b\n"secret;never-closed', 'invalid-quoting'], ['a;b\n1;secret;3\n', 'inconsistent-width']]) {
    const { result, raw } = run(input, expectedPin(input), 2);
    assert.equal(result.candidates[0].reason, reason);
    assert.ok(!raw.includes('secret'));
  }
  rmSync(dataPath);
  mkdirSync(dataPath);
  assert.deepEqual(invoke(['--profile', dataPath, pins.clean, planPath, pins.plan], 2).result.issues, ['data-not-regular-file']);
});

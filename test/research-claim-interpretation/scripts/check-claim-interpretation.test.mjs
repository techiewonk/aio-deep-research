import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-claim-interpretation/', import.meta.url);
const sourcePath = fileURLToPath(new URL('assets/synthetic-interpretation-source.json', skill));
const checker = fileURLToPath(new URL('scripts/check-claim-interpretation.mjs', skill));
const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes);
const fixture = readFileSync(new URL('assets/synthetic-interpretation-corrected.json', skill));
const corrected = () => JSON.parse(fixture);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function run(input) {
  const result = spawnSync(process.execPath, [checker, sourcePath], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  return result;
}

function rejects(input, reason) {
  const { status, stdout, stderr } = run(input);
  assert.equal(status, 1, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, reason);
}

test('unchanged descriptive estimate does not pass with measurement order omitted', () => {
  const incomplete = corrected();
  assert.equal(incomplete.result.estimate, source.result.estimate);
  incomplete.rivalDispositions = [];
  rejects(JSON.stringify(incomplete), /Missing disposition for rival: measurement-order/);
  delete incomplete.rivalDispositions;
  rejects(JSON.stringify(incomplete), /Missing rival dispositions/);
});

test('corrected handoff records the unresolved rival, exact links, result and limitations', () => {
  const { status, stdout, stderr } = run(fixture);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  const receipt = JSON.parse(stdout);
  const { handoff } = receipt;
  assert.equal(receipt.status, 'handoff-recorded');
  assert.equal(receipt.inputSha256, digest(fixture));
  assert.deepEqual(handoff, corrected());
  assert.equal(handoff.sourceSha256, digest(sourceBytes));
  assert.deepEqual(handoff.links, {
    question: '/question', design: '/design', result: '/result', limitations: '/limitations',
  });
  assert.match(source.question, /12 fixture sessions/);
  assert.match(source.design.measurementOrder, /A first and layout B second/);
  assert.deepEqual(handoff.result, source.result);
  assert.deepEqual(handoff.limitations, source.limitations);
  const [decision] = handoff.rivalDispositions;
  assert.equal(decision.id, source.rivals[0].id);
  assert.equal(decision.link, '/rivals/0');
  assert.equal(decision.status, 'unresolved');
  assert.match(receipt.limits, /no estimate reproduction, evidence entailment, causal wording/);
});

test('revision, locator, result, limitation and rival decision checks are independent', () => {
  for (const [change, reason] of [
    [x => { x.sourceSha256 = '0'.repeat(64); }, /Source revision/],
    [x => { x.links.question = '/design'; }, /exact artifact locators/],
    [x => { x.links.design = '/design/scope'; }, /exact artifact locators/],
    [x => { x.result.estimate = '-4.1'; }, /Descriptive result/],
    [x => { x.result.uncertainty = ''; }, /Descriptive result/],
    [x => { x.limitations.pop(); }, /limitations were not preserved/],
    [x => { x.rivalDispositions[0].link = '/rivals/1'; }, /exact source link/],
    [x => { x.rivalDispositions[0].status = 'ruled-out'; }, /unresolved decision/],
    [x => { x.rivalDispositions[0].rationale = ' '; }, /with rationale/],
    [x => { x.rivalDispositions.push(x.rivalDispositions[0]); }, /Duplicate rival disposition ID/],
  ]) {
    const item = corrected();
    change(item);
    rejects(JSON.stringify(item), reason);
  }
});

test('duplicate decision keys, including escaped aliases, cannot be masked by a valid last value', () => {
  const json = fixture.toString('utf8');
  for (const key of ['status', 'st\\u0061tus']) {
    const input = json.replace('"status": "unresolved"', `"${key}": "ruled-out", "status": "unresolved"`);
    assert.notEqual(input, json);
    rejects(input, /Duplicate JSON object key/);
  }
});

test('malformed, oversized or deeply nested input cannot produce a receipt', () => {
  rejects(Buffer.concat([fixture, Buffer.from([0xff])]), /UTF-8|utf-8/);
  rejects(Buffer.concat([Buffer.alloc(64 * 1024, ' '), fixture]), /exceeds 64 KiB/);
  rejects(`${'['.repeat(33)}0${']'.repeat(33)}`, /nesting exceeds 32 levels/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkFramingGuard } from '../../../skills/research-contribution-narrative/scripts/check-honest-framing-guard.mjs';

const script = fileURLToPath(new URL('../../../skills/research-contribution-narrative/scripts/check-honest-framing-guard.mjs', import.meta.url));
const fixtureText = readFileSync(new URL('../../../skills/research-contribution-narrative/assets/synthetic-framing-guard.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(fixtureText);
const rules = record => checkFramingGuard(record).map(item => item.rule);
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

test('the synthetic reframing passes the guard', () => {
  assert.deepEqual(checkFramingGuard(fixture()), []);
});

test('a limitation that disappears or loses its consequence fails', () => {
  const record = fixture();
  record.evidenceItems[0].after = null;
  record.evidenceItems[1].consequenceStated = false;
  assert.deepEqual(rules(record), ['nothing-disappears', 'consequences-stay-attached']);
});

test('a limitation that affects the headline must narrow it', () => {
  const notNarrowed = fixture();
  notNarrowed.evidenceItems[0].headlineNarrowed = false;
  assert.deepEqual(rules(notNarrowed), ['headline-absorbs-critical-limits']);
  const unchanged = fixture();
  unchanged.headline.after = unchanged.headline.before;
  assert.deepEqual(rules(unchanged), ['headline-absorbs-critical-limits']);
});

test('dropping a planned analysis is selective reporting', () => {
  const record = fixture();
  record.evidenceItems[2].after = '';
  assert.deepEqual(rules(record), ['nothing-disappears', 'reframing-is-not-reselection']);
});

test('required sections must stay complete', () => {
  const record = fixture();
  record.requiredSections[0].complete = false;
  assert.deepEqual(rules(record), ['required-sections-complete']);
});

test('malformed records are rejected', () => {
  const type = fixture();
  type.evidenceItems[0].type = 'weakness';
  assert.throws(() => checkFramingGuard(type), /unknown type/);
  const duplicate = fixture();
  duplicate.evidenceItems[1].id = 'L1';
  assert.throws(() => checkFramingGuard(duplicate), /unique id/);
  const empty = fixture();
  empty.evidenceItems = [];
  assert.throws(() => checkFramingGuard(empty), /non-empty/);
});

test('the command line reports pass, violations, and malformed input with distinct exit codes', () => {
  const pass = run(fixtureText);
  assert.equal(pass.status, 0, pass.stderr);
  assert.equal(JSON.parse(pass.stdout).status, 'pass');
  const record = fixture();
  record.evidenceItems[0].after = null;
  const failed = run(JSON.stringify(record));
  assert.equal(failed.status, 2);
  assert.equal(JSON.parse(failed.stdout).violations[0].rule, 'nothing-disappears');
  assert.equal(run('not json').status, 1);
});

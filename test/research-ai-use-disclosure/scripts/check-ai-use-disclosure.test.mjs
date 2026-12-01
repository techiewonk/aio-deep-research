import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkDisclosure, purposes } from '../../../skills/research-ai-use-disclosure/scripts/check-ai-use-disclosure.mjs';

const script = fileURLToPath(new URL('../../../skills/research-ai-use-disclosure/scripts/check-ai-use-disclosure.mjs', import.meta.url));
const fixtureText = readFileSync(new URL('../../../skills/research-ai-use-disclosure/assets/synthetic-disclosure.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(fixtureText);
const checks = record => checkDisclosure(record).map(item => item.check);
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

test('the synthetic disclosure passes', () => {
  assert.deepEqual(checkDisclosure(fixture()), []);
  assert.equal(Object.keys(purposes).length, 10);
});

test('a prohibited use is flagged even when it is disclosed', () => {
  const record = fixture();
  record.usageLog.push({ id: 'u4', tool: 'ExampleImager', version: '3', date: '2026-10-09', purpose: 'figure-generation',
    affects: ['Figure 2'], generatedContent: true, humanReview: 'Checked against the data.' });
  record.statement.text += ' ExampleImager 3 was used to draw the figure for Figure 2.';
  assert.deepEqual(checks(record), ['prohibited-use']);
});

test('generated content needs a recorded human review', () => {
  const record = fixture();
  record.usageLog[1].humanReview = null;
  assert.deepEqual(checks(record), ['human-review']);
});

test('every logged tool, version, and purpose must appear in the statement', () => {
  const tool = fixture();
  tool.statement.text = tool.statement.text.replace('ExampleSearch 1.0 for literature search for the Related work section', 'a search engine');
  assert.deepEqual(checks(tool), ['tool-named', 'purpose-described']);
  const version = fixture();
  version.statement.text = version.statement.text.replace('ExampleWriter 4.2', 'ExampleWriter');
  assert.deepEqual(checks(version), ['version-named']);
});

test('policy fields, locations, and the responsibility sentence are required', () => {
  const record = fixture();
  record.statement.fields = record.statement.fields.filter(field => field !== 'humanReview');
  record.statement.location = ['methods'];
  record.statement.text = record.statement.text.replace(' The authors take full responsibility for the content of the publication.', '');
  assert.deepEqual(checks(record), ['required-field', 'location', 'responsibility']);
});

test('a missing statement fails when the policy requires one', () => {
  const record = fixture();
  record.statement.text = '';
  assert.deepEqual(checks(record), ['statement-present']);
});

test('malformed records are rejected', () => {
  const purpose = fixture();
  purpose.usageLog[0].purpose = 'magic';
  assert.throws(() => checkDisclosure(purpose), /unknown purpose/);
  const date = fixture();
  date.policy.readOn = 'last week';
  assert.throws(() => checkDisclosure(date), /readOn/);
  const field = fixture();
  field.policy.requiredFields.push('mood');
  assert.throws(() => checkDisclosure(field), /Unknown required field/);
});

test('the command line reports pass, failure, and malformed input with distinct exit codes', () => {
  const pass = run(fixtureText);
  assert.equal(pass.status, 0, pass.stderr);
  assert.equal(JSON.parse(pass.stdout).status, 'pass');
  const record = fixture();
  record.usageLog[1].humanReview = null;
  const failed = run(JSON.stringify(record));
  assert.equal(failed.status, 2);
  assert.equal(JSON.parse(failed.stdout).failures[0].check, 'human-review');
  assert.equal(run('[').status, 1);
});

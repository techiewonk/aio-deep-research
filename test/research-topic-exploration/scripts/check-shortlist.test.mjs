import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-topic-exploration/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-shortlist.mjs', bundle));
const fixture = readFileSync(new URL('assets/synthetic-shortlist.json', bundle));
const draft = () => JSON.parse(fixture);
const run = input => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input, timeout: 5000 });
  if (result.error) throw result.error;
  return result;
};

function rejects(input, message) {
  const result = run(input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('hands R03 both options and exact local links without settling an unsupported gap', () => {
  const result = run(fixture);
  assert.equal(result.status, 0, result.stderr);
  const { context, options } = draft();
  assert.deepEqual(options.map(option => option.id), ['catalog-labels', 'signage-wording']);
  assert.notEqual(options[0].question, options[1].question);
  assert.match(options[0].gap.assertion, /^No current comparative study/);
  assert.match(options[0].gap.missingCheck, /Search current library science indexes/);
  assert.deepEqual(JSON.parse(result.stdout), {
    kind: 'r02-topic-shortlist', schemaVersion: 1,
    shortlistRevision: createHash('sha256').update(fixture).digest('hex'),
    nextPhase: 'R03', context,
    options: [{ ...options[0], gap: { ...options[0].gap, status: 'provisional' } }, options[1]],
    novelty: 'not-evaluated',
  });
});

test('will not drop a missing check or let the input assign settled status', () => {
  const withoutCheck = draft();
  withoutCheck.options[0].gap.missingCheck = '  ';
  rejects(JSON.stringify(withoutCheck), /explicit missing check/);

  const promoted = draft();
  promoted.options[0].gap.status = 'settled';
  rejects(JSON.stringify(promoted), /Provisional gap has missing or unexpected fields/);
});

test('rejects changed snapshots, substituted revisions, and unresolved locators', () => {
  const changed = draft();
  changed.sources[0].text += ' Edited.';
  rejects(JSON.stringify(changed), /does not match its pinned revision/);

  const stale = draft();
  stale.options[0].sourceLinks[0].revisionSha256 = stale.sources[1].revisionSha256;
  rejects(JSON.stringify(stale), /Unresolved source revision/);

  const unlocated = draft();
  unlocated.options[1].sourceLinks[0].locator = 'line:2';
  rejects(JSON.stringify(unlocated), /Unresolved source locator/);
});

test('rejects shortlists that lose an alternative or repeat an ID or question', () => {
  const missing = draft();
  missing.options.pop();
  rejects(JSON.stringify(missing), /Options must contain/);

  const sameId = draft();
  sameId.options[1].id = sameId.options[0].id;
  rejects(JSON.stringify(sameId), /Option identifiers must be valid and unique/);

  const sameQuestion = draft();
  sameQuestion.options[1].question = ` ${sameQuestion.options[0].question.toUpperCase().replaceAll(' ', '  ')} `;
  rejects(JSON.stringify(sameQuestion), /must not repeat the same question/);
});

test('rejects a nested duplicate key spelled with a JSON escape', () => {
  const aliased = fixture.toString().replace('"missingCheck":', String.raw`"missingCheck":"", "missingCheck":`);
  assert.notEqual(aliased, fixture.toString());
  rejects(aliased, /Duplicate JSON object key/);
});

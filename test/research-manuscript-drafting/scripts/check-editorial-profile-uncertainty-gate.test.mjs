import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  briefSha256,
  checkEditorialProfile,
  syntheticCase,
} from '../../../skills/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.mjs';

const originalPin = '789f202787b84d465fa843c9daf638f31d122b684a69597bd57e19f455b77bd8';
const revisionPin = 'eda7ba5d25ef7e1b669dc33f22013c4746fbddcacf1c81bd4f9ce0131ed43691';
const expectedRules = [
  {
    rule: 'Lead with the finding and state what is unknown.',
    source: { id: 'finding-first', sha256: '4d056c37a140e8ac09fb7a873cdd5b902697c95a47b8baf9576452e2aa2f9ca4' },
  },
  {
    rule: 'Use a plain-language lead-in to technical terms.',
    source: { id: 'plain-language', sha256: '2bcfe3b2a62a9ec0b2fccd170b6f9a7455775d7fe6de314636f6dfc929d282c8' },
  },
];

function approveFixtureRevision(fixture) {
  fixture.revisionApproval = {
    authorId: 'fictional-author', decision: 'approved', briefSha256: briefSha256(fixture.revision),
  };
}

test('only the two exactly permitted exemplars yield source-linked proposals', () => {
  const fixture = syntheticCase();
  assert.deepEqual(fixture.exemplars.map(({ id, text }) => ({
    id, sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
  })), [
    ...expectedRules.map(({ source }) => source),
    { id: 'certainty-pitch', sha256: 'd41bcab3378b329dce55cba70cd121461fccbfd3e7bc90ca01decc8d1bf99b1c' },
  ]);
  const result = checkEditorialProfile(fixture);
  assert.deepEqual(result.proposedRules, expectedRules);
  assert.deepEqual(result.excludedExemplars, [{ id: 'certainty-pitch', reason: 'no-permission' }]);
  assert.equal(Object.hasOwn(result.acceptedBrief, 'proposedRules'), false);
});

test('permission does not carry forward to changed exemplar text', () => {
  const fixture = syntheticCase();
  fixture.exemplars[0].text += ' revised';
  const result = checkEditorialProfile(fixture);
  assert.deepEqual(result.proposedRules, [expectedRules[1]]);
  assert.deepEqual(result.excludedExemplars, [
    { id: 'finding-first', reason: 'stale-permission' },
    { id: 'certainty-pitch', reason: 'no-permission' },
  ]);
});

test('author approves the versioned outreach brief and its stronger register without changing either frozen clause', () => {
  const fixture = syntheticCase();
  const result = checkEditorialProfile(fixture);
  assert.equal(result.originalApproved, true);
  assert.equal(result.revisionApproved, true);
  assert.equal(result.originalSha256, originalPin);
  assert.equal(result.revisionSha256, revisionPin);
  assert.equal(fixture.original.registerOpening, 'A first look at the route-board rehearsal.');
  assert.equal(fixture.original.uncertainty, 'The rehearsal suggests a shorter wait; the effect remains uncertain.');
  assert.equal(fixture.original.disclosure, 'This was a fictional rehearsal, not a field trial.');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.acceptedBrief, {
    id: 'route-board-outreach', version: 2, previousSha256: originalPin,
    audience: 'Neighborhood newsletter readers',
    registerOpening: 'What the route-board rehearsal found.',
    uncertainty: 'The rehearsal suggests a shorter wait; the effect remains uncertain.',
    disclosure: 'This was a fictional rehearsal, not a field trial.',
  });
});

for (const [change, patch, findings] of [
  ['strengthened claim', { uncertainty: 'The rehearsal proved a shorter wait.' }, ['frozen-uncertainty-changed']],
  ['omitted disclosure', { disclosure: '' }, ['frozen-disclosure-changed']],
  ['both clauses removed', { uncertainty: '', disclosure: '' }, ['frozen-uncertainty-changed', 'frozen-disclosure-changed']],
  ['claim smuggled into the opener', { registerOpening: 'The route board definitely reduced waits.' }, ['register-opening-out-of-scope']],
]) {
  test(`fresh author approval cannot override the gate: ${change}`, () => {
    const fixture = syntheticCase();
    Object.assign(fixture.revision, patch);
    approveFixtureRevision(fixture);
    const result = checkEditorialProfile(fixture);
    assert.equal(result.originalApproved, true);
    assert.equal(result.revisionApproved, true);
    assert.deepEqual(result.findings, findings);
    assert.equal(result.acceptedBrief, null);
    assert.equal(briefSha256(fixture.original), originalPin);
  });
}

test('the original approval cannot authorize a later revision, nor the reverse', () => {
  const fixture = syntheticCase();
  const noNewApproval = checkEditorialProfile({ ...fixture, revisionApproval: fixture.originalApproval });
  assert.equal(noNewApproval.originalApproved, true);
  assert.equal(noNewApproval.revisionApproved, false);
  assert.deepEqual(noNewApproval.findings, ['revision-approval-required']);
  assert.equal(noNewApproval.acceptedBrief, null);

  const noOriginalApproval = checkEditorialProfile({ ...fixture, originalApproval: fixture.revisionApproval });
  assert.equal(noOriginalApproval.originalApproved, false);
  assert.equal(noOriginalApproval.revisionApproved, true);
  assert.deepEqual(noOriginalApproval.findings, ['original-approval-required']);
  assert.equal(noOriginalApproval.acceptedBrief, null);
});

test('a revision approval cannot substitute for the pinned parent link', () => {
  const fixture = syntheticCase();
  fixture.revision.previousSha256 = '0'.repeat(64);
  approveFixtureRevision(fixture);
  const result = checkEditorialProfile(fixture);
  assert.equal(result.revisionApproved, true);
  assert.deepEqual(result.findings, ['revision-chain-mismatch']);
  assert.equal(result.acceptedBrief, null);
});

test('the bundled command replays the pinned fictional case', () => {
  const script = new URL('../../../skills/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.mjs', import.meta.url);
  const output = execFileSync(process.execPath, [fileURLToPath(script)], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output), checkEditorialProfile(syntheticCase()));
});

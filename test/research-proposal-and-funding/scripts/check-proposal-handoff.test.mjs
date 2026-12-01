import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-proposal-and-funding/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-proposal-handoff.mjs', skill));
const fixture = name => readFileSync(new URL(`assets/${name}.jsonl`, skill), 'utf8').trimEnd().split(/\r?\n/);
const initial = fixture('missing-budget');
const revised = fixture('reconciled-budget');
const digest = line => createHash('sha256').update(line).digest('hex');

function run(input) {
  const child = spawnSync(process.execPath, [checker], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

function review(lines, expectedCodes) {
  const child = run(`${lines.join('\n')}\n`);
  assert.equal(child.status, expectedCodes.length ? 1 : 0, child.stderr);
  assert.equal(child.stderr, '');
  const report = JSON.parse(child.stdout);
  assert.equal(report.status, expectedCodes.length ? 'blocked' : 'consistent');
  assert.deepEqual(report.findings.map(row => row.code), expectedCodes);
  for (const [index, name] of ['call', 'proposal', 'crosswalk'].entries()) {
    const { id, revision } = JSON.parse(lines[index]);
    assert.deepEqual(report[name], { id, revision, sha256: digest(lines[index]) });
  }
  return report;
}

function update(line, mutate) {
  const record = JSON.parse(line);
  mutate(record);
  return JSON.stringify(record);
}

function retarget(line, proposal) {
  return update(line, row => { row.proposalSha256 = digest(proposal); });
}

test('a missing allocation yields one concrete finding; a matching proposal and crosswalk clear it', () => {
  const blocked = review(initial, ['missing-budget-line']);
  assert.deepEqual(blocked.findings[0], {
    code: 'missing-budget-line',
    call: { id: 'paper-map-call', revision: 'v1', sha256: digest(initial[0]) },
    requirement: {
      id: 'r-review', clause: '2.2',
      text: 'Deliver a readability review of the draft map with at least 6 exercise units allocated.',
      milestoneId: 'readability-review', minimumUnits: 6,
    },
    proposal: { id: 'paper-map-proposal', revision: 'v1', sha256: digest(initial[1]) },
    observedBudget: null,
    crosswalkLink: { requirementId: 'r-review', milestoneId: 'readability-review', budgetLineId: null, units: null },
    action: 'Add a proposal budget line for this milestone and link it in the revised crosswalk.',
  });
  const cleared = review(revised, []);
  assert.deepEqual(cleared.call, blocked.call);
  assert.notEqual(cleared.proposal.sha256, blocked.proposal.sha256);
  assert.notEqual(cleared.crosswalk.sha256, blocked.crosswalk.sha256);
});

test('stale snapshot digests block even with otherwise plausible links', () => {
  review([revised[0], revised[1], initial[2]], ['stale-crosswalk', 'stale-crosswalk']);
  review([`${revised[0]} `, revised[1], revised[2]], ['stale-crosswalk', 'stale-crosswalk']);
  review([revised[0], `${revised[1]} `, revised[2]], ['stale-crosswalk', 'stale-crosswalk']);
});

test('fresh snapshot digests do not make a fabricated or incorrect link valid', () => {
  review([initial[0], initial[1], retarget(revised[2], initial[1])], ['missing-budget-line']);
  review([revised[0], revised[1], retarget(initial[2], revised[1])], ['crosswalk-link-mismatch']);
  for (const link of [{ budgetLineId: 'map-allocation' }, { milestoneId: 'draft-map' }, { units: 7 }]) {
    const crosswalk = update(revised[2], row => Object.assign(row.links[1], link));
    review([revised[0], revised[1], crosswalk], ['crosswalk-link-mismatch']);
  }
  const missingLink = update(revised[2], row => row.links.pop());
  review([revised[0], revised[1], missingLink], ['crosswalk-link-mismatch']);
  const wrongRequirement = update(revised[1], row => { row.milestones[1].requirementId = 'r-map'; });
  review([revised[0], wrongRequirement, retarget(revised[2], wrongRequirement)], ['milestone-not-linked']);
  const lowBudget = update(revised[1], row => { row.budget[1].units = 5; });
  const lowCrosswalk = update(retarget(revised[2], lowBudget), row => { row.links[1].units = 5; });
  const low = review([revised[0], lowBudget, lowCrosswalk], ['insufficient-budget']);
  assert.equal(low.findings[0].observedBudget.units, 5);
});

test('duplicate decision keys, ambiguous row identities and unbounded input do not produce a review', () => {
  const duplicatedKey = revised[2].replace('"units":6', String.raw`"units":1,"units":6`);
  const duplicatedLink = update(revised[2], row => row.links.push(row.links[1]));
  const duplicatedBudget = update(revised[1], row => row.budget.push({ ...row.budget[1], id: 'other-allocation' }));
  const fractionalToken = revised[1].replace('"units":6', '"units":6.0000000000000001');
  for (const [input, error] of [
    [[revised[0], revised[1], duplicatedKey].join('\n'), /Duplicate JSON object key/],
    [[revised[0], revised[1], duplicatedLink].join('\n'), /Duplicate crosswalk link requirementId/],
    [[revised[0], duplicatedBudget, revised[2]].join('\n'), /Duplicate budget line milestoneId/],
    [[revised[0], fractionalToken, revised[2]].join('\n'), /nonnegative safe integers/],
    [' '.repeat(32 * 1024 + 1), /Input exceeds 32 KiB/],
  ]) {
    const child = run(input);
    assert.equal(child.status, 2, child.stderr);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, error);
  }
});

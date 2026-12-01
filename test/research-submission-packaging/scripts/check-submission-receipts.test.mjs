import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-submission-receipts.mjs', import.meta.url));
const jsonBytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const revisionOf = record => sha256(jsonBytes(record));

const policyV1 = {
  schemaVersion: 1,
  kind: 'fictional-venue-policy-snapshot',
  revision: 'v1',
  checkedOn: '2025-01-10',
  venues: [
    { id: 'fictional-kiosk-review', audience: 'Library service researchers', articleType: 'research note', disclosureLocation: 'companion note' },
    { id: 'fictional-kiosk-practice', audience: 'Library service practitioners', articleType: 'research note', disclosureLocation: 'companion note' },
  ],
};
const policyV2 = {
  ...policyV1,
  revision: 'v2',
  checkedOn: '2025-02-10',
  venues: [{ ...policyV1.venues[0], disclosureLocation: 'manuscript' }, policyV1.venues[1]],
};

function deriveHandoff(policy, venueId) {
  const venue = policy.venues.find(row => row.id === venueId);
  const target = { venueId, articleType: venue.articleType, policyRevision: policy.revision, policySha256: revisionOf(policy) };
  const rules = [{
    id: 'data-availability',
    requirement: `Include a data availability statement in the ${venue.disclosureLocation}.`,
    expectedEvidence: `${venue.disclosureLocation} section containing the statement`,
    location: venue.disclosureLocation,
  }];
  const brief = {
    schemaVersion: 1, kind: 'venue-reporting-brief', ...target,
    checkedOn: policy.checkedOn,
    audience: venue.audience,
    rationale: `A short kiosk usage study is relevant to ${venue.audience.toLowerCase()}.`,
    rules,
  };
  const checklist = { schemaVersion: 1, kind: 'venue-submission-checklist', ...target, briefSha256: revisionOf(brief), rules };
  const checklistBytes = jsonBytes(checklist);
  return { checklist, checklistBytes, checklistSha256: sha256(checklistBytes) };
}

// A fictional text-only candidate. The existing helper checks the manifest bytes,
// not the manuscript sections or the validity of the observations declared below.
const originalSections = {
  manuscript: 'A short study of public library kiosk usage.',
  'companion note': 'Data availability: this exercise uses fictional observations.',
};
const revisedSections = {
  manuscript: `${originalSections.manuscript}\n${originalSections['companion note']}`,
};
function candidate(sections) {
  const manifest = {
    schemaVersion: 1, kind: 'submission-figure-manifest', figures: [],
    ...Object.fromEntries(Object.entries(sections).map(([location, text]) => [location, sha256(text)])),
  };
  const bytes = jsonBytes(manifest);
  return { bytes, sections, candidateSha256: sha256(bytes) };
}

function review(handoff, packet) {
  const { id, location } = handoff.checklist.rules[0];
  const { candidateSha256 } = packet;
  const { checklistSha256 } = handoff;
  const section = packet.sections[location];
  const pass = section?.includes('Data availability: ') ?? false;
  const evidenceSha256 = revisionOf({ id, candidateSha256, checklistSha256, location, inspectedSection: section ?? null, statementFound: pass });
  return { id, candidateSha256, checklistSha256, result: pass ? 'passed' : 'failed', evidenceSha256 };
}

function runner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-venue-handoff-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifest = join(dir, 'candidate.json');
  const checklist = join(dir, 'checklist.json');
  return (current, packet, suppliedChecklist, reviewReceipt, encode = JSON.stringify) => {
    // Select the expected bytes and check IDs independently of the retained file and receipt.
    const { candidateSha256 } = packet;
    const { checklistSha256 } = current;
    const input = encode({
      schemaVersion: 1, kind: 'submission-review-worklist', candidateSha256, checklistSha256,
      required: current.checklist.rules.map(({ id }) => id), receipts: [reviewReceipt], figureReviews: [],
    });
    writeFileSync(manifest, packet.bytes);
    writeFileSync(checklist, suppliedChecklist);
    const run = spawnSync(process.execPath, [checker, manifest, checklist], { encoding: 'utf8', input });
    assert.ifError(run.error);
    assert.equal(run.signal, null);
    const report = run.stdout ? JSON.parse(run.stdout) : null;
    if (report) {
      assert.equal(report.inputSha256, sha256(input));
      assert.equal(report.candidateSha256, candidateSha256);
      assert.equal(report.checklistSha256, checklistSha256);
    }
    return { status: run.status, report, stderr: run.stderr };
  };
}

function assertCurrent({ status, report, stderr }) {
  assert.equal(status, 0, stderr);
  assert.equal(report.status, 'required-receipts-current');
  assert.equal(report.checks[0].status, 'recorded-pass');
  assert.match(report.limits, /Does not verify review evidence bytes.*owner authorization\. Does not submit\./);
}

function assertBlocked({ status, report, stderr }, checkStatus, fileIssue) {
  assert.equal(status, 1, stderr);
  assert.equal(report.status, 'not-ready');
  assert.equal(report.checks[0].status, checkStatus);
  assert.deepEqual(report.figureCoverage.issues, fileIssue ? [fileIssue] : undefined);
}

const [researchVenue, practiceVenue] = policyV1.venues.map(({ id }) => id);

test('a policy revision reopens the checklist and changes where the disclosure must appear', t => {
  const run = runner(t);
  const original = deriveHandoff(policyV1, researchVenue);
  const current = deriveHandoff(policyV2, researchVenue);
  const packet = candidate(originalSections);
  const oldReview = review(original, packet);
  const currentReview = review(current, packet);
  assert.equal(current.checklist.rules[0].id, original.checklist.rules[0].id);
  assert.notEqual(current.checklist.rules[0].requirement, original.checklist.rules[0].requirement);
  assertCurrent(run(original, packet, original.checklistBytes, oldReview));
  assertBlocked(run(current, packet, original.checklistBytes, oldReview), 'stale', 'checklist-digest-mismatch');
  assertBlocked(run(current, packet, current.checklistBytes, oldReview), 'stale');
  assertBlocked(run(current, packet, current.checklistBytes, currentReview), 'failed');

  const revisedPacket = candidate(revisedSections);
  const revisedReview = review(current, revisedPacket);
  assert.notEqual(revisedPacket.candidateSha256, packet.candidateSha256);
  assertBlocked(run(current, revisedPacket, original.checklistBytes, revisedReview), 'recorded-pass', 'checklist-digest-mismatch');
  assertBlocked(run(current, revisedPacket, current.checklistBytes, currentReview), 'stale');
  assertCurrent(run(current, revisedPacket, current.checklistBytes, revisedReview));
});

test('switching venues rejects a retained checklist even with identical rules and a current receipt', t => {
  const run = runner(t);
  const previous = deriveHandoff(policyV1, researchVenue);
  const current = deriveHandoff(policyV1, practiceVenue);
  assert.deepEqual(previous.checklist.rules, current.checklist.rules);
  assert.equal(previous.checklist.policySha256, current.checklist.policySha256);
  assert.notEqual(previous.checklist.briefSha256, current.checklist.briefSha256);
  const packet = candidate(originalSections);
  const oldReview = review(previous, packet);
  const currentReview = review(current, packet);
  assertBlocked(run(current, packet, previous.checklistBytes, currentReview), 'recorded-pass', 'checklist-digest-mismatch');
  assertBlocked(run(current, packet, current.checklistBytes, oldReview), 'stale');
  assertCurrent(run(current, packet, current.checklistBytes, currentReview));
});

test('the reused checker rejects conflicting receipt keys and a pass without declared evidence', t => {
  const run = runner(t);
  const current = deriveHandoff(policyV1, researchVenue);
  const packet = candidate(originalSections);
  const receipt = review(current, packet);
  assertBlocked(run(current, packet, current.checklistBytes, { ...receipt, evidenceSha256: null }), 'evidence-not-recorded');
  const conflicting = run(current, packet, current.checklistBytes, receipt, worklist =>
    JSON.stringify(worklist).replace('"result":"passed"', String.raw`"result":"failed","result":"passed"`));
  assert.equal(conflicting.status, 1);
  assert.equal(conflicting.report, null);
  assert.match(conflicting.stderr, /Duplicate JSON object key/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const hashRecord = record => sha(JSON.stringify(record));
const extraction = 'research-evidence-extraction';

function run(skill, script, args, status = 0) {
  const path = fileURLToPath(new URL(`../../skills/${skill}/scripts/${script}.mjs`, import.meta.url));
  const result = spawnSync(process.execPath, [path, ...args], { timeout: 5000, maxBuffer: 64 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr.toString());
  assert.equal(result.stderr.length, 0);
  return result.stdout;
}

test('reconciles the frozen works and quarantines the unsupported narrative assertion', t => {
  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-review-narrative-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (name, bytes) => {
    const file = join(dir, name);
    writeFileSync(file, bytes);
    return file;
  };

  // Independent fixture expectations: no pin is learned from checker stdout.
  const frozen = Object.freeze(['work-rill', 'work-scree', 'work-dell']);
  const passage = 'Three of eight clay tiles split in this tray.';
  const source = `Tray log 🧱\n${passage}\nNo other trays were sampled.\n`;
  const abstract = 'Abstract: The authors mention a second tray but do not report a count.';
  const locator = 'Tray log, line 2';
  const heldSha = sha(source);
  const abstractSha = sha(`${abstract}\n`);
  const span = { type: 'text-span', start: 11, end: 56 };
  const abstractSpan = { type: 'text-span', start: 0, end: abstract.length };
  const sourcePath = put('tray.txt', source);
  put('abstract.txt', `${abstract}\n`);
  const held = { path: 'tray.txt', sha256: heldSha, locator: span };
  const abstractHeld = { path: 'abstract.txt', sha256: abstractSha, locator: abstractSpan };
  const manifest = { schemaVersion: 1, items: [
    { decisionKey: 'rill-capture', sourceId: 'work-rill', sourceClass: 'scholarly', captureState: 'checked', held },
    { decisionKey: 'scree-capture', sourceId: 'work-scree', sourceClass: 'scholarly', captureState: 'snippet-only', held: abstractHeld },
    { decisionKey: 'dell-capture', sourceId: 'work-dell', sourceClass: 'scholarly', captureState: 'unavailable', held: null },
  ] };
  const packet = JSON.parse(run(extraction, 'mixed-source-evidence-packet', [put('captures.json', json(manifest))]));
  assert.equal(packet.supportAssessment, 'not-performed');
  assert.deepEqual(packet.items.map(row => row.sourceId), frozen);
  const [inspected, abstractOnly, inaccessible] = packet.items;
  assert.deepEqual([inspected.captureState, inspected.status, inspected.pinnedSnapshot, inspected.selection],
    ['checked', 'available', { ...held, byteLength: Buffer.byteLength(source) }, passage]);
  assert.deepEqual([abstractOnly.captureState, abstractOnly.status, abstractOnly.pinnedSnapshot, abstractOnly.selection, abstractOnly.limitations],
    ['snippet-only', 'unresolved', { ...abstractHeld, byteLength: Buffer.byteLength(`${abstract}\n`) }, undefined, ['snippet-only']]);
  assert.deepEqual([inaccessible.captureState, inaccessible.status, inaccessible.pinnedSnapshot, inaccessible.selection, inaccessible.limitations],
    ['unavailable', 'unresolved', null, undefined, ['unavailable', 'no-held-snapshot']]);

  const request = { schemaVersion: 1, sourceId: 'work-rill', locator, sha256: heldSha, start: 11, end: 56 };
  const expectedExcerpt = { schemaVersion: 1, sourceId: 'work-rill', locator, sourceSha256: heldSha,
    start: 11, end: 56, offsetUnit: 'Unicode code points', excerpt: passage, support: 'not-reviewed' };
  const excerptSha = sha(json(expectedExcerpt));
  const excerpt = run(extraction, 'excerpt', [sourcePath, put('excerpt-request.json', json(request))]);
  assert.equal(sha(excerpt), excerptSha);
  const review = { kind: 'study-appraisal-review', schemaVersion: 1, sourceId: 'work-rill', sourceSha256: heldSha,
    reviewer: 'fixture-appraiser', rubric: 'Record only the count in the inspected tray.', judgments: [
      { id: 'tray-count', kind: 'result', locator, excerptSha256: excerptSha, locatorReview: 'verified',
        judgment: 'supported', note: 'The denominator and split count are explicit; other trays are not covered.' },
    ] };
  const reviewBytes = json(review);
  const appraisal = JSON.parse(run('research-study-appraisal', 'check-appraisal-handoff', [
    sourcePath, put('appraisal.json', reviewBytes), put('excerpt.json', excerpt),
  ]));
  assert.equal(appraisal.reviewSha256, sha(reviewBytes));
  assert.deepEqual(appraisal.resultEvidence, [
    { ...expectedExcerpt, id: 'tray-count', excerptSha256: excerptSha, support: 'reviewer-supported' },
  ]);

  const draft = 'In the inspected tray, 3 of 8 clay tiles split.\n';
  const manuscriptRevision = sha(draft);
  const claims = [
    { id: 'tray-description', kind: 'literature', text: 'In the inspected tray, 3 of 8 clay tiles split.' },
    { id: 'all-trays', kind: 'literature', text: 'Half of the tiles split in every tray.' },
  ];
  const evidence = [
    { id: 'work-rill', kind: 'source-passage', sourceRevision: heldSha, locator, access: 'available', contentSha256: sha(passage) },
    { id: 'work-scree', kind: 'source-passage', sourceRevision: abstractSha, locator: 'Abstract only', access: 'metadata-only' },
    { id: 'work-dell', kind: 'source-passage', sourceRevision: 'not-held', locator: 'No held passage', access: 'unavailable' },
  ];
  const [appraised] = appraisal.resultEvidence;
  assert.deepEqual(evidence.filter(row => row.access === 'available'), [{ id: appraised.sourceId, kind: 'source-passage',
    sourceRevision: appraised.sourceSha256, locator: appraised.locator, access: 'available', contentSha256: sha(appraised.excerpt) }]);
  const claimPin = claim => hashRecord([claim.id, manuscriptRevision, claim.kind, claim.text]);
  const evidencePin = row => hashRecord([row.id, row.kind, row.sourceRevision, row.locator, row.access, row.contentSha256 ?? null]);
  const declaration = (claim, row) => ({ claimId: claim.id, evidenceId: row.id, reviewerId: 'fixture-reader',
    claimSha256: claimPin(claim), evidenceSha256: evidencePin(row), judgment: 'supports' });
  const worklist = { kind: 'claim-worklist', schemaVersion: 1, manuscriptRevision, claims, evidence, reviews: [
    declaration(claims[0], evidence[0]),
    // Deliberate invalid promotion attempts in the fixture. Neither is eligible.
    declaration(claims[1], evidence[1]), declaration(claims[1], evidence[2]),
  ] };
  function coverage(input) {
    const bytes = json(input);
    const report = JSON.parse(run('research-claim-audit', 'claim-coverage', [put('claims.json', bytes)], 1));
    assert.equal(report.status, 'not-ready');
    assert.equal(report.inputSha256, sha(bytes));
    assert.equal(report.manuscriptRevision, manuscriptRevision);
    return report.claims;
  }
  const rows = coverage(worklist);
  assert.deepEqual(rows.map(row => [row.id, row.claimSha256, row.status, row.reviews.map(link => [link.evidenceId, link.status])]), [
    ['tray-description', claimPin(claims[0]), 'recorded-support', [['work-rill', 'current']]],
    ['all-trays', claimPin(claims[1]), 'review-needed', [['work-scree', 'ineligible-evidence'], ['work-dell', 'ineligible-evidence']]],
  ]);
  const byId = new Map(claims.map(claim => [claim.id, claim.text]));
  const supported = rows.filter(row => row.status === 'recorded-support').map(row => byId.get(row.id));
  const provisional = rows.filter(row => row.status !== 'recorded-support').map(row => ({
    id: row.id, assertion: byId.get(row.id), disposition: 'provisional',
  }));
  assert.equal(`${supported.join('\n')}\n`, draft);
  assert.deepEqual(provisional, [{ id: 'all-trays', assertion: claims[1].text, disposition: 'provisional' }]);
  assert.ok(!draft.includes(provisional[0].assertion));

  // A different span in the same held file cannot inherit the passage's review.
  const substituted = structuredClone(worklist);
  substituted.evidence[0].contentSha256 = sha('No other trays were sampled.');
  const [stale] = coverage(substituted);
  assert.equal(stale.status, 'review-needed');
  assert.equal(stale.reviews[0].status, 'stale');
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skills = new URL('../../skills/', import.meta.url);
const asset = name => readFileSync(new URL(`research-thesis-assembly/assets/${name}`, skills));
const chapterFiles = ['synthetic-inventory-chapter.md', 'synthetic-synthesis-chapter.md'];
const metricId = 'inventory-count';
const countPointer = '/results/inventory-count/count';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => `${JSON.stringify(value, null, 2)}\n`;
const text = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

function check(script, exit, { input, args = [] } = {}) {
  const path = fileURLToPath(new URL(`research-claim-audit/scripts/${script}`, skills));
  const result = spawnSync(process.execPath, [path, ...args], { input, encoding: 'utf8', timeout: 15_000 });
  assert.ifError(result.error);
  assert.equal(result.status, exit, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function frozenCommitteeRecord(bytes) {
  const record = JSON.parse(text(bytes));
  // Only the fixture's exact canonical encoding may reach the shared checker.
  // Re-encoding cannot preserve duplicate keys, even with escaped spellings.
  assert.ok(bytes.equals(Buffer.from(encode(record))), 'Noncanonical committee record');
  return record;
}

function snapshot(chapterBytes, ledgerBytes) {
  // Declared fixture map: inventory in chapter 1, synthesis in chapter 2,
  // with the shared count on line 5 of each. No other prose is searched.
  const chapters = chapterBytes.map((bytes, index) => {
    const line = text(bytes).split('\n')[4];
    const stated = /^The inventory contains (0|[1-9]\d*) specimens\.$/.exec(line);
    assert.ok(stated, 'Missing declared count line');
    return {
      id: `chapter-0${index + 1}-inventory-count`, file: chapterFiles[index], sha256: sha(bytes),
      locator: `${chapterFiles[index]}#L5`, line, count: Number(stated[1]),
    };
  });
  const draftSha256 = sha(JSON.stringify(chapters.map(({ file, sha256 }) => [file, sha256])));
  const sourceSha256 = sha(ledgerBytes);
  const ledger = JSON.parse(text(ledgerBytes));
  assert.equal(ledger.schemaVersion, 1);
  assert.equal(ledger.kind, 'synthetic-result-ledger');
  const { count, unit } = ledger.results[metricId];
  assert.ok(Number.isSafeInteger(count) && count >= 0);
  assert.equal(unit, 'specimens');
  return { chapters, draftSha256, sourceSha256, count, unit };
}

function reconcileCounts({ chapters, draftSha256, sourceSha256, count, unit }, expectedExits) {
  return chapters.flatMap((chapter, index) => {
    const result = check('check-reported-values.mjs', expectedExits[index], { input: JSON.stringify({
      schemaVersion: 1, kind: 'reported-values-worklist', manuscriptSha256: chapter.sha256, resultsSha256: sourceSha256,
      expected: [{ metricId, displayValue: String(count), unit, denominator: null, requiredIn: ['prose'] }],
      observed: [{ id: chapter.id, metricId, location: 'prose', locator: chapter.locator,
        displayValue: String(chapter.count), unit, denominator: null }],
    }) });
    assert.equal(result.manuscriptSha256, chapter.sha256);
    assert.equal(result.resultsSha256, sourceSha256);
    assert.equal(result.status, result.findings.length ? 'discrepancies-recorded' : 'declared-values-match');
    return result.findings.map(finding => {
      assert.equal(finding.occurrenceId, chapter.id);
      return { ...finding, draftSha256, chapterSha256: chapter.sha256, chapterLocator: chapter.locator,
        sourceSha256, sourceLocator: countPointer, stated: chapter.count, expected: count };
    });
  });
}

function committeeWorklist({ chapters, draftSha256, sourceSha256 }, reviews) {
  const [, target] = chapters;
  return {
    schemaVersion: 1, kind: 'claim-worklist', manuscriptRevision: `sha256:${draftSha256}`,
    claims: [{ id: target.id, kind: 'measured', text: target.line, draftLocator: target.locator }],
    evidence: [{ id: 'inventory-ledger', kind: 'measured-result', sourceRevision: `sha256:${sourceSha256}`,
      locator: countPointer, access: 'available', contentSha256: sourceSha256 }],
    reviews,
  };
}

test('R40 locates a shared-count contradiction and carries the exact committee finding forward', async t => {
  const chapterBytes = chapterFiles.map(asset);
  const ledgerBytes = asset('synthetic-result-ledger.json');
  const committeeBytes = asset('synthetic-committee-record.json');
  const committee = frozenCommitteeRecord(committeeBytes);
  const submitted = snapshot(chapterBytes, ledgerBytes);
  assert.ok(committeeBytes.equals(Buffer.from(encode(committeeWorklist(submitted, committee.reviews)))),
    'Recorded committee target differs from the frozen draft and result ledger');

  const [chapter1, chapter2] = submitted.chapters;
  assert.equal(chapter1.count, 12);
  assert.deepEqual(reconcileCounts(submitted, [0, 1]), [{
    occurrenceId: 'chapter-02-inventory-count', metricId: 'inventory-count', location: 'prose', issues: ['displayValue'],
    draftSha256: submitted.draftSha256, chapterSha256: sha(chapterBytes[1]), chapterLocator: 'synthetic-synthesis-chapter.md#L5',
    sourceSha256: sha(ledgerBytes), sourceLocator: '/results/inventory-count/count', stated: 14, expected: 12,
  }]);

  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-thesis-handoff-'));
  function verify(bytes, filename) {
    const path = join(dir, filename);
    writeFileSync(path, bytes);
    const report = check('claim-coverage.mjs', 1, { args: [path] });
    assert.equal(report.inputSha256, sha(bytes));
    assert.equal(report.status, 'not-ready');
    assert.equal(report.claims.length, 1);
    assert.equal(report.claims[0].id, chapter2.id);
    return report;
  }
  const reviewed = verify(committeeBytes, 'submitted.json');
  assert.equal(reviewed.manuscriptRevision, committee.manuscriptRevision);
  assert.equal(reviewed.claims[0].claimSha256, committee.reviews[0].claimSha256);
  assert.deepEqual(reviewed.evidenceDigests, [{ id: 'inventory-ledger', sha256: committee.reviews[0].evidenceSha256 }]);
  assert.equal(reviewed.claims[0].status, 'review-finding-open');
  assert.deepEqual(reviewed.claims[0].reviews, [{ evidenceId: 'inventory-ledger', reviewerId: 'synthetic-committee',
    judgment: 'contradicts', status: 'current' }]);

  function requiresFreshReview(next, filename) {
    const report = verify(encode(committeeWorklist(next, committee.reviews)), filename);
    assert.equal(report.manuscriptRevision, `sha256:${next.draftSha256}`);
    assert.equal(report.claims[0].status, 'review-needed');
    assert.equal(report.claims[0].reviews[0].status, 'stale');
    return report;
  }

  await t.test('corrected count does not close the finding without a new review', () => {
    const corrected = Buffer.from(text(chapterBytes[1]).replace('14 specimens', '12 specimens'));
    const next = snapshot([chapterBytes[0], corrected], ledgerBytes);
    assert.deepEqual(reconcileCounts(next, [0, 0]), []);
    assert.notEqual(next.draftSha256, submitted.draftSha256);
    const report = requiresFreshReview(next, 'corrected.json');
    assert.deepEqual(report.evidenceDigests, reviewed.evidenceDigests);
  });

  await t.test('a revision to the other chapter changes the submitted draft binding', () => {
    const next = snapshot([Buffer.concat([chapterBytes[0], Buffer.from('\n')]), chapterBytes[1]], ledgerBytes);
    assert.deepEqual(next.chapters[1], chapter2);
    assert.notEqual(next.draftSha256, submitted.draftSha256);
    const report = requiresFreshReview(next, 'new-draft.json');
    assert.notEqual(report.claims[0].claimSha256, reviewed.claims[0].claimSha256);
    assert.deepEqual(report.evidenceDigests, reviewed.evidenceDigests);
  });

  await t.test('a new ledger revision stales the review even with the same count and draft', () => {
    const next = snapshot(chapterBytes, Buffer.concat([ledgerBytes, Buffer.from('\n')]));
    assert.equal(next.count, submitted.count);
    assert.notEqual(next.sourceSha256, submitted.sourceSha256);
    assert.equal(next.draftSha256, submitted.draftSha256);
    const report = requiresFreshReview(next, 'new-ledger.json');
    assert.equal(report.claims[0].claimSha256, reviewed.claims[0].claimSha256);
    assert.notDeepEqual(report.evidenceDigests, reviewed.evidenceDigests);
  });

  await t.test('duplicate literal and escaped committee keys cannot reach the checker', () => {
    for (const extra of ['"judgment": "supports", ', String.raw`"judgment": "supports", `]) {
      const ambiguous = Buffer.from(text(committeeBytes).replace('"judgment":', `${extra}"judgment":`));
      assert.throws(() => frozenCommitteeRecord(ambiguous), /Noncanonical committee record/);
    }
  });
});

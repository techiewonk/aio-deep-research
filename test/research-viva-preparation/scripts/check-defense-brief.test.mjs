import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-viva-preparation/scripts/check-defense-brief.mjs', import.meta.url));
const thesisSha256 = 'a'.repeat(64);
const deckSha256 = 'b'.repeat(64);
const evidenceSha256 = 'c'.repeat(64);
const notesSha256 = 'd'.repeat(64);
const exportSha256 = 'e'.repeat(64);
const fixture = { schemaVersion: 1, kind: 'defense-brief-worklist', thesisSha256, deckSha256, budgetSeconds: 360,
  claims: [{ id: 'result', thesisSha256, evidenceSha256, status: 'verified' }],
  slides: [
    { id: 'opening', kind: 'orientation', notesSha256, speechSeconds: 90, references: [], visual: null },
    { id: 'result-slide', kind: 'evidence', notesSha256, speechSeconds: 260, references: [{ claimId: 'result', evidenceSha256 }],
      visual: { exportSha256, review: { status: 'checked', deckSha256, exportSha256 } } },
  ],
};
function run(input) {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input) });
  if (result.error) throw result.error;
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, error: result.stderr };
}

test('reconciles a timed brief and blocks stale evidence, unverified visuals, or excess time', () => {
  const ready = run(fixture);
  assert.equal(ready.status, 0, ready.error);
  assert.equal(ready.report.totalSeconds, 350);
  const altered = structuredClone(fixture);
  altered.claims[0].status = 'unresolved';
  altered.slides[1].visual.review.deckSha256 = 'f'.repeat(64);
  altered.slides[1].speechSeconds = 400;
  const blocked = run(altered);
  assert.equal(blocked.status, 1);
  assert.deepEqual(blocked.report.findings.map(row => row.code), ['claim-not-current', 'visual-review-not-current', 'time-budget-exceeded']);
  altered.slides[1].references = [];
  assert.equal(run(altered).report.findings[0].code, 'evidence-link-missing');
});

test('rejects conflicting timing declarations without rounding', () => {
  const bytes = JSON.stringify(fixture);
  const repeated = run(bytes.replace('"speechSeconds":90', '"speechSeconds":10000,"speechSeconds":90'));
  assert.equal(repeated.status, 1);
  assert.match(repeated.error, /Duplicate JSON object key/);
  const fraction = run(bytes.replace('"speechSeconds":90', '"speechSeconds":90.000000000000001'));
  assert.equal(fraction.status, 1);
  assert.match(fraction.error, /exact positive integer seconds/);
});

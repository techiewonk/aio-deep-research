import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-topic-feasibility/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-handoff.mjs', bundle));
const fixture = readFileSync(new URL('assets/synthetic-shortlist.json', bundle));
const fixtureDigest = '132652a33159cc7f9d69434769559c1a8f2eddd97fb8cbaa84b85b61f352b3a1';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (input, digest = sha256(input)) => spawnSync(process.execPath, [script, digest], { input, encoding: 'utf8' });
const declaration = () => JSON.parse(fixture.toString('utf8'));
const byRank = (record, rank) => record.options.find(option => option.rank === rank);

function receipt(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejects(result, message) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

function revise(record) {
  record.shortlistRevision = 'synthetic-shortlist-v2';
  return JSON.stringify(record);
}

test('first eligible fallback follows supplied rank and preserves exact access blockers and next review', () => {
  const record = declaration();
  const result = receipt(run(fixture, fixtureDigest));
  assert.equal(result.inputSha256, fixtureDigest);
  assert.equal(result.shortlistRevision, record.shortlistRevision);
  assert.equal(result.decisionOwner, record.decisionOwner);
  assert.deepEqual(result.rankedOptions.map(option => option.rank), [1, 2, 3]);
  assert.equal(result.status, 'fallback-proposed');
  assert.deepEqual(result.selected, { id: 'sample-catalog', revision: 'sample-catalog-v3', rank: 2 });
  assert.deepEqual(result.rankedOptions[0].blockers, byRank(record, 1).requirements.map(requirement => ({ kind: 'access', ...requirement })));
  assert.deepEqual(result.nextReview, { phase: 'R04', status: 'proposed', check: byRank(record, 2).r04Review });
  assert.equal(result.rankedOptions[1].eligibility, 'eligible-under-declarations');
  assert.equal(result.authorization, 'not-verified-or-granted');
  assert.equal(result.scientificRelevance, 'not-evaluated');
});

test('unknown with an evidence reference still blocks; declared granted with a reference can route rank 1', () => {
  const record = declaration();
  const [denied, unknown] = byRank(record, 1).requirements;
  denied.access = 'granted';
  denied.reason = 'The revised synthetic declaration says access is granted.';
  denied.declaredEvidence = { source: 'synthetic-note', revision: 'grant-v1' };
  unknown.declaredEvidence = { source: 'synthetic-guide-reference', revision: 'v1' };
  const fallback = receipt(run(revise(record)));
  assert.deepEqual(fallback.rankedOptions[0].blockers, [{ kind: 'access', ...unknown }]);
  assert.equal(fallback.selected.rank, 2);

  record.shortlistRevision = 'synthetic-shortlist-v3';
  unknown.access = 'granted';
  unknown.reason = 'The revised synthetic declaration says guide access is granted.';
  unknown.declaredEvidence = { source: 'synthetic-guide-access-note', revision: 'v2' };
  const preferred = receipt(run(JSON.stringify(record)));
  assert.equal(preferred.status, 'preferred-proposed');
  assert.equal(preferred.selected.rank, 1);
  assert.equal(preferred.nextReview.check, byRank(record, 1).r04Review);
});

test('resource blockers can skip a fallback; no eligible option holds R04 and keeps the blockers', () => {
  const record = declaration();
  record.limits = { days: 4, budgetUnits: 1, availableSkills: [] };
  const next = receipt(run(revise(record)));
  assert.equal(next.selected.rank, 3);
  assert.deepEqual(next.rankedOptions[1].blockers, [
    { kind: 'time', required: 5, available: 4 },
    { kind: 'budget', required: 2, available: 1 },
    { kind: 'skill', skill: 'spreadsheet-review' },
  ]);
  record.shortlistRevision = 'synthetic-shortlist-v3';
  record.limits.days = 0;
  const held = receipt(run(JSON.stringify(record)));
  assert.equal(held.status, 'no-eligible-option');
  assert.equal(held.selected, null);
  assert.equal(held.nextReview.phase, 'R04');
  assert.equal(held.nextReview.status, 'held');
  assert.match(held.nextReview.check, /R03/);
  assert.deepEqual(held.rankedOptions.map(option => option.eligibility), ['blocked', 'blocked', 'blocked']);
});

test('rejects stale revision bytes, ambiguous rank/access declarations and duplicate keys', () => {
  const text = fixture.toString('utf8');
  const fractionalRank = JSON.stringify(declaration()).replace('"rank":1', '"rank":1.000000000000000001');
  rejects(run(fractionalRank), /exact nonnegative integer tokens/);
  rejects(run(`${text} `, fixtureDigest), /SHA-256/);
  rejects(run(text.replace('{', '{"criteria":"overwritten",'), sha256(text.replace('{', '{"criteria":"overwritten",'))), /Duplicate JSON object key/);
  rejects(run(text.replace('"access": "denied"', '"\\u0061ccess":"granted","access": "denied"')), /Duplicate JSON object key/);
  const record = declaration();
  byRank(record, 2).rank = 1;
  rejects(run(JSON.stringify(record)), /Duplicate rank/);
  byRank(record, 1).rank = 2;
  byRank(record, 1).requirements[0].declaredEvidence = null;
  rejects(run(JSON.stringify(record)), /granted access requires/);
  rejects(run(Buffer.alloc(32 * 1024 + 1, 0x20)), /exceeds 32 KiB/);
});

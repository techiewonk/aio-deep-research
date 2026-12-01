import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkSameNameAuthorWorkBinding as check } from '../../../skills/research-bibliography-management/scripts/check-same-name-author-work-binding.mjs';

const fixture = `{"schemaVersion":1,"authors":[{"orcid":"synthetic-orcid:0000-0000-0000-7011","name":"Sable Quill","affiliations":[{"month":"2023-11","organization":"Indigo Hinge Institute","locator":"profile:a#1"},{"month":"2023-11","organization":"Copper Weft Centre","locator":"roster:a#2"},{"month":"2025-02","organization":"Indigo Hinge Institute","locator":"directory:a#3"}]},{"orcid":"synthetic-orcid:0000-0000-0000-8022","name":"Sable Quill","affiliations":[{"month":"2023-11","organization":"Umber Loom Lab","locator":"profile:b#1"}]}],"works":[{"workId":"synthetic-work:fold-east","title":"Fold Catalog","candidateOrcids":["synthetic-orcid:0000-0000-0000-7011","synthetic-orcid:0000-0000-0000-8022"]},{"workId":"synthetic-work:fold-west","title":"Fold Catalog","candidateOrcids":["synthetic-orcid:0000-0000-0000-7011","synthetic-orcid:0000-0000-0000-8022"]},{"workId":"synthetic-work:crease-index","title":"Crease Index","candidateOrcids":["synthetic-orcid:0000-0000-0000-7011"]}],"reviews":[{"workId":"synthetic-work:fold-east","orcid":"synthetic-orcid:0000-0000-0000-7011","reviewerId":"synthetic-reviewer:iris","decision":"approved","locator":"byline:east#1"},{"workId":"synthetic-work:fold-west","orcid":"synthetic-orcid:0000-0000-0000-8022","reviewerId":"synthetic-reviewer:iris","decision":"approved","locator":"byline:west#1"},{"workId":"synthetic-work:fold-west","orcid":"synthetic-orcid:0000-0000-0000-7011","reviewerId":"synthetic-reviewer:iris","decision":"rejected","locator":"byline:west#2"}]}\n`;
const pin = '9ee235372bd4a3ccf541b270d8ddce47d9282aa2cc8ccc4e1175aec0f34a1ae4';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtureBytes = Buffer.from(fixture, 'utf8');
const original = () => JSON.parse(fixture);
const replay = input => {
  const bytes = Buffer.from(`${JSON.stringify(input)}\n`, 'utf8');
  return check(bytes, sha(bytes));
};
const a = 'synthetic-orcid:0000-0000-0000-7011';
const b = 'synthetic-orcid:0000-0000-0000-8022';
const east = 'synthetic-work:fold-east';
const west = 'synthetic-work:fold-west';
const crease = 'synthetic-work:crease-index';

test('keeps two homonyms and all conflicting, dated affiliation claims intact', () => {
  const baseline = original();
  const result = check(fixtureBytes, pin);
  assert.equal(result.snapshotSha256, pin);
  assert.deepEqual(result.authors, baseline.authors);
  assert.deepEqual(result.works, baseline.works);
  assert.deepEqual(result.reviews, baseline.reviews);
  assert.deepEqual(result.authors.map(person => [person.name, person.orcid]), [['Sable Quill', a], ['Sable Quill', b]]);
  assert.deepEqual(result.authors[0].affiliations.slice(0, 2).map(claim => [claim.month, claim.organization]), [
    ['2023-11', 'Indigo Hinge Institute'], ['2023-11', 'Copper Weft Centre'],
  ]);
});

test('exports only exact approved bindings, not homonyms, title matches, or single candidates', () => {
  const result = check(fixtureBytes, pin);
  assert.deepEqual(result.exportLinks, [{ workId: east, orcid: a }, { workId: west, orcid: b }]);
  assert.deepEqual(result.withheld, [
    { workId: east, orcid: b, reason: 'unreviewed' },
    { workId: west, orcid: a, reason: 'rejected' },
    { workId: crease, orcid: a, reason: 'unreviewed' },
  ]);
});

test('exports nothing without reviews and does not discard pending candidates', () => {
  const input = original();
  input.reviews = [];
  const result = replay(input);
  assert.deepEqual(result.exportLinks, []);
  assert.equal(result.withheld.length, 5);
  assert.ok(result.withheld.every(item => item.reason === 'unreviewed'));
  assert.deepEqual(result.works, input.works);
});

test('rejects even a byte-only revision when replayed against the original pin', () => {
  const bytes = Buffer.from(fixture.replace(/\n$/, '\r\n'), 'utf8');
  assert.deepEqual(JSON.parse(bytes), original());
  assert.throws(() => check(bytes, pin), /SHA-256 mismatch/);
  const changedReview = Buffer.from(fixture.replace('"decision":"rejected"', '"decision":"approved"'), 'utf8');
  assert.throws(() => check(changedReview, pin), /SHA-256 mismatch/);
  assert.throws(() => check(Buffer.alloc(16_385), pin), /snapshot bytes/);
});

test('rejects name-only, non-candidate, wrong-case, and unknown work reviews', () => {
  for (const changes of [{ orcid: 'Sable Quill' }, { workId: crease, orcid: b },
    { workId: 'synthetic-work:Fold-east' }, { workId: 'synthetic-work:never-listed' }]) {
    const input = original();
    Object.assign(input.reviews[0], changes);
    assert.throws(() => replay(input), /work-to-person review|exact candidate pair/);
  }
});

test('rejects conflicting review decisions and collapsed identity', () => {
  const conflict = original();
  conflict.reviews.push({ ...conflict.reviews[0], decision: 'rejected' });
  assert.throws(() => replay(conflict), /unique exact candidate pair/);
  const collapsed = original();
  collapsed.authors[1].orcid = a;
  assert.throws(() => replay(collapsed), /distinct synthetic ORCIDs/);
});

test('rejects duplicate JSON members even with their own matching pin', () => {
  const duplicate = Buffer.from(fixture.replace('{"schemaVersion":1,', '{"schemaVersion":1,"schemaVersion":1,'), 'utf8');
  assert.throws(() => check(duplicate, sha(duplicate)), /compact JSON/);
});

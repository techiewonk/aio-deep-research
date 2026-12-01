import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { copyReview, disposition, documentReview, fixtureZip, reconcile, sha, tableReview, trackedReview }
  from '../../../skills/research-revision-verification/scripts/check-docx-review-records.mjs';

const bytes = text => Buffer.from(text);
function docxFiles(t) {
  const dir = mkdtempSync(join(tmpdir(), 'kite-review-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return (name, data) => {
    const path = join(dir, `${name}.docx`);
    writeFileSync(path, data, { flag: 'wx' });
    return () => readFileSync(path);
  };
}
const report = bytes(`# Kite inventory
### North shelf
<a id="shelf"></a>
[Find counts](#missing)
| Shelf | Kites |
| North | 8 |
![Empty shelf](north-shelf.svg)
`);
const illustration = { path: 'north-shelf.svg', reviewDescription: 'Eight kites on the north shelf' };
const mechanical = bytes(report.toString().replace('### North', '## North').replace('#missing', '#shelf')
  .replace('| Shelf | Kites |\n', '| Shelf | Kites |\n| --- | --- |\n'));
const finalReport = bytes(mechanical.toString().replace('Empty shelf', illustration.reviewDescription));

test('29210785 original: distinguish three mechanical repairs from one description judgment', () => {
  const before = documentReview(report, sha(report), illustration);
  assert.deepEqual(before.findings.map(({ kind, locator, disposition }) => [kind, locator, disposition]), [
    ['heading', 'line 2', 'mechanical'], ['local-link', 'line 4', 'mechanical'],
    ['table-header', 'line 5', 'mechanical'], ['alt-text', 'line 7', 'author-review'],
  ]);
  assert.equal(documentReview(mechanical, sha(mechanical), illustration).findings[0].disposition, 'author-review');
});

test('29210785 consolidated: retain all four findings and retest all four checks on the exact changed document', () => {
  const before = documentReview(report, sha(report), illustration);
  assert.equal(before.findings.length, 4);
  assert.throws(() => documentReview(finalReport, before.revision, illustration), /revision mismatch/);
  const draftReview = { revision: sha(mechanical), locator: 'line 8', reviewedDescription: illustration.reviewDescription };
  assert.deepEqual(documentReview(finalReport, sha(finalReport), illustration, draftReview).findings,
    [{ kind: 'alt-text', locator: 'line 8', disposition: 'author-review', result: 'review-pending' }]);
  const retest = documentReview(finalReport, sha(finalReport), illustration, { ...draftReview, revision: sha(finalReport) });
  assert.equal(retest.revision, sha(finalReport));
  assert.deepEqual(retest.findings, []);
  for (const check of before.findings) {
    assert.deepEqual(retest.checks.filter(row => row.kind === check.kind).at(-1), {
      ...check, locator: check.kind === 'alt-text' ? 'line 8' : check.locator, result: 'pass',
    });
  }
});

const table = bytes(`<table><caption>Kites by shelf</caption><thead>
<tr><th id="inventory" colspan="2">Inventory</th></tr>
<tr><th id="north"><button data-sort="descending">North</button></th><th id="south">South</th></tr>
</thead><tbody><tr><td id="count-n" headers="inventory absent">8</td><td id="count-s" headers="inventory south">3</td></tr></tbody></table>
`);
const correctedTable = bytes(table.toString().replace('inventory absent', 'inventory north')
  .replace('id="north"', 'id="north" aria-sort="descending"'));

test('d15dfa15 original: detect bad multilevel reference and absent sort-state declaration without altering counts', () => {
  const original = Buffer.from(table);
  const review = tableReview(table, sha(table));
  assert.deepEqual(review.findings.map(row => row.kind), ['header-association', 'sort-state-not-exposed']);
  assert.deepEqual(table, original);
  const fixed = tableReview(correctedTable, sha(correctedTable));
  assert.deepEqual(fixed.findings, []);
  assert.deepEqual(fixed.values, review.values);
});

test('d15dfa15 consolidated: record two located findings and unchanged values at the table pin', () => {
  const review = tableReview(table, sha(table));
  assert.deepEqual(review, { revision: sha(table), findings: [
    { kind: 'header-association', locator: '#count-n', missing: ['absent'] },
    { kind: 'sort-state-not-exposed', locator: '#north', direction: 'descending' },
  ], values: [{ locator: '#count-n', value: '8' }, { locator: '#count-s', value: '3' }] });
  assert.throws(() => tableReview(correctedTable, review.revision), /revision mismatch/);
});

const op = 'http://schemas.openxmlformats.org';
const w = `${op}/wordprocessingml/2006/main`;
const r = `${op}/officeDocument/2006/relationships`;
const c = `${op}/drawingml/2006/chart`;
const packageNs = `${op}/package/2006`;
const rel = (id, type, target) => `<Relationship Id="${id}" Type="${r}/${type}" Target="${target}"/>`;
const rels = body => `<Relationships xmlns="${packageNs}/relationships">${body}</Relationships>`;
const override = (part, type) => `<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
const run = (content, tag = 't') => `<w:r><w:${tag}>${content}</w:${tag}></w:r>`;
const para = body => `<w:p>${body}</w:p>`;
const revision = (tag, id, value) => `<w:${tag} w:id="${id}" w:author="Fixture Editor">${run(value, tag === 'del' ? 'delText' : 't')}</w:${tag}>`;
const docxParts = (body, extra = {}, overrides = '') => ({
  '[Content_Types].xml': `<Types xmlns="${packageNs}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${override('word/document.xml', 'wordprocessingml.document.main')}${overrides}</Types>`,
  '_rels/.rels': rels(rel('rId1', 'officeDocument', 'word/document.xml')),
  'word/document.xml': `<w:document xmlns:w="${w}" xmlns:r="${r}"><w:body>${body}</w:body></w:document>`,
  ...extra,
});
const priorText = 'Kites shelved.\nCount: 8.\n';
const newText = 'Kites inventoried.\nCount: 9.\n';
const baseline = fixtureZip(docxParts(para(run('Kites shelved.')) + para(run('Count: 8.'))));
const native = fixtureZip(docxParts(para(revision('del', 7, 'Kites shelved.') + revision('ins', 8, 'Kites inventoried.')) +
  para(run('Count: ') + revision('del', 9, '8') + revision('ins', 10, '9') + run('.'))));
const fallback = fixtureZip(docxParts(para(run('Kites inventoried.')) + para(run('Count: 9.'))));
const intended = { acceptAll: sha(newText), rejectAll: sha(priorText) };
const roundTrip = (candidate, expectations = intended) => trackedReview({
  baseline, baselinePin: sha(baseline), candidate, candidatePin: sha(candidate), intended: expectations,
  promisedText: 'Added a shelf log.', reportedCount: 10,
});

test('5550bb37 original: project both tracked snapshots, flag a wrong report and a missing promised edit', () => {
  const audit = roundTrip(native);
  assert.deepEqual(audit.snapshots, {
    acceptAll: { expected: intended.acceptAll, actual: sha(newText), matches: true },
    rejectAll: { expected: intended.rejectAll, actual: sha(priorText), matches: true },
  });
  assert.deepEqual(audit.number, { before: 8, after: 9, changed: true, reported: 10, wrongReport: true });
  assert.deepEqual(audit.promise, { exactText: 'Added a shelf log.', fulfilled: false });
  const wrongIntent = roundTrip(native, { ...intended, acceptAll: sha('Count: 10.\n') });
  assert.equal(wrongIntent.snapshots.acceptAll.matches, false);
  assert.equal(wrongIntent.snapshots.rejectAll.matches, true);
});

test('7297537e original: distinguish native revision IDs from inference on untracked DOCX bytes', t => {
  const file = docxFiles(t);
  const fromTracked = file('tracked', native)(), fromPlain = file('plain', fallback)();
  assert.deepEqual(fromTracked, native);
  assert.deepEqual(fromPlain, fallback);
  const tracked = roundTrip(fromTracked), plain = roundTrip(fromPlain);
  assert.equal(tracked.mode, 'native-tags');
  assert.equal(plain.mode, 'inferred-comparison');
  assert.notEqual(tracked.candidatePin, plain.candidatePin);
  assert.deepEqual(tracked.native.map(({ id, author }) => [id, author]), ['7', '8', '9', '10'].map(id => [id, 'Fixture Editor']));
  assert.deepEqual(plain.native, []);
  assert.deepEqual(plain.inferred, [
    { paragraph: 1, before: 'Kites shelved.', after: 'Kites inventoried.', author: 'unknown' },
    { paragraph: 2, before: 'Count: 8.', after: 'Count: 9.', author: 'unknown' },
  ]);
  assert.deepEqual(tracked.snapshots, plain.snapshots);
});

for (const [id, specimen] of [['5550bb37', fallback], ['7297537e', native]]) {
  test(`${id} consolidated: both digest checks, numeric discrepancy, missing promise and no inferred author attribution`, () => {
    const audit = roundTrip(specimen);
    assert.deepEqual(Object.values(audit.snapshots).map(row => [row.actual, row.matches]), [[sha(newText), true], [sha(priorText), true]]);
    assert.equal(audit.number.changed, true);
    assert.equal(audit.number.wrongReport, true);
    assert.equal(audit.promise.fulfilled, false);
    const inferred = roundTrip(fallback).inferred;
    assert.equal(inferred.length, 2);
    assert.ok(inferred.every(change => change.author === 'unknown'));
  });
}

const summary = bytes('Kite shelf summary\nEight were returned.\n');
const denominatorFinding = {
  candidate: summary, revision: sha(summary), locator: { line: 2 }, observedText: 'Eight were returned.',
  reviewerInference: 'The sentence lacks the count of kites lent out.',
  authorCounterevidence: 'The north shelf checkout log lists eleven on its first row.',
  proposedAction: 'State eleven as the denominator here.',
};
test('a67bd547 original: distinguish agreed next step from a proposal with disputed rationale', () => {
  const agreed = disposition({ ...denominatorFinding, rationale: 'mutually-recorded' });
  const disputed = disposition({ ...denominatorFinding, rationale: 'disputed' });
  assert.equal(agreed.agreedAction, denominatorFinding.proposedAction);
  assert.equal(disputed.agreedAction, null);
  assert.equal(disputed.proposedAction, agreed.proposedAction);
  assert.throws(() => disposition({ ...denominatorFinding, observedText: 'Nine were returned.', rationale: 'disputed' }), /cited line/);
});

test('a67bd547 consolidated: retain the three separate fields even when action is empty', () => {
  const { candidate, ...record } = denominatorFinding;
  assert.deepEqual(disposition({ candidate, ...record, rationale: 'disputed' }), {
    ...record, rationale: 'disputed', agreedAction: null,
  });
});

const assignment = (id, artifact, extra = {}) => ({ id, revision: sha(artifact), requirement: 'Independent review',
  producerId: 'fixture-producer', rationale: 'A second reader checks the shelf count.', amendmentStatus: 'unamended', ...extra });
const delivery = (work, artifact, extra = {}) => {
  const revision = sha(artifact), reviewerId = 'fixture-reader';
  const evidence = bytes(`${JSON.stringify({ assignmentId: work.id, revision, reviewerId, observedText: artifact.toString('utf8') })}\n`);
  return { id: work.id, revision, artifact, evidence, review: { assignmentId: work.id, revision, reviewerId,
    evidenceSha256: sha(evidence), result: 'matches', kind: 'independent' }, ...extra };
};
const counts = bytes('North shelf: 8 kites.\n');
const deliveredTask = assignment('north', counts), omittedTask = assignment('east', bytes('East shelf: 2 kites.\n'));
const rolledBackTask = assignment('west', counts, { rollback: { claimedClosed: true, restoredRevision: sha(counts) } });
const delivered = delivery(deliveredTask, counts);
const rolledBack = delivery(rolledBackTask, counts);
const batch = () => reconcile([deliveredTask, omittedTask, rolledBackTask], [delivered, rolledBack]);

test('1b5f411e original: exact delivery reconciles; an omission and claimed closure without rollback evidence do not', () => {
  assert.deepEqual(batch().map(row => [row.id, row.status, row.reason]), [
    ['north', 'reconciled', null], ['east', 'open', 'omitted'], ['west', 'open', 'rollback-unverified'],
  ]);
  assert.equal(batch()[0].assignment.revision, batch()[0].delivery.actualRevision);
  assert.equal(batch()[1].delivery, null);
  assert.equal(batch()[2].assignment.rollback.claimedClosed, true);
});

test('5d0de266 original: show independent-review requirement beside self-review at listed revisions, with rationale and amendment status', () => {
  const original = assignment('north', counts, { rationale: 'Independent recount required; substitution was proposed.',
    amendmentStatus: 'proposed-not-adopted' });
  const self = { ...delivered, review: { ...delivered.review, kind: 'self', reviewerId: original.producerId } };
  const [result] = reconcile([original], [self]);
  assert.deepEqual(result.assignment, { revision: sha(counts), requirement: 'Independent review', producerId: 'fixture-producer',
    rationale: original.rationale, amendmentStatus: 'proposed-not-adopted', rollback: undefined });
  assert.equal(result.delivery.review.kind, 'self');
  assert.equal(result.delivery.review.revision, original.revision);
  assert.equal(result.delivery.revision, original.revision);
  assert.equal(result.status, 'open');
  assert.equal(result.reason, 'independent-review-missing');
  assert.equal(reconcile([original], [delivered])[0].status, 'reconciled');
});

for (const id of ['1b5f411e', '5d0de266']) {
  test(`${id} consolidated: only matching revision with independent, matching evidence reconciles in the three-task batch`, () => {
    assert.deepEqual(batch().filter(row => row.status === 'reconciled').map(row => row.id), ['north']);
    const check = first => reconcile([deliveredTask, omittedTask, rolledBackTask], [first, rolledBack]);
    assert.equal(check({ ...delivered, artifact: bytes('North shelf: 9 kites.\n') })[0].reason, 'revision-mismatch');
    assert.equal(check({ ...delivered, review: { ...delivered.review, revision: omittedTask.revision } })[0].reason, 'evidence-unverified');
    assert.equal(check({ ...delivered, review: { ...delivered.review, reviewerId: deliveredTask.producerId } })[0].reason, 'independent-review-missing');
    const evidence = bytes('A different count was observed.\n');
    assert.equal(check({ ...delivered, evidence, review: { ...delivered.review, evidenceSha256: sha(evidence) } })[0].reason, 'evidence-unverified');
  });
}

const commentMarkup = '<w:commentRangeStart w:id="2"/>' + run('Keep this note.') + '<w:commentRangeEnd w:id="2"/>' +
  '<w:r><w:commentReference w:id="2"/></w:r>';
const trackedMarkup = revision('ins', 21, 'Separate tracked line.');
const chartMarkup = `<w:r><w:drawing><wp:inline xmlns:wp="${op}/drawingml/2006/wordprocessingDrawing">` +
  '<wp:extent cx="914400" cy="914400"/><wp:docPr id="1" name="Kite chart"/>' +
  `<a:graphic xmlns:a="${op}/drawingml/2006/main"><a:graphicData uri="${c}"><c:chart xmlns:c="${c}" r:id="rIdChart"/>` +
  '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
const copyParts = docxParts(para('<w:pPr><w:outlineLvl w:val="1"/></w:pPr>' + run('North shelf')) +
  para(run('Review this shelf.')) + para(commentMarkup) + para(trackedMarkup) + para(chartMarkup), {
  'word/_rels/document.xml.rels': rels(rel('rIdComments', 'comments', 'comments.xml') + rel('rIdChart', 'chart', 'charts/chart1.xml')),
  'word/comments.xml': `<w:comments xmlns:w="${w}"><w:comment w:id="2" w:author="Fixture Reader">${para(run('Retain the note.'))}</w:comment></w:comments>`,
  'word/charts/chart1.xml': `<c:chartSpace xmlns:c="${c}"><c:chart><c:plotArea><c:layout/><c:pieChart><c:varyColors val="0"/></c:pieChart></c:plotArea></c:chart></c:chartSpace>`,
}, override('word/comments.xml', 'wordprocessingml.comments') + override('word/charts/chart1.xml', 'drawingml.chart'));
const scope = { paragraph: 2, before: 'Review this shelf.', after: 'Recount this shelf.' };
const originalDoc = fixtureZip(copyParts), originalPin = sha(originalDoc);
const onCopy = (edit = source => source) => fixtureZip({ ...copyParts,
  'word/document.xml': edit(copyParts['word/document.xml'].replace(scope.before, scope.after)) });
const inspectCopy = (candidate, original = originalDoc) => copyReview({ original, originalPin, candidate, candidatePin: sha(candidate), scope });

test('043a0292 original: compare relationship and comment anchors after a scoped paragraph edit and reject unrelated tracked loss', t => {
  const file = docxFiles(t);
  const readOriginal = file('original', originalDoc);
  const readCopy = file('paragraph-copy', onCopy());
  const good = inspectCopy(readCopy(), readOriginal());
  assert.equal(good.status, 'matches-local-scope');
  assert.notEqual(good.originalPin, good.candidatePin);
  assert.equal(good.after.relationshipSha256, sha(copyParts['word/_rels/document.xml.rels']));
  assert.equal(good.before.relationshipSha256, good.after.relationshipSha256);
  assert.deepEqual(good.before.comments, [['commentRangeStart', '2'], ['commentRangeEnd', '2'], ['commentReference', '2']]);
  assert.deepEqual(good.after.comments, good.before.comments);
  const bad = file('loss-copy', onCopy(source => source.replace(trackedMarkup, run('Separate tracked line.'))));
  const loss = inspectCopy(bad(), readOriginal());
  assert.equal(loss.status, 'rejected');
  assert.deepEqual(loss.differences, ['tracked', 'outside-scoped-edit']);
  assert.deepEqual(readOriginal(), originalDoc);
});

test('043a0292 consolidated: preserve all protected anchors, keep source intact, and fail seeded copy losses', () => {
  const good = inspectCopy(onCopy());
  assert.deepEqual(good.after, good.before);
  assert.deepEqual(good.after.tracked, [{ type: 'ins', id: '21', author: 'Fixture Editor' }]);
  assert.deepEqual(good.after.headings, ['1']);
  assert.equal(good.after.comments.length, 3);
  assert.deepEqual(good.after.chartLinks, [{ id: 'rIdChart', target: 'charts/chart1.xml' }]);
  for (const [old, replacement, finding] of [[trackedMarkup, '', 'tracked'], ['w:val="1"', 'w:val="2"', 'headings'],
    ['<w:commentRangeEnd w:id="2"/>', '', 'comments'], ['r:id="rIdChart"', 'r:id="missing"', 'chartLinks']]) {
    const loss = inspectCopy(onCopy(source => source.replace(old, replacement)));
    assert.equal(loss.status, 'rejected');
    assert.ok(loss.differences.includes(finding));
  }
  assert.equal(sha(originalDoc), originalPin);
  assert.deepEqual(originalDoc, fixtureZip(copyParts));
});

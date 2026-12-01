import assert from 'node:assert/strict';
import { test } from 'node:test';
import { challengeFinding, digest, effectiveness, fixtureParts, fixtureZip, readiness, reviewDocxCopy }
  from '../../../skills/research-revision-verification/scripts/check-local-revision-evidence.mjs';

const plan = { actionId: 'card-sort-7', sourceFinding: 'last label lost', causeEvidence: 'counter ends before last slot',
  correctiveAction: 'visit the last slot', trialIds: ['birch', 'alder', 'willow'], expected: 4 };
const planSha256 = digest(JSON.stringify([plan.actionId, plan.sourceFinding, plan.causeEvidence, plan.correctiveAction, plan.trialIds, plan.expected]));
function countObservation(id, labels) {
  return { id, actionId: plan.actionId, planSha256, evidenceSha256: digest(JSON.stringify(labels)), actual: labels.length };
}
const cards = ['Ash', 'Beech', 'Cedar', 'Dogwood'];
const immediate = countObservation('immediate', cards);
const cleanTrials = plan.trialIds.map((id, i) => countObservation(id, [...cards.slice(i), ...cards.slice(0, i)]));
const recurrence = countObservation('willow', cards.slice(0, -1));

test('F1 original: a passing correction and two clean scheduled runs leave third unobserved', () => {
  const result = effectiveness(plan, immediate, cleanTrials.slice(0, 2));
  assert.deepEqual(result.correction, { ...immediate, status: 'pass' });
  assert.deepEqual(result.trials, [...cleanTrials.slice(0, 2).map(row => ({ ...row, status: 'clean' })), { id: 'willow', status: 'not-observed' }]);
  assert.equal(result.status, 'open');
  assert.equal(effectiveness(plan, immediate, cleanTrials).status, 'clean-under-plan');
  assert.throws(() => effectiveness({ ...plan, expected: 3 }, immediate, cleanTrials), /prespecified plan/);
});

function gates(artifact, score, provenance) {
  return readiness({ artifact, score, threshold: 75, provenance, expectedSourceSha256: digest('fictional source rows') });
}
test('F1 original: a polished toy summary passes quality without passing its provenance gate', () => {
  const report = gates('Four sample label cards.', 94, undefined);
  assert.deepEqual(report, { artifactSha256: digest('Four sample label cards.'), quality: 'pass', evidence: 'blocked',
    gatedReadiness: 'blocked', reason: 'missing-provenance' });
});
test('F1 consolidated: a high score cannot compensate for missing evidence', () => {
  const artifact = 'Checklist of equally fictional notebook labels';
  const missing = gates(artifact, 100, null);
  assert.deepEqual([missing.quality, missing.evidence, missing.gatedReadiness], ['pass', 'blocked', 'blocked']);
  const provenance = { artifactSha256: digest(artifact), sourceSha256: digest('fictional source rows') };
  assert.equal(gates(artifact, 100, provenance).gatedReadiness, 'local-gates-met');
  assert.equal(gates(artifact + '.', 100, provenance).reason, 'provenance-pin-mismatch');
  const low = gates(artifact, 20, provenance);
  assert.deepEqual([low.quality, low.evidence, low.gatedReadiness], ['fail', 'pass', 'blocked']);
});

const match = { id: 'end-bound', low: 2, high: 4, consequence: 'Last card omitted from the list',
  counterargument: 'Documented one-based endpoints are inclusive; the reader may include card 4.' };
const mismatch = { ...match, id: 'short-reader', counterargument: 'The output adapter might append the final row before returning.' };
const unrun = { ...match, id: 'alternate-reader', consequence: 'Alternative reader might omit the last card' };
function observe({ id, low, high }, reader) {
  return { id, low, high, fixtureSha256: digest(JSON.stringify(cards)), actual: reader(cards, low, high) };
}
const inclusiveReader = (rows, low, high) => rows.filter((_, index) => index + 1 >= low && index + 1 <= high);
const shortReader = (rows, low, high) => rows.filter((_, index) => index + 1 >= low && index + 1 < high);
const challenge = (finding, reader) => challengeFinding(cards, finding, reader && observe(finding, reader));

test('F1 original 5d721810: discard the disproved finding without inventing an alternate-reader check', () => {
  const decisions = [challenge(match, inclusiveReader), challenge(unrun)];
  assert.deepEqual(decisions.map(({ id, status, actual }) => [id, status, actual]), [
    ['end-bound', 'disproved', ['Beech', 'Cedar', 'Dogwood']], ['alternate-reader', 'unperformed', null],
  ]);
  assert.equal(decisions.filter(row => row.status === 'confirmed').length, 0);
});
test('F1 original 6a71ba76: the inclusive reader refutes the off-by-one, but a short reader drops Dogwood', () => {
  const refuted = challenge(match, inclusiveReader);
  const confirmed = challenge(mismatch, shortReader);
  assert.equal(refuted.status, 'disproved');
  assert.deepEqual(confirmed, { ...mismatch, fixtureSha256: digest(JSON.stringify(cards)),
    expected: ['Beech', 'Cedar', 'Dogwood'], actual: ['Beech', 'Cedar'], status: 'confirmed' });
});
test('F1 consolidated: keep disproved, demonstrated and unperformed challenges separate', () => {
  const rows = [challenge(match, inclusiveReader), challenge(mismatch, shortReader), challenge(unrun)];
  assert.deepEqual(rows.map(row => row.status), ['disproved', 'confirmed', 'unperformed']);
  assert.deepEqual(rows[0].actual, rows[0].expected);
  assert.notDeepEqual(rows[1].actual, rows[1].expected);
  assert.equal(rows[2].actual, null);
  assert.throws(() => challengeFinding(cards.toReversed(), match, observe(match, inclusiveReader)), /unbound/);
});

test('Both fragments consolidated: two clean reruns leave effectiveness open; recurrence on the third leaves it unresolved', () => {
  const interim = effectiveness(plan, immediate, cleanTrials.slice(0, 2));
  const final = effectiveness(plan, immediate, [...cleanTrials.slice(0, 2), recurrence]);
  assert.equal(interim.status, 'open');
  assert.equal(final.status, 'unresolved');
  assert.deepEqual(final.trials.slice(0, 2), interim.trials.slice(0, 2));
  assert.deepEqual(final.trials[2], { ...recurrence, status: 'recurrence' });
});

const ns = 'http://schemas.openxmlformats.org';
const w = `${ns}/wordprocessingml/2006/main`, rel = `${ns}/officeDocument/2006/relationships`;
const c = `${ns}/drawingml/2006/chart`, wp = `${ns}/drawingml/2006/wordprocessingDrawing`;
const a = `${ns}/drawingml/2006/main`;
const documentPath = 'word/document.xml', chartPath = 'word/charts/pie.xml';
const relationships = xml => `<Relationships xmlns="${ns}/package/2006/relationships">${xml}</Relationships>`;
const link = (id, type, target) => `<Relationship Id="${id}" Type="${rel}/${type}" Target="${target}"/>`;
const run = value => `<w:r><w:t>${value}</w:t></w:r>`;
const para = xml => `<w:p>${xml}</w:p>`;
const oldText = 'The label booklet was comparatively short.', newText = 'The label booklet was short.';
const heading = para('<w:pPr><w:outlineLvl w:val="1"/></w:pPr>' + run('Notebook labels'));
const anchor = para(`<w:commentRangeStart w:id="8"/>${run('Blue label')}<w:commentRangeEnd w:id="8"/><w:r><w:commentReference w:id="8"/></w:r>`);
const insertion = `<w:ins w:id="11" w:author="Fixture editor">${run('Birch')}</w:ins>`;
const deletion = '<w:del w:id="12" w:author="Fixture editor"><w:r><w:delText>Elm</w:delText></w:r></w:del>';
const chartRef = para('<w:r><w:drawing><wp:inline><wp:extent cx="914400" cy="914400"/>'
  + '<wp:docPr id="1" name="Label shares"/><a:graphic><a:graphicData uri="' + c + '">'
  + '<c:chart r:id="rId2"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>');
const types = `<Types xmlns="${ns}/package/2006/content-types">`
  + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  + '<Default Extension="xml" ContentType="application/xml"/>'
  + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
  + '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>'
  + `<Override PartName="/${chartPath}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`;
const chart = `<c:chartSpace xmlns:c="${c}"><c:chart><c:plotArea><c:layout/><c:pieChart><c:ser>`
  + '<c:idx val="0"/><c:order val="0"/><c:cat><c:strLit><c:ptCount val="1"/><c:pt idx="0"><c:v>Birch</c:v></c:pt></c:strLit></c:cat>'
  + '<c:val><c:numLit><c:formatCode>General</c:formatCode><c:ptCount val="1"/><c:pt idx="0"><c:v>4</c:v></c:pt></c:numLit></c:val>'
  + '</c:ser></c:pieChart></c:plotArea></c:chart></c:chartSpace>';
function nativeCase(change = () => {}) {
  const original = fixtureZip({
    '[Content_Types].xml': types,
    '_rels/.rels': relationships(link('rId1', 'officeDocument', documentPath)),
    [documentPath]: `<w:document xmlns:w="${w}" xmlns:r="${rel}" xmlns:c="${c}" xmlns:wp="${wp}" xmlns:a="${a}">`
      + `<w:body>${heading}${para(run(oldText))}${anchor}${para(insertion + deletion)}${chartRef}<w:sectPr/></w:body></w:document>`,
    'word/_rels/document.xml.rels': relationships(link('rId1', 'comments', 'comments.xml') + link('rId2', 'chart', 'charts/pie.xml')),
    'word/comments.xml': `<w:comments xmlns:w="${w}"><w:comment w:id="8" w:author="Fixture reader">${para(run('Check the color.'))}</w:comment></w:comments>`,
    [chartPath]: chart,
  });
  const originalSha256 = digest(original), copy = fixtureParts(Buffer.from(original));
  replaceXml(copy, para(run(oldText)), para(run(newText)));
  change(copy);
  const candidate = fixtureZip(copy);
  const report = reviewDocxCopy(original, candidate, { originalSha256, oldText, newText });
  assert.equal(digest(original), originalSha256);
  assert.match(fixtureParts(original)[documentPath], /comparatively short/);
  assert.notEqual(report.candidateSha256, originalSha256);
  return { original, candidate, report, originalSha256 };
}
function replaceXml(parts, before, after) {
  assert.equal(parts[documentPath].split(before).length, 2);
  parts[documentPath] = parts[documentPath].replace(before, after);
}
const stripCommentEnd = parts => replaceXml(parts, '<w:commentRangeEnd w:id="8"/>', '');
const fixtureComments = { start: ['8'], end: ['8'], ref: ['8'], entries: ['8'] };

test('F2 original 7162d33e: independent local checks for the edited DOCX copy and CSV', () => {
  const clean = nativeCase();
  assert.equal(clean.report.status, 'fixture-structure-preserved');
  assert.ok(fixtureParts(clean.candidate)[documentPath].includes(para(run(newText))));
  const damaged = nativeCase(stripCommentEnd);
  assert.deepEqual(damaged.report.before.comments, fixtureComments);
  assert.deepEqual(damaged.report.after.comments, { ...fixtureComments, end: [] });
  assert.equal(damaged.report.status, 'rejected');
  const csv = Buffer.from(['label,count', ...[{ label: 'Birch', count: 4 }].map(row => `${row.label},${row.count}`)].join('\n') + '\n');
  assert.deepEqual(csv.toString().trimEnd().split('\n').map(row => row.split(',')), [['label', 'count'], ['Birch', '4']]);
  assert.notEqual(digest(csv), damaged.report.candidateSha256);
  assert.throws(() => reviewDocxCopy(damaged.original, csv, { originalSha256: damaged.originalSha256, oldText, newText }), /fixture ZIP/);
});

test('F2 original 7abfc917: deleting a tracked change fails even when the comment remains anchored', () => {
  const { report } = nativeCase(parts => replaceXml(parts, deletion, ''));
  assert.deepEqual(report.before.tracked, [['ins', '11'], ['del', '12']]);
  assert.deepEqual(report.after.tracked, [['ins', '11']]);
  assert.deepEqual(report.before.comments, fixtureComments);
  assert.deepEqual(report.after.comments, fixtureComments);
  assert.deepEqual(report.observations, ['tracked']);
  assert.equal(report.status, 'rejected');
});

test('F2 original 87875d2d: duplicate paragraphs, lost comments, and heading damage independently fail', () => {
  const duplicate = nativeCase(parts => replaceXml(parts, para(run(newText)), para(run(newText)).repeat(2))).report;
  assert.deepEqual([duplicate.before.paragraphCount, duplicate.after.paragraphCount], [5, 6]);
  const anchorLoss = nativeCase(stripCommentEnd).report;
  assert.deepEqual(anchorLoss.after.comments.end, []);
  const headingLoss = nativeCase(parts => replaceXml(parts, '<w:outlineLvl w:val="1"/>', '')).report;
  assert.deepEqual([headingLoss.before.headingLevels, headingLoss.after.headingLevels], [['1'], []]);
  assert.deepEqual([duplicate.status, anchorLoss.status, headingLoss.status], ['rejected', 'rejected', 'rejected']);
});

test('F2 consolidated: only the scoped edit may differ; chart link loss fails while the original stays intact', () => {
  const clean = nativeCase().report;
  assert.deepEqual(clean.before, { tracked: [['ins', '11'], ['del', '12']], headingLevels: ['1'], comments: fixtureComments,
    charts: [{ id: 'rId2', target: 'charts/pie.xml', partSha256: digest(chart) }], paragraphCount: 5 });
  assert.deepEqual(clean.after, clean.before);
  assert.deepEqual(clean.changedParts, []);
  assert.equal(clean.status, 'fixture-structure-preserved');
  const broken = nativeCase(parts => { delete parts[chartPath]; }).report;
  assert.deepEqual(broken.after.charts, [{ ...clean.before.charts[0], partSha256: null }]);
  assert.deepEqual(broken.changedParts, [chartPath]);
  assert.deepEqual(broken.observations, ['charts']);
  assert.equal(broken.originalSha256, clean.originalSha256);
  assert.equal(broken.status, 'rejected');
});

test('F2 a clean projection cannot excuse an unrelated edit or a corrupt archive', () => {
  const drift = nativeCase(parts => replaceXml(parts, run('Blue label'), run('Red label')));
  assert.deepEqual(drift.report.observations, []);
  assert.deepEqual(drift.report.changedParts, [documentPath]);
  assert.equal(drift.report.status, 'rejected');
  const corrupt = Buffer.from(drift.candidate);
  corrupt[corrupt.length - 6] ^= 1;
  assert.throws(() => fixtureParts(corrupt), /non-canonical fixture ZIP/);
});

test('F2 original: the immediately corrected label sort fails again at its third scheduled trial', () => {
  const collect = (rows, repeatsFailure) => rows.filter((_, index) => !repeatsFailure || index < rows.length - 1);
  const corrected = countObservation('immediate', collect(cards, false));
  const reruns = plan.trialIds.map(id => countObservation(id, collect(cards, id === 'willow')));
  const report = effectiveness(plan, corrected, reruns);
  assert.equal(report.correction.status, 'pass');
  assert.deepEqual(report.trials.map(row => [row.id, row.actual, row.status]), [
    ['birch', 4, 'clean'], ['alder', 4, 'clean'], ['willow', 3, 'recurrence'],
  ]);
  assert.equal(report.status, 'unresolved');
});

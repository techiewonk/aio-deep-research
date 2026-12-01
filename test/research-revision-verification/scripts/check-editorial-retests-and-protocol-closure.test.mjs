import assert from 'node:assert/strict';
import test from 'node:test';
import {
  sha, staleDemoReferences, scheduleAudits, checkNextBatch, manuscriptLedger,
  checkEditorialMerge, queueCadence, styleEvidenceStatus, checkCleanup, crosswalk,
} from '../../../skills/research-revision-verification/scripts/check-editorial-retests-and-protocol-closure.mjs';

const pages = Object.freeze({
  'walkthrough.md': 'Open `example-before.txt`.\nCaption: Preview of `example-before.txt`.\n',
  'index.md': 'Nav: [Demo](example-before.txt)\n',
  'glossary.md': 'Open `example-before.txt.bak` for the archived example.\n',
});

test('demo rename locates three stale reference roles without rewriting pages', () => {
  const before = Object.freeze({ 'example-before.txt': 'Fixture preview only.\n' });
  const oldName = Object.keys(before)[0];
  const pin = { name: oldName, sha256: sha(before[oldName]) };
  const newName = 'example-after.txt';
  const after = Object.freeze({ [newName]: before[oldName] });
  assert(!Object.hasOwn(after, pin.name));
  assert.equal(sha(after[newName]), pin.sha256);
  const pagePins = Object.fromEntries(Object.entries(pages).map(([name, bytes]) => [name, sha(bytes)]));
  assert.deepEqual(staleDemoReferences(oldName, oldName, pages), []);
  assert.deepEqual(staleDemoReferences(oldName, newName, pages), [
    { page: 'walkthrough.md', line: 1, kind: 'prose', stale: oldName, expected: newName },
    { page: 'walkthrough.md', line: 2, kind: 'caption', stale: oldName, expected: newName },
    { page: 'index.md', line: 1, kind: 'navigation', stale: oldName, expected: newName },
  ]);
  assert.deepEqual(Object.fromEntries(Object.entries(pages).map(([name, bytes]) => [name, sha(bytes)])), pagePins);
});

const audits = scheduleAudits([
  { id: 'page-layout', impact: 1, occurrences: 1, owner: 'editor', proposed: 'auditor', nextBatch: 'layout-2', checkOn: '2031-03-20' },
  { id: 'data-labeling', impact: 3, occurrences: 4, owner: 'labeler', proposed: 'labeler', nextBatch: 'labels-5', checkOn: '2031-03-06' },
], ['labeler', 'auditor']);
const repeatError = { reviewer: 'auditor', batch: 'labels-5', date: '2031-03-06', rows: [
  { label: 'B', expected: 'B' }, { label: 'A', expected: 'B' },
] };

test('audit schedule prioritizes recurring labels and records a dated substitute review', () => {
  assert.deepEqual(audits, [
    { id: 'data-labeling', owner: 'labeler', proposed: 'labeler', independent: false, reviewer: 'auditor', nextBatch: 'labels-5', checkOn: '2031-03-06' },
    { id: 'page-layout', owner: 'editor', proposed: 'auditor', independent: true, reviewer: 'auditor', nextBatch: 'layout-2', checkOn: '2031-03-20' },
  ]);
});

test('failed next batch reopens a fixed finding; owner and stale batch cannot clear it', () => {
  const [audit] = audits;
  const correct = [{ label: 'B', expected: 'B' }];
  assert.equal(checkNextBatch(audit, 'fixed', { ...repeatError, reviewer: 'labeler', rows: correct }), 'pending');
  assert.equal(checkNextBatch(audit, 'fixed', { ...repeatError, batch: 'labels-4', rows: correct }), 'pending');
  assert.equal(checkNextBatch(audit, 'fixed', { ...repeatError, date: '2031-03-05', rows: correct }), 'pending');
  assert.equal(checkNextBatch(audit, 'fixed', undefined), 'pending');
  assert.equal(checkNextBatch(audit, 'fixed', repeatError), 'reopened');
  assert.equal(checkNextBatch(audit, 'fixed', { ...repeatError, rows: correct }), 'effective');
});

const transition = '[bridge] [[GENERATED HANDOFF]] Move to the next subsection.';
const stableBridge = '[bridge] The next subsection lists the fixture conditions.';
const negative = '[counter] Negative case: the empty tray produced no tally.';
const reviewedText = `### setup
[material] Use the input/output tray. {cite:fixture-manual}
[boundary] Boundary: only the blue tray was included. {cite:fixture-scope}
[repeat-a] Caveat: totals describe this fixture only.
${stableBridge}
### results
[tally] The tally includes three marks. {cite:fixture-tally}
${negative}
[repeat-b] Caveat: totals describe this fixture only.
`;
const reviewed = manuscriptLedger(reviewedText);
const generatedText = reviewedText.replace(stableBridge, transition);
const cleaned = generatedText.replace(transition, stableBridge).replace(/^\[repeat-[ab]\].*\n/gm, '');
const shiftedCitation = cleaned.replace(' {cite:fixture-tally}', '').replace(negative, `${negative} {cite:fixture-tally}`);
// Move the unrelated citation to another non-evidence paragraph instead of altering the negative case.
const movedCitation = cleaned.replace(' {cite:fixture-tally}', '').replace(stableBridge, `${stableBridge} {cite:fixture-tally}`);

test('new H3 and stale paragraph each block editorial merge at their exact location', () => {
  const newSection = '### appendix\n[new-note] This H3 was added after review.\n';
  const edited = reviewedText.replace('three marks', 'four marks');
  const newFinding = { code: 'unreviewed-h3', section: 'appendix' };
  const staleFinding = { code: 'stale-paragraph', section: 'results', paragraph: 'tally',
    reviewedSha256: sha('[tally] The tally includes three marks. {cite:fixture-tally}'),
    candidateSha256: sha('[tally] The tally includes four marks. {cite:fixture-tally}') };
  assert.deepEqual(checkEditorialMerge(reviewed, reviewedText), { scope: 'editorial-only', merge: 'clear', findings: [] });
  for (const [text, findings] of [[reviewedText + newSection, [newFinding]], [edited, [staleFinding]],
    [edited + newSection, [newFinding, staleFinding]]]) {
    assert.deepEqual(checkEditorialMerge(reviewed, text), { scope: 'editorial-only', merge: 'blocked', findings });
  }
});

test('cadence queue attributes only the generated transition and invalidates old style evidence', () => {
  const sourcePin = sha(generatedText);
  const origins = { bridge: 'fixture-assembly:transition-insert' };
  const report = queueCadence(generatedText, origins);
  assert.deepEqual(report, { tree: ['setup', 'results'], sha256: sourcePin,
    findings: [{ code: 'generated-handoff', section: 'setup', paragraph: 'bridge', origin: origins.bridge }] });
  assert(generatedText.includes('input/output'));
  assert.equal(report.findings.some(row => row.paragraph === 'material'), false);
  assert.equal(styleEvidenceStatus(report, generatedText), 'findings');
  const previousPass = queueCadence(reviewedText, {});
  assert.equal(styleEvidenceStatus(previousPass, reviewedText), 'current-pass');
  assert.equal(styleEvidenceStatus(previousPass, reviewedText.replace('### results', '### revised-results')), 'stale');
  assert.equal(sha(generatedText), sourcePin);
});

test('cleanup removes two duplicates but rejects citation movement and sole negative-case loss independently', () => {
  const before = manuscriptLedger(generatedText);
  const after = manuscriptLedger(cleaned);
  assert.deepEqual([...before.paragraphs.keys()].filter(id => !after.paragraphs.has(id)), ['repeat-a', 'repeat-b']);
  assert.deepEqual(after.paragraphs.get('boundary'), before.paragraphs.get('boundary'));
  assert.deepEqual(after.citations, before.citations);
  assert.deepEqual(after.negative, before.negative);
  assert.deepEqual(checkCleanup(generatedText, cleaned), { disposition: 'accept', findings: [] });
  const originalCite = before.citations.find(row => row.cite === 'fixture-tally');
  assert.deepEqual(checkCleanup(generatedText, movedCitation), { disposition: 'reject',
    findings: [{ code: 'citation-moved-or-lost', ...originalCite }] });
  assert.deepEqual(checkCleanup(generatedText, cleaned.replace(`${negative}\n`, '')), { disposition: 'reject',
    findings: [{ code: 'negative-case-lost', paragraph: 'counter' }] });
  assert.deepEqual(checkCleanup(generatedText, shiftedCitation).findings.map(row => row.code),
    ['citation-moved-or-lost', 'negative-case-lost']);
});

const requirements = [
  { id: 'R-1', gapId: 'G-1', checkId: 'pin-tray', assertions: [['tray', 'blue']] },
  { id: 'R-2', gapId: 'G-2', checkId: 'record-label-and-count', assertions: [['labels', true], ['counts', true]] },
  { id: 'R-3', gapId: 'G-3', checkId: 'replay-stop-rule', assertions: [['stopRule', 'empty']] },
];
const protocol = revision => JSON.stringify(revision);
const runCheck = (bytes, { gapId, checkId, assertions }) => ({ gapId, checkId, protocolSha256: sha(bytes),
  verdict: assertions.every(([key, value]) => JSON.parse(bytes)[key] === value) ? 'pass' : 'fail' });

test('protocol crosswalk preserves stable IDs and only closes exact-revision passes', () => {
  const current = protocol({ tray: 'blue', labels: true });
  const revised = protocol({ tray: 'blue', labels: true, counts: true, stopRule: 'empty' });
  const prior = crosswalk(requirements, current);
  assert.deepEqual(prior.map(row => [row.id, row.coverage, row.matched, row.disposition]), [
    ['R-1', 'evidenced', ['tray'], 'not-a-gap'], ['R-2', 'partial', ['labels'], 'open'], ['R-3', 'absent', [], 'open'],
  ]);
  // A check that passed on another byte stream, plus a real failing replay of the missing rule.
  const stale = runCheck(protocol({ stopRule: 'empty' }), requirements[2]);
  const failed = runCheck(current, requirements[2]);
  assert.equal(stale.verdict, 'pass');
  assert.equal(failed.verdict, 'fail');
  const passed = runCheck(revised, requirements[1]);
  assert.equal(passed.verdict, 'pass');
  const results = crosswalk(requirements, revised, prior, [passed, stale, failed]);
  const ids = list => list.map(({ id, gapId, checkId }) => [id, gapId, checkId]);
  assert.deepEqual(ids(results), ids(prior));
  assert(results.every(row => row.protocolSha256 === sha(revised) && row.coverage === 'evidenced'));
  assert.deepEqual(results.map(row => row.disposition), ['not-a-gap', 'closed', 'open']);
  const fresh = runCheck(revised, requirements[2]);
  assert.equal(fresh.verdict, 'pass');
  assert.equal(crosswalk(requirements, revised, prior, [passed, fresh])[2].disposition, 'closed');
  assert.throws(() => crosswalk([{ ...requirements[1], gapId: 'renamed' }], revised, prior), /Gap or closure check changed/);
});

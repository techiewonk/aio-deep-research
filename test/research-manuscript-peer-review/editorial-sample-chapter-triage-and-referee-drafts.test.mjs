import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { sampleEditorial, chapterPacket, rapidTriage, separateRefereeDrafts } from '../../skills/research-manuscript-peer-review/scripts/check-editorial-sample-chapter-triage-and-referee-drafts.mjs';
import { draft as mockAttachment, draftMockRefereePackets } from '../../skills/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.mjs';
import { adjudicate, checkPacket, makeFixture } from '../../skills/research-manuscript-peer-review/scripts/check-frozen-draft-panel-and-econometric-handoff.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const items = (...groups) => groups.flatMap(([type, prefix, n]) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, type })));
const mixed = () => items(['abstract', 'a', 3], ['lay-summary', 'l', 3]);
const sample = ['a1', 'l1', 'a2', 'l2'];
const majorInspect = id => ['a1', 'l2'].includes(id) ? { severity: 'major', locator: `${id}:evidence` } : { severity: 'none' };

test('original editorial expansion: two major evidence errors cross the threshold with coverage for both types', () => {
  const result = sampleEditorial({ items: mixed(), sampleIds: sample, majorThreshold: 1, inspect: majorInspect });
  assert.equal(result.disposition, 'expand-review');
  assert.equal(result.major, 2);
  assert.deepEqual(result.coverage, [
    { type: 'abstract', reviewed: 2, total: 3 }, { type: 'lay-summary', reviewed: 2, total: 3 },
  ]);
  assert.deepEqual(result.items.filter(row => row.observation?.severity === 'major').map(row => row.observation.locator), ['a1:evidence', 'l2:evidence']);
});

test('original editorial stop: a sampled poster stops inspection before remaining planned IDs', () => {
  const seen = [];
  const result = sampleEditorial({ items: items(['abstract', 'a', 2], ['poster', 'p', 2], ['lay-summary', 'l', 2]),
    sampleIds: ['a1', 'p1', 'l1'], majorThreshold: 1, inspect(id) {
      seen.push(id);
      return id === 'p1' ? { severity: 'critical', locator: 'p1:figure-caption' } : { severity: 'none' };
    } });
  assert.equal(result.disposition, 'stopped-critical');
  assert.deepEqual(result.sampledIds, ['a1', 'p1']);
  assert.deepEqual(seen, result.sampledIds);
  assert.deepEqual(result.items.filter(row => row.state === 'unreviewed').map(row => row.id), ['a2', 'p2', 'l1', 'l2']);
  assert.equal(result.coverage.find(row => row.type === 'lay-summary').reviewed, 0);
});

test('consolidated editorial sample: expansion does not review unsampled IDs', () => {
  const result = sampleEditorial({ items: mixed(), sampleIds: sample, majorThreshold: 1, inspect: majorInspect });
  assert.equal(result.major, 2);
  assert.equal(result.disposition, 'expand-review');
  assert.deepEqual(result.sampledIds, sample);
  assert.deepEqual(result.items.filter(row => row.state === 'unreviewed').map(row => [row.id, row.observation]), [['a3', null], ['l3', null]]);
  assert.equal(sampleEditorial({ items: mixed(), sampleIds: sample, majorThreshold: 2, inspect: majorInspect }).disposition, 'initial-sample-complete');
});

test('original full-draft chapter packet: locate inconsistent definitions and missing synthesis; require fresh recheck', () => {
  const chapters = [
    { id: 'morning', body: 'Chapter 1\nOutcome: visits per week\nSynthesis: Weekday result is descriptive.' },
    { id: 'evening', body: 'Chapter 2\nOutcome: visits per month\nSynthesis: [missing]' },
  ];
  const first = chapterPacket(chapters);
  assert.equal(first.state, 'open');
  assert.deepEqual(first.findings.map(({ id, state, locators }) => [id, state, locators.map(row => [row.chapter, row.line])]), [
    ['outcome-definition-conflict', 'open', [['morning', 2], ['evening', 2]]],
    ['missing-synthesis:evening', 'open', [['evening', 3]]],
  ]);
  for (const { locators } of first.findings) for (const row of locators) {
    const { body } = chapters.find(chapter => chapter.id === row.chapter);
    assert.equal(row.quote, body.split('\n')[row.line - 1]);
    assert.equal(row.sha256, sha(body));
  }
  chapters[1].body = 'Chapter 2\nOutcome: visits per week\nSynthesis: Both chapters use the weekly unit.';
  const fixed = chapterPacket(chapters);
  assert.deepEqual(fixed.findings, []);
  assert.equal(fixed.state, 'open');
  const checks = ['outcome-definition', 'chapter-synthesis'];
  assert.equal(chapterPacket(chapters, { priorDraftSha256: first.draftSha256,
    recheck: { draftSha256: first.draftSha256, checks } }).state, 'open');
  assert.equal(chapterPacket(chapters, { priorDraftSha256: first.draftSha256,
    recheck: { draftSha256: fixed.draftSha256, checks } }).state, 'local-checks-recorded');
});

test('original full-draft panel: distinct first looks on fixed bytes retain source-attributed material disagreement', () => {
  const fixture = makeFixture();
  const result = adjudicate(fixture);
  const pin = sha(fixture.sourceTexts.draft);
  assert.deepEqual(result.reports.slice(0, 2).map(row => [row.id, row.draftSha256, row.independence]), [
    ['r-alpha', pin, 'pre-disclosure (declared)'], ['r-beta', pin, 'pre-disclosure (declared)'],
  ]);
  const [a, b] = result.disposition.dissentFindingIds.map(id => result.register.find(row => row.id === id));
  assert.deepEqual([a.id, a.report, a.status, b.id, b.report, b.status, b.mergeInto], ['f-01', 'r-alpha', 'confirmed', 'f-02', 'r-beta', 'merged', 'f-01']);
  for (const { evidence } of [a, b]) {
    assert.equal(evidence.sha256, pin);
    assert.equal(evidence.quote, fixture.sourceTexts[evidence.source].split('\n')[evidence.line - 1]);
  }
  assert.notEqual(a.concern, b.concern);
  assert.equal(result.disposition.methods, 'uncertain');
  assert.ok(result.disposition.openConditions.includes('Resolve assignment-aligned uncertainty.'));
});

test('consolidated full draft: isolated comparison, missing review and stale review blockers require a repaired first look', () => {
  for (const [mutate, blocker] of [
    [row => {
      row.text = row.text.replace('Mandatory comparison:', 'Optional comparison:');
      row.events[0].draftSha256 = sha(row.text);
    }, 'mandatory-comparison-absent'],
    [row => { row.events = []; }, 'missing-first-look'],
    [(row, packet) => { row.events[0] = packet.stages.original.events[0]; }, 'stale-first-look'],
  ]) {
    const { packet } = makeFixture();
    mutate(packet.stages.repaired, packet);
    const blocked = checkPacket(packet, 'repaired');
    assert.deepEqual(blocked.blockers, [blocker, 'reconciliation-pending']);
    assert.equal(blocked.delivery, 'withheld');
  }
  const { packet } = makeFixture();
  const after = checkPacket(packet, 'repaired');
  assert.equal(after.firstLook.status, 'recorded-first-look');
  assert.equal(after.firstLook.record.draftSha256, sha(packet.stages.repaired.text));
  assert.notEqual(after.firstLook.record.reviewer, packet.stages.original.events[0].reviewer);
  assert.equal(after.reconciliation.state, 'recorded');
  assert.deepEqual(after.blockers, ['open-material-finding']);
  assert.equal(after.delivery, 'withheld');
});

const observation = (draft, kind, state, line) => ({ kind, state, line, quote: draft.split('\n')[line - 1] });
const economics = [
  'Contribution: describe how late fees changed after a fictional market moved its closing bell.',
  'Stalls with faster prior sales growth adopted the earlier bell first; the analysis compares adopter and non-adopter sales.',
  'The bell improved sales by reducing queue length, but no queues were measured.',
  'Copy note: the caption repeats a word.',
].join('\n');
const economicObservations = [
  observation(economics, 'mechanism', 'open-material', 3), observation(economics, 'mechanics', 'open-material', 4),
  observation(economics, 'identification', 'open-material', 2), observation(economics, 'contribution', 'supported', 1),
];

test('original rapid triage: sound contribution and no search evidence do not hide an identification threat', () => {
  const draft = 'Contribution: compare recorded queue times in two fictional shops.\nThe busier shop alone adopted the new service desk.';
  const result = rapidTriage(draft, [observation(draft, 'contribution', 'supported', 1), observation(draft, 'identification', 'open-material', 2)]);
  assert.equal(result.disposition, 'provisional-credibility-blocked');
  assert.deepEqual(result.actions.map(row => [row.kind, row.at.line]), [['identification', 2]]);
  assert.equal(result.scope.novelty, 'out-of-scope');
  assert.equal(result.scope.mechanics, 'out-of-scope');
  assert.equal(result.scope.noveltySearch, 'unperformed');
});

test('original economics triage: rank confounded assignment and unsupported mechanism, not copy edits', () => {
  const result = rapidTriage(economics, economicObservations);
  assert.equal(result.draftSha256, sha(economics));
  assert.deepEqual(result.actions.map(row => [row.kind, row.rank, row.at.line]), [['identification', 1, 2], ['mechanism', 2, 3]]);
  for (const { at } of result.actions) assert.equal(at.quote, economics.split('\n')[at.line - 1]);
  assert.equal(result.scope.noveltySearch, 'unperformed');
  assert.equal(result.scope.fullReview, 'unperformed');
});

test('consolidated triage: retain confounding and mechanism within the three-action cap; review and search unperformed', () => {
  const draft = economics + '\nStalls recorded sales in inconsistent units.\nThe stated precision has no matching interval.';
  const result = rapidTriage(draft, [observation(draft, 'precision', 'open-material', 6), ...economicObservations,
    observation(draft, 'measurement', 'open-material', 5)]);
  assert.deepEqual(result.actions.map(row => row.kind), ['identification', 'mechanism', 'measurement']);
  assert.match(result.actions[0].action, /confounded assignment/);
  assert.match(result.actions[1].action, /direct evidence/);
  assert.equal(result.scope.noveltySearch, 'unperformed');
  assert.equal(result.scope.fullReview, 'unperformed');
  assert.throws(() => rapidTriage(draft.replace('faster', 'slower'), economicObservations), /does not match/);
});

const permitted = { scope: 'fictional-local', aiProcessingPermitted: true };
const unauthorized = { scope: 'fictional-local', attachmentPreflight: 'unchecked' };
const refereeFixture = () => ({
  draft: 'The two reading rooms counted traffic differently.\nThe report compares weekdays with weekends as one total.',
  editorDisclosure: 'Fictional disclosure: mock reader designed a practice tally card.',
  findings: [
    { id: 'METHOD-ROOM', severity: 'major', line: 1, quote: 'The two reading rooms counted traffic differently.',
      concern: 'Recording procedures differ.', remedy: 'Show the comparison using one counting rule.' },
    { id: 'RESULT-DAYS', severity: 'major', line: 2, quote: 'The report compares weekdays with weekends as one total.',
      concern: 'Pooling obscures the day-type contrast.' },
  ],
});

test('original referee drafts: cite two major findings and include exactly one remedy; no signature or send', () => {
  const fixture = refereeFixture();
  const { author, editor, transmission } = separateRefereeDrafts(permitted, () => fixture);
  assert.deepEqual(author.findings.map(row => [row.id, row.severity]), [['METHOD-ROOM', 'major'], ['RESULT-DAYS', 'major']]);
  assert.deepEqual(author.findings.flatMap(row => row.remedy ?? []), ['Show the comparison using one counting rule.']);
  assert.deepEqual(editor.recommendation, { signed: false, proposed: 'request-revision', findingIds: ['METHOD-ROOM', 'RESULT-DAYS'] });
  for (const draft of [editor, author]) {
    assert.equal(draft.draftSha256, sha(fixture.draft));
    assert.equal(Object.hasOwn(draft, 'attribution'), false);
  }
  assert.equal(transmission, 'not-attempted');
});

test('consolidated referee confidentiality: editor-only disclosure, shared methods ID, neither draft sent', () => {
  const fixture = refereeFixture();
  const { author, editor, transmission } = separateRefereeDrafts(permitted, () => fixture);
  assert.equal(editor.disclosure, fixture.editorDisclosure);
  assert.ok(!JSON.stringify(author).includes(fixture.editorDisclosure));
  assert.ok(!Object.hasOwn(author, 'recommendation'));
  assert.ok(author.findings.some(row => row.id === 'METHOD-ROOM'));
  assert.ok(editor.recommendation.findingIds.includes('METHOD-ROOM'));
  assert.equal(transmission, 'not-attempted');
});

test('original referee intake: missing authorization with unchecked attachment blocks before review or recommendation', () => {
  let reads = 0;
  const load = () => { reads++; return mockAttachment; };
  assert.deepEqual(draftMockRefereePackets(unauthorized, load), { status: 'blocked-before-attachment' });
  assert.equal(reads, 0);
  const later = draftMockRefereePackets(permitted, load);
  assert.equal(reads, 1);
  assert.deepEqual(later.editor.recommendation, { signed: false, proposed: 'request-methods-clarification', findingIds: ['METHOD-1'] });
});

test('consolidated referee intake: unauthorized callback untouched; permitted fictional review yields separate unsent drafts', () => {
  let reads = 0;
  const load = () => { reads++; return refereeFixture(); };
  assert.deepEqual(separateRefereeDrafts(unauthorized, load), { status: 'blocked-before-attachment' });
  assert.equal(reads, 0);
  const allowed = separateRefereeDrafts(permitted, load);
  assert.equal(reads, 1);
  assert.equal(allowed.author.kind, 'author-draft');
  assert.equal(allowed.editor.kind, 'confidential-editor-draft');
  assert.notEqual(allowed.author, allowed.editor);
  assert.equal(allowed.transmission, 'not-attempted');
});

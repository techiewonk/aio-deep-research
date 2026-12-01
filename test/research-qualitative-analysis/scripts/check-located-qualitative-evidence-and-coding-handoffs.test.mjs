import assert from 'node:assert/strict';
import test from 'node:test';
import {
  archetypeBrief, behavioralWorklist, classificationCoverage, extractFictionalJudgment,
  journeyHandoff, refreshQuoteLedger, reviseCodingHandoff, sampledOcrCorrection, samplingReceipt,
} from '../../../skills/research-qualitative-analysis/scripts/check-located-qualitative-evidence-and-coding-handoffs.mjs';

const source = (id, text, fields = {}) => ({ id, revision: 'fixture-v1', text, ...fields });
const span = ({ id, revision, text }, excerpt = text) => {
  const start = text.indexOf(excerpt);
  assert.notEqual(start, -1);
  return { id, revision, start, end: start + excerpt.length };
};

test('archetype: located claims and goals; thin support and the negating interview remain visible', () => {
  const interviews = [
    source('I1', 'I write the room number down to find it later.'),
    source('I2', 'I copy the room number. I want to find it later.'),
    source('I3', 'I never copy the number; I reopen the booking.'),
    source('I4', 'I ask at the desk because I want a paper map.'),
  ];
  const [a, b, c, d] = interviews;
  const profiles = [
    { label: 'number keepers', claims: [{ summary: 'Copies the room number', spans: [span(a, 'write the room number down'), span(b, 'copy the room number')] }],
      goal: { summary: 'Find the number later', spans: [span(a, 'find it later'), span(b, 'find it later')] }, negating: [span(c)] },
    { label: 'desk visitor', claims: [{ summary: 'Asks at the desk', spans: [span(d, 'ask at the desk')] }],
      goal: { summary: 'Wants a paper map', spans: [span(d, 'want a paper map')] }, negating: [] },
  ];
  const [main, thin] = archetypeBrief(interviews, profiles);
  assert.deepEqual(main.claims[0].evidence.map(({ id, excerpt }) => [id, excerpt]), [['I1', 'write the room number down'], ['I2', 'copy the room number']]);
  assert.deepEqual(main.goal.evidence.map(e => e.id), ['I1', 'I2']);
  assert.deepEqual(main.negating, [{ ...span(c), excerpt: c.text }]);
  assert.equal(thin.claims[0].evidence[0].id, 'I4');
  assert.equal(thin.evidenceStatus, 'provisional');
  assert.deepEqual([main.demographics, thin.demographics], [null, null]);
  assert.throws(() => archetypeBrief(interviews, [{ ...profiles[1], goal: { ...profiles[1].goal, spans: [] } }]), /Evidence required/);
});

test('archival OCR: stipulated sampled correction changes only the versioned sample count', () => {
  const page = source('L7', 'Vellin lies beyond the bridge; Vel1in lies beyond the hill.', { revision: 'transcription-v1', page: 7, sampled: true });
  const unsampled = source('L8', 'Vellin appears in another entry.', { page: 8, sampled: false });
  const correction = { span: span(page, 'Vel1in'), replacement: 'Vellin', editorialRevision: 'editorial-v2', fixtureRole: 'fictional-reader' };
  const result = sampledOcrCorrection([page, unsampled], 'Vellin', correction);
  assert.deepEqual(result.correction, { fixtureRole: 'fictional-reader', page: 7,
    before: { id: 'L7', revision: 'transcription-v1', start: 31, end: 37, excerpt: 'Vel1in' },
    after: { id: 'L7', revision: 'editorial-v2', start: 31, end: 37, excerpt: 'Vellin' } });
  assert.deepEqual(result.coverage, { sampled: 1, supplied: 2 });
  assert.deepEqual(result.sampledCount, { before: 1, after: 2 });
  assert.equal(result.corpusEstimate, null);
  assert.throws(() => sampledOcrCorrection([{ ...page, sampled: false }, unsampled], 'Vellin', correction), /sampled page/);
});

test('shared journey: three accounts and three channel records locate friction, handoffs and dissent', () => {
  const accounts = [
    source('A1', 'My consent check stalled at intake; I waited for a desk reply.', { channel: 'interview' }),
    source('A2', 'My consent check went straight through.', { channel: 'diary' }),
    source('A3', 'The confirmation disappeared after I closed the portal. Support could not recover it.', { channel: 'diary' }),
    source('invite', 'Use the portal to enroll.', { channel: 'invitation' }),
    source('portal', 'Confirmation on screen only.', { channel: 'portal' }),
    source('support', 'No confirmation copy available.', { channel: 'support transcript' }),
  ];
  const [a, b, c, invite, portal, support] = accounts;
  const touchpoints = [
    { stage: 'discovery', spans: [span(invite)] },
    { stage: 'enrollment / intake', spans: [span(a, 'consent check stalled at intake')], dissent: [span(b)],
      friction: { summary: 'Reported consent handoff delay', owner: 'intake steward', priority: 2,
        cause: 'Unobserved queue routing', remedy: 'Trial a named intake contact' } },
    { stage: 'follow-up', spans: [span(c, 'confirmation disappeared after I closed the portal'), span(portal), span(support)],
      friction: { summary: 'Reported lost confirmation from portal to support', owner: 'booking support steward', priority: 1,
        remedy: 'Trial a retrievable confirmation' } },
    { stage: 'arrival', spans: [] },
  ];
  const { stages: [discovery, intake, followUp, gap], priorities } = journeyHandoff(accounts, touchpoints);
  assert.deepEqual(priorities, ['follow-up', 'enrollment / intake']);
  assert.deepEqual(discovery.evidence.map(e => [e.id, e.channel]), [['invite', 'invitation']]);
  assert.deepEqual([intake.evidence[0].id, intake.dissent[0].id, intake.owner], ['A1', 'A2', 'intake steward']);
  assert.equal(intake.evidence[0].excerpt, 'consent check stalled at intake');
  assert.equal(intake.cause.status, 'unconfirmed');
  assert.deepEqual(followUp.evidence.map(e => [e.id, e.channel]), [['A3', 'diary'], ['portal', 'portal'], ['support', 'support transcript']]);
  assert.equal(followUp.owner, 'booking support steward');
  assert.deepEqual(followUp.remedy, { summary: 'Trial a retrievable confirmation', status: 'proposed', outcome: null });
  assert.deepEqual(gap, { stage: 'arrival', status: 'missing-evidence', evidence: [] });
  assert.throws(() => journeyHandoff(accounts, [{ ...touchpoints[1], spans: [] }]), /missing stage/);
});

test('classification: multilabel totals differ from distinct records and unknown differs from disputed', () => {
  const records = [{ id: 'R1', labels: ['print', 'map', 'welcome'] }, { id: 'R2', labels: ['map'] },
    { id: 'R3', labels: ['print'] }, { id: 'R4', labels: [] }, { id: 'R5', labels: ['print'], boundary: ['print', 'map'] }];
  assert.deepEqual(classificationCoverage(records), { distinct: 5, labelTotal: 6,
    byLabel: { print: 3, map: 2, welcome: 1 }, unknown: ['R4'], disputed: [{ id: 'R5', alternatives: ['print', 'map'] }] });
  assert.throws(() => classificationCoverage([...records, records[0]]), /duplicate id/);
});

test('quote refresh: correction is superseding, IDs resolve, and missing permitted wording is empty', () => {
  const old = source('Q-src-a', 'Gate opens at dusk.');
  const corrected = source('Q-src-a', 'Gate opens at dawn.', { revision: 'fixture-v2' });
  const added = source('Q-src-c', 'The sign is blue.');
  const closed = source('Q-src-d', 'Unreleased fictional wording.');
  const prior = [{ id: 'Q1', span: span(old), wordingPermitted: true }, { id: 'Q2', span: span(closed) }, { id: 'Q5' }];
  const changes = [{ id: 'Q3', replaces: 'Q1', span: span(corrected), wordingPermitted: true }, { id: 'Q4', span: span(added), wordingPermitted: true }];
  const { entries, diff } = refreshQuoteLedger([old, corrected, added, closed], prior, changes);
  const ledger = Object.fromEntries(entries.map(entry => [entry.id, entry]));
  assert.deepEqual(diff, { added: ['Q3', 'Q4'], superseded: ['Q1'] });
  assert.deepEqual(ledger.Q1, { id: 'Q1', status: 'superseded', supersededBy: 'Q3', locator: span(old), wordingPermitted: true, wording: old.text });
  assert.deepEqual(refreshQuoteLedger([old, corrected, added, closed], entries, []).entries, entries);
  assert.deepEqual([ledger.Q3.locator, ledger.Q3.wording, ledger.Q4.wording], [span(corrected), corrected.text, added.text]);
  assert.deepEqual([ledger.Q2.locator, ledger.Q2.wording, ledger.Q5.locator, ledger.Q5.wording], [span(closed), null, null, null]);
  assert.throws(() => refreshQuoteLedger([old, corrected, added, closed], prior, [{ ...changes[0], replaces: 'missing' }]), /Invalid quote refresh/);
});

test('fictional judgment: compare extracted mentions and speaker to held-out span annotations', () => {
  const references = [{ key: 'CEDAR', id: 'earlier-case-C', speaker: 'Cedar opinion' },
    { key: 'BIRCH', id: 'earlier-case-B', speaker: 'Birch opinion' }];
  const calibration = source('training-only', '[case:BIRCH]. From CEDAR\'s opinion: "The door has a handle."');
  assert.equal(extractFictionalJudgment(calibration, references).mentions[0].reference, 'earlier-case-B');
  const heldOut = source('fictional-judgment', 'See [case:CEDAR]. See again [case:CEDAR]. From BIRCH\'s opinion: "The hall is quiet."');
  const annotations = { id: 'fictional-judgment', revision: 'fixture-v1', mentions: [
    { start: 4, end: 16, reference: 'earlier-case-C' }, { start: 28, end: 40, reference: 'earlier-case-C' },
  ], quotations: [{ start: 65, end: 83, speaker: 'Birch opinion' }] };
  assert.deepEqual(extractFictionalJudgment(heldOut, references), annotations);
  assert.equal(heldOut.text.slice(65, 83), 'The hall is quiet.');
  assert.throws(() => extractFictionalJudgment(source('unknown', '[case:ALDER]'), references), /Unknown fictional case key/);
});

test('sampling: frozen fictional queries retain partial coverage and an uncertain annotation', () => {
  const queries = [{ id: 'q1', query: 'room signs', revision: 'queries-v1', requested: [1, 2], captured: [1] },
    { id: 'q2', query: 'reading desk', revision: 'queries-v1', requested: [1, 2, 3], captured: [2] }];
  const a = source('snap-a', 'The room sign is behind the door.');
  const b = source('snap-b', 'The desk was fine, I suppose.');
  const snapshots = [{ ...a, span: span(a), queryId: 'q1', batch: 1, label: 'placement' },
    { ...b, span: span(b), queryId: 'q2', batch: 2, label: 'approval', contested: true }];
  const receipt = samplingReceipt(queries, snapshots);
  assert.deepEqual(receipt.coverage, [{ ...queries[0], missing: [2] }, { ...queries[1], missing: [1, 3] }]);
  assert.deepEqual(receipt.annotations[1], { evidence: { ...span(b), excerpt: b.text }, queryId: 'q2', batch: 2, label: 'approval', status: 'uncertain' });
  assert.equal(receipt.populationSentiment, null);
  assert.throws(() => samplingReceipt(queries, [{ ...snapshots[1], batch: 3 }]), /outside captured coverage/);
});

test('codebook split: recode all affected units, retain the later contrary case and stale the old map', () => {
  const a = source('pilot-a', 'I lost the room number.');
  const b = source('pilot-b', 'I lost the opening hours.');
  const c = source('later-interview', 'The times were clear; I never lost them.');
  const assignments = [{ unit: 'U1', code: 'missing details', span: span(a) },
    { unit: 'U2', code: 'missing details', span: span(b) }, { unit: 'U3', code: 'clear details', span: span(c), contrary: true }];
  const old = { revision: 'codebook-v1', splitLabel: 'missing details', findings: 'findings-v1' };
  const next = { revision: 'codebook-v2', options: ['missing location', 'missing time'] };
  const recodes = [{ unit: 'U2', code: 'missing time' }, { unit: 'U1', code: 'missing location' }];
  const result = reviseCodingHandoff([a, b, c], assignments, old, next, recodes);
  assert.deepEqual([result.previousRevision, result.currentRevision, result.affected], ['codebook-v1', 'codebook-v2', ['U1', 'U2']]);
  assert.deepEqual(result.current.map(x => [x.unit, x.code]), [['U1', 'missing location'], ['U2', 'missing time'], ['U3', 'clear details']]);
  assert.deepEqual(result.current[2], { unit: 'U3', code: 'clear details', evidence: { ...span(c), excerpt: c.text }, contrary: true });
  assert.deepEqual(result.oldFindings, { id: 'findings-v1', status: 'stale' });
  assert.equal(result.saturation, 'unestablished');
  assert.throws(() => reviseCodingHandoff([a, b, c], assignments, old, next, recodes.slice(1)), /exactly the affected/);
});

test('behavioral worklist: two reviewable task labels and exact range for unresolved contrary readings', () => {
  const capture = source('mock-capture', 'Open catalog\nSave room\nBack');
  const proposals = [
    { id: 'B1', alternatives: [{ label: 'browse catalog', span: span(capture, 'Open catalog') }] },
    { id: 'B2', alternatives: [{ label: 'save a room', span: span(capture, 'Save room') }] },
    { id: 'B3', alternatives: [{ label: 'return to catalog', span: span(capture, 'Back') }, { label: 'leave booking', span: span(capture, 'Back') }] },
  ];
  const result = behavioralWorklist(capture, proposals);
  assert.deepEqual(result.map(x => [x.status, x.alternatives.map(a => [a.label, a.evidence.start, a.evidence.end])]), [
    ['reviewable', [['browse catalog', 0, 12]]], ['reviewable', [['save a room', 13, 22]]],
    ['unresolved', [['return to catalog', 23, 27], ['leave booking', 23, 27]]],
  ]);
  assert.deepEqual(result[2].alternatives[1].evidence, { id: 'mock-capture', revision: 'fixture-v1', start: 23, end: 27, excerpt: 'Back' });
  assert.throws(() => behavioralWorklist(capture, [{ id: 'bad', alternatives: [{ label: 'bad', span: { ...span(capture), revision: 'old' } }] }]), /stale/);
});

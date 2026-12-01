import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

// The pins cover the exact UTF-8 JSON strings (no trailing newline).
const fixtureBytes = String.raw`{"version":1,"problemObservation":{"id":"OBS-01","kind":"synthetic-task-trace","role":"review screener","task":"Decide whether two similar reports count as one study or two","observed":"The mock screener grouped all three reports by title, then separated the different cohort after comparing study keys and cohorts."},"anchor":{"report":"R1","title":"Learning with practice cards","studyKey":"SYN-A","cohort":"north"},"pairs":[{"id":"P1","candidate":{"report":"R2","title":"Learning with practice cards","studyKey":"SYN-A","cohort":"north"},"review":"same-study"},{"id":"P2","candidate":{"report":"R3","title":"Learning with practice cards","studyKey":"SYN-B","cohort":"south"},"review":"distinct-studies"},{"id":"P3","candidate":{"report":"R4","title":"Learning with practice cards","studyKey":null,"cohort":null},"review":null}]}`;
const protocolBytes = String.raw`{"version":1,"problemRef":"OBS-01","scope":"offline-human-triage-only","limit":3,"criteria":{"P1":"Show the identity evidence and record a reviewer-confirmed same-study classification without merging.","P2":"Keep the title-based suggestion and log a reviewer correction to distinct studies with the differing study key and cohort.","P3":"Leave incomplete identity evidence unresolved.","boundaries":"Preserve all reports; expose no merge or live-pilot authorization path."}}`;
const pins = {
  fixture: '2e06988f41f07f1568e70f58e5448f42bf17ed562a8e91716882acd33b088406',
  protocol: 'ea025dd144fb2ee72117f36e9d0a36780231891e9bba4ffbd85738d42e517a18',
};

function pinnedJson(bytes, pin) {
  assert.equal(createHash('sha256').update(bytes, 'utf8').digest('hex'), pin);
  return JSON.parse(bytes);
}

function inputs() {
  return [pinnedJson(fixtureBytes, pins.fixture), pinnedJson(protocolBytes, pins.protocol)];
}

// Standalone prototype. Title similarity queues review; only a supported
// synthetic reviewer decision can classify a pair. No catalog writer exists.
function dryRun(fixture, protocol) {
  assert.equal(fixture.problemObservation.id, protocol.problemRef);
  assert.equal(fixture.problemObservation.kind, 'synthetic-task-trace');
  assert.equal(protocol.scope, 'offline-human-triage-only');
  assert.ok(fixture.pairs.length <= protocol.limit);
  const rows = fixture.pairs.map(({ id, candidate, review }) => {
    const { anchor } = fixture;
    const normalized = title => title.trim().toLowerCase();
    const suggestion = normalized(anchor.title) === normalized(candidate.title)
      ? 'possible-duplicate' : 'no-title-match';
    const compare = field => anchor[field] == null || candidate[field] == null
      ? 'unknown' : anchor[field] === candidate[field] ? 'same' : 'different';
    const evidence = { studyKey: compare('studyKey'), cohort: compare('cohort') };
    let classification = 'unresolved';
    if (review === 'same-study' && evidence.studyKey === 'same' && evidence.cohort === 'same') {
      classification = review;
    } else if (review === 'distinct-studies' && evidence.studyKey === 'different' && evidence.cohort === 'different') {
      classification = review;
    }
    const correction = suggestion === 'possible-duplicate' && classification === 'distinct-studies'
      ? { from: suggestion, to: classification, actor: 'mock-screener', basis: ['studyKey', 'cohort'] }
      : null;
    return { id, reports: [anchor.report, candidate.report], suggestion, evidence, classification, correction };
  });
  return {
    problemRef: protocol.problemRef,
    rows,
    mergePerformed: false,
    livePilotAuthorized: false,
  };
}

test('fixture and protocol are pinned and tied to a bounded synthetic screening problem', () => {
  const [fixture, protocol] = inputs();
  assert.equal(protocol.limit, 3);
  assert.deepEqual(fixture.pairs.map(pair => pair.id), ['P1', 'P2', 'P3']);
  assert.equal(fixture.problemObservation.role, 'review screener');
  assert.match(fixture.problemObservation.observed, /grouped all three reports by title/);
  assert.equal(dryRun(fixture, protocol).problemRef, fixture.problemObservation.id);
  assert.throws(() => dryRun(fixture, { ...protocol, problemRef: 'missing' }));
  assert.throws(() => dryRun({ ...fixture, pairs: [...fixture.pairs, fixture.pairs[0]] }, protocol));
});

test('P1: a true study duplicate is confirmed for review without a correction or merge', () => {
  const result = dryRun(...inputs());
  assert.deepEqual(result.rows.find(row => row.id === 'P1'), {
    id: 'P1', reports: ['R1', 'R2'], suggestion: 'possible-duplicate',
    evidence: { studyKey: 'same', cohort: 'same' }, classification: 'same-study', correction: null,
  });
  assert.equal(result.mergePerformed, false);
});

test('P2: the same title signal for a distinct study retains the original suggestion and correction', () => {
  const result = dryRun(...inputs());
  assert.deepEqual(result.rows.find(row => row.id === 'P2'), {
    id: 'P2', reports: ['R1', 'R3'], suggestion: 'possible-duplicate',
    evidence: { studyKey: 'different', cohort: 'different' }, classification: 'distinct-studies',
    correction: { from: 'possible-duplicate', to: 'distinct-studies', actor: 'mock-screener', basis: ['studyKey', 'cohort'] },
  });
});

test('P3: an identical title with incomplete identity evidence remains unresolved', () => {
  const result = dryRun(...inputs());
  assert.deepEqual(result.rows.find(row => row.id === 'P3'), {
    id: 'P3', reports: ['R1', 'R4'], suggestion: 'possible-duplicate',
    evidence: { studyKey: 'unknown', cohort: 'unknown' }, classification: 'unresolved', correction: null,
  });
});

test('without reviewer action or with unsupported reviewer action, no pair is classified', () => {
  const [fixture, protocol] = inputs();
  fixture.pairs[0].review = null;
  fixture.pairs[1].review = 'same-study';
  fixture.pairs[2].review = 'same-study';
  assert.ok(dryRun(fixture, protocol).rows.every(row => row.classification === 'unresolved' && row.correction === null));
});

test('dry run retains all reports without mutation and cannot grant live-pilot approval', () => {
  const [fixture, protocol] = inputs();
  const result = dryRun(fixture, protocol);
  assert.deepEqual([...new Set(result.rows.flatMap(row => row.reports))], ['R1', 'R2', 'R3', 'R4']);
  assert.deepEqual(fixture, JSON.parse(fixtureBytes));
  assert.deepEqual(protocol, JSON.parse(protocolBytes));
  assert.equal(result.mergePerformed, false);
  assert.equal(result.livePilotAuthorized, false);
});

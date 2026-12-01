import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  planChecks, replayExchange, compareInterpretations, computationalFindings, reviewPagePlan,
  documentOnly, revealMemo, readinessWorklist,
} from '../../../skills/research-manuscript-peer-review/scripts/check-frozen-review-objection-exchange-and-readiness-worklist.mjs';

const asset = readFileSync(new URL('../../../skills/research-manuscript-peer-review/assets/frozen-review-objection-exchange-and-readiness-worklist.md', import.meta.url), 'utf8');
const fixture = () => JSON.parse(/^```json\r?\n([\s\S]+?)\r?\n```$/mu.exec(asset)[1]);

// Existing frozen-version and placebo checks are exercised by check-objection-confidence-trace.test.mjs.
test('original: rank rival objections and allocate only the feasible new check', () => {
  const { grounds } = fixture();
  const ranked = planChecks(grounds, 1);
  assert.deepEqual(ranked.map(({ id, action, status }) => [id, action, status]), [
    ['confounding', 'defer', 'open'], ['measurement', 'propose-check', 'open'],
  ]);
  assert.equal(ranked[0].comparison, 'balanced-issuance');
  assert.match(ranked[0].answerIf, /independent of pre-issuance speed/u);
  assert.equal(ranked[1].comparison, 'blind-recount');
  assert.match(ranked[1].answerIf, /reproduces the total without duplicate tokens/u);
  assert.deepEqual(planChecks(grounds, 0).map(g => g.action), ['defer', 'defer']);
  assert.deepEqual(planChecks(grounds.map(g => ({ ...g, impact: 2 })), 1).map(g => g.id), ['measurement', 'confounding']);
});

test('original: retain the wrong cohort and link its correction without dropping the open request', () => {
  const { grounds, events } = fixture();
  const receipt = replayExchange(grounds, events);
  assert.deepEqual(receipt.trace.map(({ id, parent, status, ground }) => [id, parent, status, ground]), [
    ['reply-1', 'measurement', 'wrong-cohort', 'measurement'],
    ['question-2', 'reply-1', 'request-recorded', 'measurement'],
    ['reply-2', 'question-2', 'responsive', 'measurement'],
    ['question-3', 'reply-2', 'request-recorded', 'measurement'],
  ]);
  assert.equal(receipt.trace[0].evidence, 'artifact:mixed-tally');
  assert.equal(receipt.trace[2].evidence, 'artifact:weekday-recount');
  assert.deepEqual(receipt.openRequests, [{ id: 'question-3', ground: 'measurement', comparison: 'row-reconciliation',
    request: 'Supply the mapping from recounted weekday rows to the manuscript aggregate.' }]);
  const wrongCorrection = events.map(e => e.id === 'reply-2' ? { ...e, cohort: 'weekend' } : e);
  assert.deepEqual(replayExchange(grounds, wrongCorrection).openRequests.map(e => e.id), ['question-2', 'question-3']);
  events[2].ground = 'confounding';
  assert.throws(() => replayExchange(grounds, events), /correct its follow-up/u);
});

test('consolidated: a single reply to one of two grounds leaves the other unanswered', () => {
  const { grounds, events } = fixture();
  const singleReply = { ...events[2], kind: 'answer', parent: 'measurement' };
  const receipt = replayExchange(grounds, [singleReply]);
  assert.equal(receipt.trace.length, 1);
  assert.deepEqual(receipt.dispositions, [
    { id: 'measurement', status: 'responsive', missingComparison: null },
    { id: 'confounding', status: 'unanswered', missingComparison: 'balanced-issuance' },
  ]);
  assert.equal(receipt.verdict, 'conditional');
});

test('original: ordered initial disagreement changes on a source check but dissent survives a justified pause', () => {
  const { draft, interpretations, evidenceLimit } = fixture();
  const record = compareInterpretations(draft, interpretations, evidenceLimit);
  assert.deepEqual(record.trace.slice(0, 2).map(({ kind, id, view }) => [kind, id, view]), [
    ['initial', 'reader-a', 'causal'], ['initial', 'reader-b', 'reject-comparison'],
  ]);
  assert.deepEqual(record.trace[2], { ...interpretations[2], before: 'causal', excerpt: draft[2], changed: true });
  assert.deepEqual(record.final, { 'reader-a': 'association-only', 'reader-b': 'reject-comparison' });
  assert.equal(record.dissent, true);
  assert.equal(record.stop.status, 'paused-with-dissent');
  assert.match(record.stop.reason, /No weekday assignment log/u);
  assert.match(record.stop.resumeWith, /timestamped assignments and pre-issuance speeds/u);
  assert.equal(compareInterpretations(draft, interpretations).stop.status, 'review-open');
  assert.throws(() => compareInterpretations(draft, [interpretations[0], interpretations[2], interpretations[1]]), /follow initial views/u);
});

test('original: an omitted seed accompanies a separate missing uncertainty and anonymity finding', () => {
  const { draft, ml } = fixture();
  draft[3] = 'P4 Component evidence: ablation results reported.';
  draft[4] = 'P5 Resources: two toy counters.';
  const findings = computationalFindings(draft, { ...ml, ablation: 'reported', compute: 'reported' });
  assert.deepEqual(findings, [
    { id: 'omitted-seed', at: 2, missing: [47] }, { id: 'missing-uncertainty', at: 2 }, { id: 'identifying-link', at: 6 },
  ]);
  assert.match(draft[findings[2].at - 1], /fable-amber-author/u);
  assert.deepEqual(computationalFindings(draft, { ...ml, blind: false, ablation: 'reported', compute: 'reported' }), findings.slice(0, 2));
});

test('consolidated: seed, ablation, compute and identifying link are separately located', () => {
  const { draft, ml } = fixture();
  draft[1] = 'P2 Runs: seeds 11 and 23 are reported, with their observed range.';
  assert.deepEqual(computationalFindings(draft, { ...ml, reportedUncertainty: true }), [
    { id: 'omitted-seed', at: 2, missing: [47] }, { id: 'missing-ablation', at: 4 },
    { id: 'unknown-compute', at: 5 }, { id: 'identifying-link', at: 6 },
  ]);
});

test('original: two architectural questions under six pages; unrelated throughput gets no evaluation space', () => {
  const { plan, latency, unrelatedTrial } = fixture();
  const review = reviewPagePlan({ ...plan, trials: [latency, unrelatedTrial] });
  assert.equal(review.cap, review.reserved + review.available + review.decisions.reduce((n, q) => n + q.pages, 0));
  assert.equal(review.cap, 6);
  assert.deepEqual(review.decisions.map(({ id, pages, findings }) => [id, pages, findings]), [
    ['batching', 1, []], ['queue-scalability', 0, ['unsupported-comparison']],
  ]);
  assert.equal(review.decisions[1].required.comparison, 'queue-vs-single-worker-throughput-curve');
});

test('consolidated: changed workload and unsupported scaling are bound to the required comparison', () => {
  const { plan, latency, changedWorkloadTrial } = fixture();
  const review = reviewPagePlan({ ...plan, trials: [latency, changedWorkloadTrial] });
  assert.equal(review.cap, 6);
  assert.deepEqual(review.decisions[1], { id: 'queue-scalability', pages: 0, rejectedWorkloads: ['weekend-mini'],
    findings: ['changed-workload', 'unsupported-comparison'],
    required: { comparison: 'queue-vs-single-worker-throughput-curve', workload: 'weekday-standard' } });
  const matched = { ...changedWorkloadTrial, workload: 'weekday-standard' };
  assert.equal(reviewPagePlan({ ...plan, trials: [latency, matched] }).decisions[1].pages, 1);
});

test('original: reader receives only the draft and logs the missing answer before memo reveal', () => {
  const { draft, readerPrompt, memo } = fixture();
  const before = documentOnly(draft, readerPrompt);
  assert.deepEqual(before, { phase: 'draft-only', status: 'missing-answer', at: 1, excerpt: draft[0], answerAt: null,
    question: 'Which teams form the comparison group?' });
  const after = revealMemo(before, memo);
  assert.equal(after.memo, 'author-note-a');
  assert.match(after.memoAnswer, /weekday teams using plain trays/u);
  assert.equal(before.phase, 'draft-only');
});

test('consolidated: the memo supplies the missing comparison group but does not rewrite the P1 reader log', () => {
  const { draft, readerPrompt, memo } = fixture();
  const before = documentOnly(draft, readerPrompt);
  assert.equal(before.at, 1);
  assert.equal(before.status, 'missing-answer');
  assert.equal(revealMemo(before, memo).draftStatus, 'missing-answer');
  assert.equal(documentOnly([...draft, `${readerPrompt.label} ${memo.answer}`], readerPrompt).answerAt, draft.length + 1);
  assert.throws(() => revealMemo(null, memo), /prior draft-only observation/u);
});

test('original: missing limitations, visible placeholder and stale claim require different actions', () => {
  const record = fixture();
  assert.deepEqual(readinessWorklist(record), [
    { issue: 'missing-limitations', at: 3, disposition: 'add-section' },
    { issue: 'visible-placeholder', at: 5, disposition: 'resolve-text' },
    { issue: 'stale-judgment', at: 7, assessed: 'v0', disposition: 'reassess-current-claim' },
  ]);
});

test('consolidated: three located findings stay independent as each defect is repaired', () => {
  const record = fixture();
  const all = readinessWorklist(record);
  assert.equal(all.length, 3);
  assert.equal(new Set(all.map(issue => issue.disposition)).size, 3);
  assert.deepEqual(all.map(issue => record.draft[issue.at - 1].slice(0, 2)), ['P3', 'P5', 'P7']);
  const limitations = [...record.draft, 'P8 Limitations: one room only.'];
  assert.deepEqual(readinessWorklist({ ...record, draft: limitations,
    sections: [...record.sections, { id: 'limitations', at: 8 }] }), all.slice(1));
  const resources = record.draft.map((line, i) => i === 4 ? 'P5 Resources: 2 toy counters.' : line);
  assert.deepEqual(readinessWorklist({ ...record, draft: resources }), [all[0], all[2]]);
  assert.deepEqual(readinessWorklist({ ...record, claim: { ...record.claim, revision: record.revision } }), all.slice(0, 2));
});

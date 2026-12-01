import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadSyntheticPilot, traceSyntheticPilot } from '../../../skills/research-qualitative-analysis/scripts/check-consented-pilot-interview-handoff.mjs';

const script = fileURLToPath(new URL('../../../skills/research-qualitative-analysis/scripts/check-consented-pilot-interview-handoff.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

function receipt() {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('original acceptance: screener and prior, scoped consent resolve the exact revised guide and quote', () => {
  const { status, caseId, revision, fixtureSha256, previousGuide, revisedGuide, eligibility, evidence } = receipt();
  assert.equal(status, 'declared-links-checked');
  assert.equal(caseId, 'synthetic-library-kit-pickup');
  assert.equal(revision, 'pilot-handoff-v1');
  assert.equal(fixtureSha256, '4a52cabf8127d0f38c5f99b958a1bd6a2e640ce8ee161f1e63adf520c01ab24a');
  assert.deepEqual(previousGuide, {
    revision: 'pickup-guide-v1', previous: null, promptId: 'Q1', prompt: 'Was the printed cue helpful?',
  });
  assert.deepEqual(revisedGuide, {
    revision: 'pickup-guide-v2', previous: 'pickup-guide-v1', promptId: 'Q1',
    prompt: 'What did you rely on to find the pickup shelf?',
    reason: 'Desk rehearsal showed the old wording assumed the visitor had used the printed cue.',
  });
  assert.deepEqual(eligibility, [
    { interviewId: 'INT-01', case: 'P01', screenerRevision: 'pickup-screener-v1', screenRef: 'SCREEN-01',
      stratum: 'unaided', screenPass: true, consentRef: 'CONSENT-01', status: 'eligible', reason: null },
    { interviewId: 'INT-02', case: 'P02', screenerRevision: 'pickup-screener-v1', screenRef: 'SCREEN-02',
      stratum: 'companion-guided', screenPass: true, consentRef: 'CONSENT-02', status: 'eligible', reason: null },
    { interviewId: 'INT-03', case: 'P03', screenerRevision: 'pickup-screener-v1', screenRef: 'SCREEN-03',
      stratum: 'unaided', screenPass: true, consentRef: null, status: 'ineligible', reason: 'missing-consent' },
  ]);
  assert.deepEqual(evidence, [
    { quoteId: 'QUOTE-01', interviewId: 'INT-01', guideRevision: 'pickup-guide-v2', promptId: 'Q1',
      consent: { id: 'CONSENT-01', status: 'granted', scope: ['pilot-interview', 'quote-in-pilot-memo'], step: 1 },
      interviewStep: 2, locator: 'INT-01-transcript-v1:L2', quote: 'I followed the arrow on the printed card to the shelf.' },
    { quoteId: 'QUOTE-02', interviewId: 'INT-02', guideRevision: 'pickup-guide-v2', promptId: 'Q1',
      consent: { id: 'CONSENT-02', status: 'granted', scope: ['pilot-interview', 'quote-in-pilot-memo'], step: 1 },
      interviewStep: 2, locator: 'INT-02-transcript-v1:L2', quote: 'My companion showed me the shelf. I did not look at the card.' },
  ]);
});

test('consolidated acceptance: the memo retains the located negative case and qualifies the decision', () => {
  const { memo, decision } = receipt();
  assert.deepEqual(memo, {
    revision: 'pickup-reflexive-memo-v1', approach: 'reflexive-thematic-analysis',
    position: 'As a desk worker who designed the cue, I initially expected printed directions to explain how visitors found the shelf.',
    initialReading: 'The printed cue guides first-time pickups.', supportRef: 'QUOTE-01',
    negativeCase: { id: 'NEG-01', quoteRef: 'QUOTE-02',
      implication: 'A visitor with a knowledgeable companion found the shelf without using the cue; the cue was not necessary in that case.' },
    revisedReading: 'The cue was one reported source of direction in the unaided case; companion guidance was an alternative in the contrasting case.',
  });
  assert.deepEqual(decision, {
    id: 'DECISION-01', memoRevision: 'pickup-reflexive-memo-v1', negativeCaseRef: 'NEG-01',
    status: 'proposed-for-retest', scope: 'unaided first-time kit pickups at this library',
    action: 'Test the printed cue with a new set of unaided first-time visitors before deciding whether to change the pickup instructions.',
    limitation: 'Two purposively selected accounts do not establish a causal effect or justify rollout.',
  });
});

for (const [label, change, error] of [
  ['missing consent cannot carry a transcript', p => p.transcripts.push({ revision: 'INT-03-transcript-v1', interviewRef: 'INT-03', lines: [] }),
    'INT-03: a transcript must be present only for eligible evidence (missing-consent).'],
  ['removing granted consent blocks earlier evidence', p => p.consents.shift(),
    'INT-01: a transcript must be present only for eligible evidence (missing-consent).'],
  ['failed screening blocks a consented candidate', p => { p.screener.records[0].firstPickup = false; },
    'INT-01: a transcript must be present only for eligible evidence (fails-screener).'],
  ['borrowed consent is invalid', p => { p.interviews[0].consentRef = 'CONSENT-02'; },
    'INT-01: a transcript must be present only for eligible evidence (invalid-consent).'],
  ['after-the-fact consent is invalid', p => { p.consents[0].step = 3; },
    'INT-01: a transcript must be present only for eligible evidence (invalid-consent).'],
  ['consent must cover quoting', p => p.consents[0].scope.pop(),
    'INT-01: a transcript must be present only for eligible evidence (invalid-consent).'],
  ['consent for the superseded guide is invalid', p => { p.consents[0].guideRevision = 'pickup-guide-v1'; },
    'INT-01: a transcript must be present only for eligible evidence (invalid-consent).'],
  ['unlinked guide revision fails', p => { p.guides[1].previous = 'unlinked-v1'; },
    'Guide revision link, prompt change, or rationale is missing.'],
  ['mismatched transcript prompt fails', p => { p.transcripts[0].lines[0] = 'Q1: Was the printed cue helpful?'; },
    'QUOTE-01: wrong guide revision or prompt.'],
  ['mislocated quote fails', p => { p.quotes[0].line = 3; }, 'QUOTE-01: quote differs from its exact transcript line.'],
  ['paraphrased quote fails', p => { p.quotes[0].text = 'The printed card helped.'; }, 'QUOTE-01: quote differs from its exact transcript line.'],
  ['dropping the counterexample fails', p => { delete p.memo.negativeCase; }, 'Memo must retain the support and the distinct eligible negative case.'],
  ['reusing support as a negative case fails', p => { p.memo.negativeCase.quoteRef = 'QUOTE-01'; },
    'Memo must retain the support and the distinct eligible negative case.'],
  ['a stale memo link fails', p => { p.decision.memoRevision = 'pickup-reflexive-memo-v0'; },
    'Decision must link the memo and negative case and remain qualified and proposed.'],
  ['promoting a retest to rollout fails', p => { p.decision.status = 'approved-for-rollout'; },
    'Decision must link the memo and negative case and remain qualified and proposed.'],
  ['removing the decision limitation fails', p => { p.decision.limitation = ''; },
    'Decision must link the memo and negative case and remain qualified and proposed.'],
]) {
  test(label, () => {
    const pilot = loadSyntheticPilot();
    change(pilot);
    assert.throws(() => traceSyntheticPilot(pilot), { message: error });
  });
}

test('CLI rejects additional data inputs', () => {
  const result = run('-');
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), 'Usage: check-consented-pilot-interview-handoff.mjs (no inputs)');
});

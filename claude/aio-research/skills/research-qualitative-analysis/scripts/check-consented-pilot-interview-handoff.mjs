import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const fixture = new URL('../assets/consented-pilot-interview-handoff.md', import.meta.url);
const fixtureSha256 = '4a52cabf8127d0f38c5f99b958a1bd6a2e640ce8ee161f1e63adf520c01ab24a';
const maxBytes = 16 * 1024;
const text = value => typeof value === 'string' && value.trim() !== '';
function requireLink(ok, message) {
  if (!ok) throw new Error(message);
}

export function loadSyntheticPilot() {
  requireLink(statSync(fixture).size <= maxBytes, 'Synthetic fixture exceeds 16 KiB.');
  const bytes = readFileSync(fixture);
  requireLink(bytes.length <= maxBytes, 'Synthetic fixture exceeds 16 KiB.');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n');
  const blocks = [...source.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  requireLink(blocks.length === 1, 'Expected one bundled synthetic JSON block.');
  const payload = blocks[0][1];
  const digest = createHash('sha256').update(payload, 'utf8').digest('hex');
  requireLink(digest === fixtureSha256, 'Synthetic fixture digest mismatch.');
  return JSON.parse(payload);
}

function index(records, key) {
  const byKey = new Map();
  for (const row of records) {
    const value = row[key];
    requireLink(text(value) && !byKey.has(value), `Missing or duplicate ${key}.`);
    byKey.set(value, row);
  }
  return byKey;
}

// Exercise the links in this synthetic case only; not a validator for fieldwork data.
export function traceSyntheticPilot(pilot) {
  const { caseId, revision, screener, guides, consents, interviews, transcripts, quotes, memo, decision } = pilot;
  requireLink(caseId === 'synthetic-library-kit-pickup' && revision === 'pilot-handoff-v1', 'Expected the bundled synthetic pilot case and revision.');
  index(guides, 'revision');
  const [previous, guide] = guides;
  requireLink(guides.length === 2 && previous.previous === null && guide.previous === previous.revision &&
    guide.promptId === previous.promptId && guide.prompt !== previous.prompt && text(guide.reason), 'Guide revision link, prompt change, or rationale is missing.');
  const screens = index(screener.records, 'id');
  const consentById = index(consents, 'id');
  const interviewById = index(interviews, 'id');
  const eligibility = interviews.map(interview => {
    const screen = screens.get(interview.screenRef);
    requireLink(screen && screen.case === interview.case, 'Screener record does not match the interview case.');
    const consent = consentById.get(interview.consentRef);
    const screenPass = screen.firstPickup === true && screener.eligibleStrata.includes(screen.stratum);
    const reason = !screenPass ? 'fails-screener' : !consent ? 'missing-consent' :
      consent.case !== interview.case || consent.guideRevision !== interview.guideRevision ||
      consent.status !== 'granted' || !Number.isSafeInteger(consent.step) || !Number.isSafeInteger(interview.step) ||
      consent.step < 1 || consent.step >= interview.step ||
      !Array.isArray(consent.scope) || !['pilot-interview', 'quote-in-pilot-memo'].every(scope => consent.scope.includes(scope)) ? 'invalid-consent' : null;
    return { interviewId: interview.id, case: interview.case, screenerRevision: screener.revision,
      screenRef: screen.id, stratum: screen.stratum, screenPass, consentRef: consent?.id ?? null,
      status: reason ? 'ineligible' : 'eligible', reason };
  });
  const eligibilityById = index(eligibility, 'interviewId');
  const transcriptByRev = index(transcripts, 'revision');
  index(transcripts, 'interviewRef');
  index(quotes, 'id');
  for (const row of eligibility) {
    requireLink(transcripts.some(transcript => transcript.interviewRef === row.interviewId) === (row.status === 'eligible'),
      `${row.interviewId}: a transcript must be present only for eligible evidence (${row.reason ?? 'eligible'}).`);
  }
  for (const transcript of transcripts) {
    requireLink(interviewById.has(transcript.interviewRef), 'Transcript has no matching interview.');
  }
  const evidence = quotes.map(quote => {
    const transcript = transcriptByRev.get(quote.transcriptRevision);
    const interview = interviewById.get(transcript?.interviewRef);
    const row = eligibilityById.get(interview?.id);
    requireLink(row?.status === 'eligible', `${quote.id}: quote does not resolve to eligible evidence.`);
    requireLink(interview.guideRevision === guide.revision && interview.promptId === guide.promptId &&
      transcript.lines[0] === `${guide.promptId}: ${guide.prompt}`, `${quote.id}: wrong guide revision or prompt.`);
    requireLink(Number.isSafeInteger(quote.line) && quote.line > 1 && text(quote.text) &&
      transcript.lines[quote.line - 1] === quote.text, `${quote.id}: quote differs from its exact transcript line.`);
    const consent = consentById.get(interview.consentRef);
    return { quoteId: quote.id, interviewId: interview.id, guideRevision: guide.revision, promptId: guide.promptId,
      consent: { id: consent.id, status: consent.status, scope: consent.scope, step: consent.step }, interviewStep: interview.step,
      locator: `${transcript.revision}:L${quote.line}`, quote: quote.text };
  });

  const evidenceById = index(evidence, 'quoteId');
  const support = evidenceById.get(memo.supportRef);
  const negative = evidenceById.get(memo.negativeCase?.quoteRef);
  requireLink(support && eligibilityById.get(support.interviewId).stratum === 'unaided' &&
    negative && eligibilityById.get(negative.interviewId).stratum === 'companion-guided' &&
    text(memo.negativeCase.id) && text(memo.negativeCase.implication), 'Memo must retain the support and the distinct eligible negative case.');
  requireLink(memo.approach === 'reflexive-thematic-analysis' && text(memo.revision) && text(memo.position) &&
    text(memo.initialReading) && text(memo.revisedReading) && memo.initialReading !== memo.revisedReading, 'Memo must state positionality and a revised interpretation.');
  requireLink(decision.memoRevision === memo.revision && decision.negativeCaseRef === memo.negativeCase.id &&
    decision.status === 'proposed-for-retest' && [decision.scope, decision.action, decision.limitation].every(text),
  'Decision must link the memo and negative case and remain qualified and proposed.');
  return { status: 'declared-links-checked', caseId, revision, fixtureSha256, previousGuide: previous, revisedGuide: guide,
    eligibility, evidence, memo, decision };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireLink(process.argv.length === 2, 'Usage: check-consented-pilot-interview-handoff.mjs (no inputs)');
    console.log(JSON.stringify(traceSyntheticPilot(loadSyntheticPilot()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

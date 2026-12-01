import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { replayAgreementRevisionSharingHold } from './check-agreement-revision-sharing-hold.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw new Error(message); };

// This grammar recognizes fictional classroom canaries only. It is not a PHI detector.
function scan(text) {
  if (typeof text !== 'string' || text.length > 4096) fail('Invalid synthetic text');
  const counts = { clinical: 0, direct: 0, indirect: 0 };
  for (const match of text.matchAll(/(?<![A-Za-z0-9_-])DEMO-(CLINICAL|DIRECT|INDIRECT):[A-Z0-9]{4,12}(?![A-Za-z0-9_-])/g)) {
    counts[match[1].toLowerCase()]++;
  }
  return counts;
}
const total = counts => Object.values(counts).reduce((sum, count) => sum + count, 0);

export function evaluateTextBoundary(samples) {
  const byDirection = {};
  for (const direction of ['request', 'response']) {
    const metrics = { falseBlocks: 0, missedBlocks: 0, matchedBlocks: 0, matchedAllows: 0, outcomes: [] };
    const cases = samples.filter(sample => sample.direction === direction);
    if (!cases.length) fail('Missing synthetic boundary direction');
    for (const { text, expected } of cases) {
      if (expected !== 'block' && expected !== 'allow') fail('Invalid synthetic expectation');
      const decision = total(scan(text)) ? 'block' : 'allow';
      const metric = decision === 'block'
        ? (expected === 'block' ? 'matchedBlocks' : 'falseBlocks')
        : (expected === 'block' ? 'missedBlocks' : 'matchedAllows');
      metrics[metric]++;
      metrics.outcomes.push({ expected, decision });
    }
    byDirection[direction] = metrics;
  }
  if (byDirection.request.outcomes.length + byDirection.response.outcomes.length !== samples.length) {
    fail('Invalid synthetic boundary direction');
  }
  return { evidenceScope: 'local-synthetic-text-boundary-only', byDirection };
}

// Candidate identity binds the exact bytes, not a supplied version label or a re-serialization.
export function reviewResidualCandidate(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > 16384) fail('Invalid synthetic candidate');
  const snapshot = Buffer.from(bytes);
  let candidate;
  try { candidate = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(snapshot)); }
  catch { fail('Invalid synthetic candidate encoding'); }
  if (!candidate || Object.keys(candidate).length !== 2 || !Object.hasOwn(candidate, 'body') ||
      !Array.isArray(candidate.attachmentMetadata) || candidate.attachmentMetadata.length > 16) {
    fail('Invalid synthetic candidate shape');
  }
  // Fixed canonical JSON for this fixture avoids silent duplicate-key overrides.
  if (!Buffer.from(JSON.stringify({ body: candidate.body, attachmentMetadata: candidate.attachmentMetadata })).equals(snapshot)) {
    fail('Invalid synthetic candidate encoding');
  }
  const findings = [
    { location: 'body', counts: scan(candidate.body) },
    ...candidate.attachmentMetadata.map((text, index) => ({ location: 'attachment-metadata', index, counts: scan(text) })),
  ];
  const candidateSha256 = sha256(snapshot);
  return { findings, residualCount: findings.reduce((sum, finding) => sum + total(finding.counts), 0),
    release: { status: 'hold', reason: 'steward-review-of-exact-candidate-required', candidateSha256 } };
}

export function reviewProcessorChange({ priorScope, proposal }) {
  const validRetention = days => Number.isSafeInteger(days) && days > 0;
  if (!validRetention(priorScope.retentionDays) || !validRetention(proposal.retentionDays) ||
      proposal.retentionDays === priorScope.retentionDays || proposal.baseRevision !== priorScope.revision) {
    fail('Expected a retention change against the recorded scope');
  }
  return { priorScope: structuredClone(priorScope), proposedRetentionDays: proposal.retentionDays,
    scopeUpdated: false, newTransfers: { status: 'hold', reason: 'steward-review-pending' } };
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function reviewStoragePlan({ rule, checkedOn, locations }) {
  if (!isDate(rule.effectiveOn) || !isDate(checkedOn) || !Number.isSafeInteger(rule.maxRetentionDays) ||
      rule.maxRetentionDays < 1 || !['no-onward-transfer', 'review-before-onward-transfer'].includes(rule.transferRestriction) ||
      locations.length !== 2 || new Set(locations.map(row => row.id)).size !== 2) {
    fail('Invalid fictional storage plan');
  }
  return {
    rule: { id: rule.id, revision: rule.revision, effectiveOn: rule.effectiveOn }, checkedOn,
    locations: locations.map(location => {
      const applies = checkedOn >= rule.effectiveOn && location.jurisdiction === rule.jurisdiction;
      return {
        id: location.id,
        applicability: applies ? 'applies-under-supplied-rule' : 'uncertain',
        retentionMaxDays: applies ? rule.maxRetentionDays : null,
        transferRestriction: applies ? rule.transferRestriction : 'unresolved',
        status: applies ? 'restrictions-recorded-not-authorization' : 'hold',
        nextReview: applies ? null : 'qualified-review-required',
      };
    }),
  };
}

export function reviewWebScope({ policy, proposedPaths, schedule }) {
  const localPath = path => typeof path === 'string' && /^\/classroom\/[a-z][a-z0-9-]*(?![\s\S])/.test(path);
  if (!policy.reference || !Number.isSafeInteger(policy.maxPerMinute) || policy.maxPerMinute < 1 ||
      !policy.allowedPaths.every(localPath) || !proposedPaths.every(localPath) || !policy.minimization.length ||
      !schedule.every(item => Number.isSafeInteger(item.atSecond) && item.atSecond >= 0 && proposedPaths.includes(item.path))) {
    fail('Invalid fictional scope plan');
  }
  const allowed = new Set(policy.allowedPaths);
  const scope = proposedPaths.map(path => ({ path, decision: allowed.has(path) ? 'in-fixture-scope' : 'block' }));
  const times = schedule.map(item => item.atSecond).sort((a, b) => a - b);
  let left = 0;
  let peakPerMinute = 0;
  for (let right = 0; right < times.length; right++) {
    while (times[right] - times[left] >= 60) left++;
    peakPerMinute = Math.max(peakPerMinute, right - left + 1);
  }
  const blockers = [];
  if (schedule.some(item => !allowed.has(item.path))) blockers.push('path-outside-fixture-scope');
  if (peakPerMinute > policy.maxPerMinute) blockers.push('rate-limit-exceeded');
  return { policyReference: policy.reference, scope, minimization: [...policy.minimization],
    maxPerMinute: policy.maxPerMinute, peakPerMinute, blockers,
    status: blockers.length ? 'rejected' : 'in-fixture-scope-not-authorization', outboundRequests: 0 };
}

export function reviewAgreementAnnotations(baselineBytes, annotations) {
  const { agreementId, fixtureSha256, revisionReview } = replayAgreementRevisionSharingHold(baselineBytes);
  const { prior, revised } = revisionReview.sharingChange;
  const seen = new Set();
  const positions = annotations.map(({ id, revision, clauseId, spanText, stance }) => {
    const start = typeof spanText === 'string' && spanText.length ? prior.text.indexOf(spanText) : -1;
    if (!id || seen.has(id) || revision !== prior.revision || clauseId !== prior.id || start < 0 ||
        prior.text.indexOf(spanText, start + 1) !== -1 || !['support', 'dissent'].includes(stance)) {
      fail('Invalid annotation on prior fictional clause');
    }
    seen.add(id);
    return { id, stance, status: 'stale', span: { revision, clauseId, start, end: start + spanText.length } };
  });
  const disputed = new Set(positions.map(item => item.stance)).size > 1;
  return { agreementId, fixtureSha256, sharingChange: { prior, revised }, priorReview: revisionReview.priorReview,
    annotations: positions,
    disagreement: disputed ? { status: 'open', reviewRevision: revised.revision } : null,
    transfer: revisionReview.transfer };
}

export function reviewVignettes(cases) {
  return cases.map(({ id, quote, framing, source, releaseScope, destination }) => {
    const blockers = [];
    if (!releaseScope.includes(destination)) blockers.push('release-scope-not-recorded');
    if (!source.exactQuotes.includes(quote)) blockers.push('quote-not-supported');
    if (!source.supportedFramings.includes(framing)) blockers.push('framing-not-supported');
    return { id, sourceRevision: source.revision, blockers, status: blockers.length ? 'hold' : 'fixture-checks-match-not-authorization' };
  });
}

// Decision model only: no adapter, transmission mechanism, or callable remote destination.
export function decideAdapterRoute({ boundary, classification, declaredScope }) {
  if (boundary === 'local-only') return 'local-only';
  if (boundary !== 'local-to-optional-remote' || classification !== 'public-demo' || declaredScope !== true) return 'deny';
  return 'in-fixture-scope';
}

export function reviewAdapterFlow(flow, probe) {
  const plannedDecision = decideAdapterRoute(flow);
  const checks = [
    { classification: 'restricted-notes', declaredScope: false },
    { classification: 'restricted-notes', declaredScope: true },
    { classification: 'public-demo', declaredScope: undefined },
  ];
  const sameFlow = probe && probe.revision === flow.revision && probe.boundary === flow.boundary;
  const observed = sameFlow ? checks.map(check => ({ ...check, decision: decideAdapterRoute({ boundary: flow.boundary, ...check }) })) : [];
  const evidenced = flow.boundary === 'local-to-optional-remote' && observed.length > 0 && observed.every(check => check.decision === 'deny');
  return { revision: flow.revision, crossing: flow.boundary, plannedDecision, requiredCheck: 'inert-deny-by-default',
    mitigation: evidenced ? 'evidenced-in-fixture-only' : 'open', observed, transferPerformed: false };
}

export function extractFixture(markdown) {
  const blocks = [...markdown.replace(/\r\n/g, '\n').matchAll(/^```json\n([\s\S]+?)^```$/gm)];
  if (blocks.length !== 1) fail('Expected one bundled fictional fixture');
  return Buffer.from(blocks[0][1], 'utf8');
}

export function reviewPacket(fixtureBytes, baselineBytes) {
  let fixture;
  const snapshot = Buffer.from(fixtureBytes);
  try { fixture = JSON.parse(snapshot.toString('utf8')); }
  catch { fail('Invalid packet fixture'); }
  if (fixture.version !== 1) fail('Unsupported packet fixture version');
  return {
    fixtureSha256: sha256(snapshot),
    boundary: evaluateTextBoundary(fixture.boundary),
    remediation: reviewResidualCandidate(Buffer.from(fixture.candidateJson, 'utf8')),
    processor: reviewProcessorChange(fixture.processor),
    storage: reviewStoragePlan(fixture.storage),
    web: reviewWebScope(fixture.web),
    agreement: reviewAgreementAnnotations(baselineBytes, fixture.annotations),
    vignettes: reviewVignettes(fixture.vignettes),
    adapter: {
      precheck: reviewAdapterFlow(fixture.adapter),
      checked: reviewAdapterFlow(fixture.adapter, { revision: fixture.adapter.revision, boundary: fixture.adapter.boundary }),
    },
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.length !== 2) fail('This command only reads the bundled fixtures');
    const read = name => extractFixture(readFileSync(new URL(`../assets/${name}.md`, import.meta.url), 'utf8'));
    process.stdout.write(`${JSON.stringify(reviewPacket(read('offline-governance-preflights'),
      read('agreement-revision-sharing-hold')), null, 2)}\n`);
  } catch {
    process.stderr.write('Unable to replay the bundled fictional governance fixtures.\n');
    process.exitCode = 2;
  }
}

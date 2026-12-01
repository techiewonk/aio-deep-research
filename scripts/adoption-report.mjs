import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { validateCandidate } from './verify-public-release.mjs';
const repoApi = 'https://api.github.com/repos/techiewonk/aio-deep-research';
const day = 86_400_000;

export function technicalStatus(receipt, approved, now = Date.now()) {
  if (receipt?.discovery?.status === 'fail') return 'hold: public release discovery failed';
  try {
    validateCandidate(approved);
  } catch {
    return 'hold: invalid release identity';
  }
  if (receipt?.schemaVersion !== 1 || receipt.version !== approved.version || receipt.tag !== `v${approved.version}` || receipt.commit !== approved.commit || receipt.sha256 !== approved.sha256 || !Number.isFinite(Date.parse(receipt.checkedAt))) return 'hold: invalid or mismatched release receipt';
  const age = now - Date.parse(receipt.checkedAt);
  if (age < 0 || age > 7 * day) return 'hold: refresh the release receipt';
  for (const source of ['github', 'npm']) {
    const result = receipt.paths?.[source];
    if (result?.status !== 'pass') return `hold: ${source} verification ${result?.status === 'fail' ? 'failed' : 'not checked'}`;
    if (!['run.json', 'results.json', 'table.csv', 'plot.svg', 'claim.json'].every(name => /^[a-f0-9]{64}$/u.test(result.artifactDigests?.[name] ?? ''))) return `hold: missing ${source} demo evidence`;
  }
  return 'pass';
}

export function makeDraft(receipt, approved, now) {
  const status = technicalStatus(receipt, approved, now);
  const heading = ['# Draft launch kit', '', '**Internal draft. Do not post without maintainer approval and a completed opt-in beta.**', '', `Technical gates: ${status}.`];
  if (status !== 'pass') return [...heading, '', 'No install links are included. Fix or recheck the release before drafting public copy.', ''].join('\n');
  const version = approved.version;
  return [...heading, '', `- Version: \`v${version}\``, `- Commit: \`${approved.commit}\``, `- Archive SHA-256: \`${approved.sha256}\``, `- Consumer verification: ${receipt.checkedAt} (${receipt.platform}, ${receipt.node})`, '', '## Draft README or release intro', '', 'Give a reviewer a result they can check. Run the synthetic paired experiment, trace the claim to its evidence, and check that modifying the disposable table causes verification to fail. Requires Node 22+. This demonstrates deterministic replay, not scientific validity.', '', `- [GitHub release and checksum](https://github.com/techiewonk/aio-deep-research/releases/tag/v${version})`, `- [Pinned npm version](https://www.npmjs.com/package/aio-deep-research/v/${version})`, `- [Versioned walkthrough](https://github.com/techiewonk/aio-deep-research/blob/${approved.commit}/examples/synthetic-experiment/README.md)`, '', '## Draft opt-in beta invite', '', 'I maintain aio-deep-research and am testing a short research handoff exercise. If you are interested, try the versioned walkthrough and tell me where you had to pause or guess. No account or research data is needed. Please redact error reports.', '', '## Before posting', '', '- [ ] Independent tester rechecks the delivery paths.', '- [ ] Beta thresholds pass, including a reviewer tracing the claim and observing tamper rejection.', '- [ ] Maintainer confirms support capacity, venue rules, ownership disclosure and approval.', ''].join('\n');
}

function validateTally(tally) {
  if (!tally) return;
  const required = ['starters', 'unaidedSuccesses', 'medianMinutes', 'reviewerPassed', 'blockers', 'publicFirstRuns', 'actionableObservations', 'repeatUses', 'maintainerHours'];
  assert(Object.keys(tally).every(key => required.includes(key)) && required.every(key => Object.hasOwn(tally, key)), 'Expected only the documented aggregate tally fields');
  for (const key of ['starters', 'unaidedSuccesses', 'blockers', 'publicFirstRuns', 'actionableObservations', 'repeatUses']) assert(tally[key] === null || (Number.isSafeInteger(tally[key]) && tally[key] >= 0), `Invalid ${key}`);
  for (const key of ['medianMinutes', 'maintainerHours']) assert(tally[key] === null || (Number.isFinite(tally[key]) && tally[key] >= 0), `Invalid ${key}`);
  assert(tally.reviewerPassed === null || typeof tally.reviewerPassed === 'boolean', 'Invalid reviewer result');
  assert(tally.starters === null || tally.unaidedSuccesses === null || tally.unaidedSuccesses <= tally.starters, 'Successes exceed starters');
}

export function recommendation(receipt, approved, tally, now) {
  validateTally(tally);
  const status = technicalStatus(receipt, approved, now);
  if (status !== 'pass') return status;
  if (tally?.blockers > 0) return 'hold: unresolved onboarding blockers';
  if (tally?.maintainerHours > 4) return 'hold: review support capacity before more outreach';
  if (!tally || ['starters', 'unaidedSuccesses', 'medianMinutes', 'reviewerPassed', 'blockers'].some(key => tally[key] === null)) return 'insufficient evidence: opted-in beta gate not established';
  if (tally.starters < 3 || tally.unaidedSuccesses < 3 || tally.medianMinutes > 5 || !tally.reviewerPassed) return 'hold: beta thresholds not met';
  if (tally.maintainerHours === null) return 'insufficient evidence: support capacity not measured';
  return 'ready for maintainer review: technical and beta gates passed; no permission to post implied';
}

function show(value) {
  return Number.isFinite(value) && value >= 0 ? String(value) : 'unknown';
}

export function makeDigest(receipt, approved, metrics, tally = null, now) {
  const decision = recommendation(receipt, approved, tally, now);
  const date = metrics?.observedAt && /^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$/u.test(metrics.observedAt) ? metrics.observedAt : 'unknown';
  return ['# Adoption weekly digest', '', `Public counters observed: ${date}.`, '', '| Measure | Value |', '|---|---:|',
    `| GitHub stars (snapshot) | ${show(metrics?.stars)} |`,
    `| npm downloads (7 complete UTC days) | ${show(metrics?.npmDownloads)} |`,
    `| GitHub views (API 14-day window) | ${show(metrics?.views)} |`,
    `| GitHub clones (API 14-day window) | ${show(metrics?.clones)} |`,
    `| Qualified first runs (opt-in tally) | ${show(tally?.publicFirstRuns)} |`,
    `| Actionable observations (opt-in tally) | ${show(tally?.actionableObservations)} |`,
    `| Credible repeat uses (opt-in tally) | ${show(tally?.repeatUses)} |`,
    `| Maintainer hours (opt-in tally) | ${show(tally?.maintainerHours)} |`, '',
    `**Recommendation:** ${decision}.`, '',
    'Platform counters measure reach or interest, not verified adoption. Unknown is not zero. Review venue rules, consent, budget and actual outcomes before any public action.', ''].join('\n');
}

async function json(url, token) {
  const headers = { 'User-Agent': 'aio-deep-research-adoption-metrics' };
  if (token) {
    assert(new URL(url).origin === 'https://api.github.com');
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const result = await fetch(url, { headers, signal: AbortSignal.timeout(20_000), redirect: 'error' });
    return result.ok ? await result.json() : null;
  } catch {
    return null;
  }
}

export async function snapshot(now = new Date(), trafficToken) {
  const today = Date.parse(now.toISOString().slice(0, 10));
  const ymd = time => new Date(time).toISOString().slice(0, 10);
  const start = ymd(today - 7 * day);
  const end = ymd(today - day);
  const [repo, npm, views, clones] = await Promise.all([
    json(repoApi), json(`https://api.npmjs.org/downloads/point/${start}:${end}/aio-deep-research`),
    trafficToken ? json(`${repoApi}/traffic/views`, trafficToken) : null,
    trafficToken ? json(`${repoApi}/traffic/clones`, trafficToken) : null,
  ]);
  return { schemaVersion: 1, observedAt: now.toISOString(), npmWindow: { start, end }, stars: repo?.stargazers_count ?? null,
    npmDownloads: npm?.start === start && npm?.end === end ? npm.downloads ?? null : null, views: views?.count ?? null, clones: clones?.count ?? null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...paths] = process.argv.slice(2);
  const load = async path => JSON.parse(await readFile(path, 'utf8'));
  if (mode === 'snapshot' && paths.length === 0) console.log(JSON.stringify(await snapshot(new Date(), process.env.ADOPTION_TRAFFIC_TOKEN), null, 2));
  else if (mode === 'draft' && paths.length === 1) {
    const receipt = await load(paths[0]);
    process.stdout.write(makeDraft(receipt, receipt));
  } else if (mode === 'digest' && [2, 3].includes(paths.length)) {
    const receipt = await load(paths[0]);
    process.stdout.write(makeDigest(receipt, receipt, await load(paths[1]), paths[2] ? await load(paths[2]) : null));
  }
  else {
    console.error('Usage: adoption-report.mjs snapshot | draft RECEIPT | digest RECEIPT METRICS [PRIVATE_AGGREGATE_TALLY]');
    process.exitCode = 2;
  }
}

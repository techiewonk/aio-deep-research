import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const fixture = new URL('../assets/feedback-version-and-remedy.md', import.meta.url);
const expectedDigest = 'd285d273a50a76fcde54118f50638ad7dd913c5995c5581639192614ac1fd21c';
const distinctReporters = rows => [...new Set(rows.map(row => row.reporter).filter(id => id !== null))];

async function readFixture() {
  let size = 0;
  const chunks = [];
  for await (const chunk of createReadStream(fixture, { highWaterMark: 4096 })) {
    size += chunk.length;
    if (size > 8192) throw new Error('Bundled fixture exceeds 8 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const fixtureSha256 = createHash('sha256').update(bytes).digest('hex');
  if (fixtureSha256 !== expectedDigest) throw new Error('Bundled synthetic fixture digest mismatch.');
  const blocks = [...bytes.toString('utf8').matchAll(/^```feedback-version-and-remedy-v1\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one fixture block.');
  return { ...JSON.parse(blocks[0][1]), fixtureSha256 };
}

function replay({ revision, records, worklist, fixtureSha256 }) {
  const allowed = records.filter(row => row.allowed === true);
  const groups = new Map();
  for (const { id, reporter, route, version, codes } of allowed) {
    for (const [issue, cause, stance, severity, observation] of codes) {
      const key = [version, issue, cause];
      const encoded = JSON.stringify(key);
      if (!groups.has(encoded)) groups.set(encoded, { key, evidence: [] });
      groups.get(encoded).evidence.push({ id, reporter, route, stance, severity, observation });
    }
  }
  const issues = [...groups.values()].map(({ key, evidence }) => {
    const support = evidence.filter(row => row.stance === 'support');
    const contrary = evidence.filter(row => row.stance === 'contrary');
    const supportingReporters = distinctReporters(support);
    return { key, causeStatus: 'hypothesis', evidence,
      records: new Set(evidence.map(row => row.id)).size,
      mentions: evidence.length,
      confirmedDistinctReporters: distinctReporters(evidence).length,
      supportingReporters, contraryReporters: distinctReporters(contrary),
      conflictingEvidence: support.length > 0 && contrary.length > 0,
      recurring: supportingReporters.length >= 2,
      severe: support.some(row => row.severity === 'severe') };
  });
  const actions = worklist.map(({ key, route, owner, proposal, retest }) => {
    const issue = issues.find(row => JSON.stringify(row.key) === JSON.stringify(key));
    const qualifies = route === 'recurring-remedy' ? issue?.recurring
      : route === 'severity-escalation' && issue?.severe;
    if (!qualifies || !owner || !proposal || retest.version !== key[0] || !retest.task || !retest.numerator ||
        !retest.denominator || !retest.expected || retest.observed !== null) {
      throw new Error('Expected an eligible action with an owner, proposal and pending version-specific retest.');
    }
    return { key, route, owner, proposal, retest,
      supportingEvidence: issue.evidence.filter(row => row.stance === 'support').map(row => row.id),
      confirmedSupportingReporters: issue.supportingReporters,
      contraryEvidence: issue.evidence.filter(row => row.stance === 'contrary').map(row => row.id),
      status: 'pending-retest', verified: false };
  });
  return { revision, fixtureSha256,
    sample: { inputRecords: records.length, excludedRecords: records.length - allowed.length,
      records: allowed.length, codedMentions: issues.reduce((sum, issue) => sum + issue.mentions, 0),
      confirmedDistinctReporters: distinctReporters(allowed).length,
      unlinkedRecords: allowed.filter(row => row.reporter === null).length,
      populationDenominator: null, populationPrevalence: null },
    issues, actions };
}

try {
  if (process.argv.length !== 2) throw new Error('Usage: check-feedback-version-and-remedy.mjs (no arguments)');
  console.log(JSON.stringify(replay(await readFixture()), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

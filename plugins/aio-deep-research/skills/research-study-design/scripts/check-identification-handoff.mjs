import { createHash } from 'node:crypto';

const marker = '```identification-handoff-v1';
const minuteKeys = ['adopting-before-minutes', 'adopting-after-minutes', 'comparison-before-minutes', 'comparison-after-minutes'];
const decisionKeys = new Set([
  'design-revision', 'design', 'limitation-revision', 'limitation', 'required-revision',
  'staffing-rival', 'pre-change-evidence', 'measurement-comparability', ...minuteKeys,
]);
const unresolvedStaffing = 'unresolved-at-adopting-desk-in-adoption-week';

function readDecision(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.indexOf(marker);
  if (start < 0 || start !== lines.lastIndexOf(marker)) throw new Error('Expected exactly one identification decision block.');
  const end = lines.indexOf('```', start + 1);
  if (end < 0) throw new Error('Unclosed identification decision block.');

  const fields = new Map();
  for (const line of lines.slice(start + 1, end)) {
    const match = /^([a-z-]+): ([^\x00-\x1f\x7f]+)$/.exec(line);
    if (match?.[0] !== line || !decisionKeys.has(match[1]) || match[2] !== match[2].trim() || match[2].length > 512) {
      throw new Error('Invalid identification decision field.');
    }
    const [, key, value] = match;
    if (fields.has(key)) throw new Error(`Duplicate identification decision key: ${key}.`);
    fields.set(key, value);
  }
  for (const key of decisionKeys) {
    if (!fields.has(key)) throw new Error(`Missing identification decision key: ${key}.`);
  }
  return key => fields.get(key);
}

function review(get, memoSha256) {
  const designRevision = get('design-revision');
  const limitationRevision = get('limitation-revision');
  const revision = /^[a-z0-9][a-z0-9-]{0,62}$/;
  if (![designRevision, limitationRevision].every(value => revision.test(value)) || designRevision === limitationRevision) {
    throw new Error('Expected distinct design and limitation revision IDs.');
  }
  const staffingRival = get('staffing-rival');
  if (staffingRival !== unresolvedStaffing) throw new Error('This memo must retain same-week staffing at the adopting desk as an unresolved rival.');
  const preChangeEvidence = get('pre-change-evidence');
  if (preChangeEvidence !== 'limited') throw new Error('This memo must retain the limitation on pre-change evidence.');
  const measurementComparability = get('measurement-comparability');
  if (!['checked', 'unchecked'].includes(measurementComparability)) throw new Error('Invalid measurement comparability decision.');
  const [adoptingBefore, adoptingAfter, comparisonBefore, comparisonAfter] = minuteKeys.map(key => {
    const value = get(key);
    if (!/^(?:0|[1-9]\d{0,5})(?:\.\d{1,3})?$/.test(value)) throw new Error(`Invalid recorded minutes: ${key}.`);
    return value;
  });
  return {
    schemaVersion: 1, memoSha256, designRevision, design: get('design'), limitationRevision,
    limitation: get('limitation'), requiredRevision: get('required-revision'),
    staffingRival, preChangeEvidence, measurementComparability,
    causalHandoff: 'blocked',
    descriptiveHandoff: measurementComparability === 'checked' ? 'descriptive-only' : 'pending-measurement-check',
    observedComparison: {
      measure: 'mean waiting time (minutes)',
      adopting: { before: adoptingBefore, after: adoptingAfter },
      comparison: { before: comparisonBefore, after: comparisonAfter },
    },
    limits: 'Checks the decision block of this synthetic memo only. Does not verify evidence, review prose, run an estimator, or authorize analysis.',
  };
}

try {
  const [expected, ...extra] = process.argv.slice(2);
  if (!/^[a-f0-9]{64}$/.test(expected ?? '') || extra.length || process.stdin.isTTY) {
    throw new Error('Usage: node check-identification-handoff.mjs EXPECTED-MEMO-SHA256 < MEMO');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 16 * 1024) throw new Error('Identification memo exceeds 16 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const memoSha256 = createHash('sha256').update(bytes).digest('hex');
  if (memoSha256 !== expected) throw new Error('Identification memo digest mismatch.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  console.log(JSON.stringify(review(readDecision(text), memoSha256), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

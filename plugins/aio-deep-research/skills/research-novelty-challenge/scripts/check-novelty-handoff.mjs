import { createHash } from 'node:crypto';

const maxBytes = 32 * 1024;
const axes = ['objective', 'method', 'evaluation'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const nonblank = value => typeof value === 'string' && value.length <= 4096 && value.isWellFormed() && value.trim() !== '';
const normalize = value => value.trim().replace(/\s+/gu, ' ');

function requireFields(value, fields, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || !fields.every(key => Object.hasOwn(value, key))) {
    throw new Error(`${label} has missing or unexpected fields.`);
  }
}

async function readWorklist() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('Worklist exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('Expected a JSON worklist.'); }

  // In valid JSON, only member names are string tokens followed by a colon.
  // A duplicate can only reduce the total key count after parsing.
  let rawKeys = 0;
  for (const token of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"([\t\r\n ]*:)?/gu)) {
    if (token[1]) rawKeys++;
  }
  let parsedKeys = 0;
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    const children = Object.values(item);
    if (!Array.isArray(item)) parsedKeys += children.length;
    for (const child of children) pending.push(child);
  }
  if (rawKeys !== parsedKeys) throw new Error('Duplicate JSON object key.');
  return { value, worklistSha256: sha256(bytes) };
}

function checkSnapshot(snapshot, label) {
  if (!nonblank(snapshot.text) || snapshot.revisionSha256 !== sha256(snapshot.text)) {
    throw new Error(`${label} text does not match its pinned revision.`);
  }
}

function check({ value, worklistSha256 }) {
  requireFields(value, ['schemaVersion', 'kind', 'claim', 'counterexample', 'comparison', 'disposition'], 'Worklist');
  const { claim, counterexample, comparison, disposition } = value;
  if (value.schemaVersion !== 1 || value.kind !== 'r11-novelty-worklist') throw new Error('Unsupported novelty worklist.');
  requireFields(claim, ['text', 'revisionSha256'], 'Claim');
  requireFields(counterexample, ['id', 'text', 'revisionSha256'], 'Counterexample');
  if (typeof counterexample.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(counterexample.id)) {
    throw new Error('Invalid counterexample ID.');
  }
  checkSnapshot(claim, 'Claim');
  checkSnapshot(counterexample, 'Counterexample');

  requireFields(comparison, axes, 'Comparison');
  for (const axis of axes) {
    const row = comparison[axis];
    requireFields(row, ['relation', 'basis'], `Comparison ${axis}`);
    if (row.relation !== 'match' || !nonblank(row.basis)) {
      throw new Error(`Expected a recorded match and basis for ${axis}.`);
    }
  }

  if (disposition !== null) {
    requireFields(disposition, ['action', 'claimRevisionSha256', 'counterexampleId', 'counterexampleRevisionSha256',
      'proposedScope', 'rationale'], 'Disposition');
    if (!['narrow', 'rescope'].includes(disposition.action)) throw new Error('Disposition must narrow or rescope.');
    if (disposition.claimRevisionSha256 !== claim.revisionSha256 || disposition.counterexampleId !== counterexample.id ||
        disposition.counterexampleRevisionSha256 !== counterexample.revisionSha256) {
      throw new Error('Disposition must name the pinned claim and counterexample.');
    }
    if (!nonblank(disposition.proposedScope) || normalize(disposition.proposedScope) === normalize(claim.text) ||
        !nonblank(disposition.rationale)) {
      throw new Error('Disposition needs a proposed change of scope and rationale.');
    }
  }

  return {
    schemaVersion: 1,
    kind: 'r11-novelty-handoff',
    worklistSha256,
    claim: { ...claim, status: 'open' },
    counterexample,
    comparison,
    disposition,
    novelty: 'not-evaluated',
    limits: 'Checks local excerpt digests and recorded comparisons and decisions only. Does not assess overlap, novelty, or whether the proposed scope resolves the challenge.',
  };
}

try {
  if (process.argv.length !== 2) throw new Error('Pass the local worklist on stdin only.');
  console.log(JSON.stringify(check(await readWorklist()), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

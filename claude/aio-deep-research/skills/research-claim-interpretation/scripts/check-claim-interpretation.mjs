import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const maxBytes = 64 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const keys = (value, expected) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === expected.length &&
  expected.every(key => Object.hasOwn(value, key));
function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

async function readBounded(stream) {
  const chunks = [];
  let length = 0;
  for await (const chunk of stream) {
    length += chunk.length;
    requireCheck(length <= maxBytes, 'Input exceeds 64 KiB.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

function parse(bytes) {
  const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parsed = JSON.parse(json);
  // JSON.parse checks the grammar; scan its valid tokens separately because it
  // silently keeps only the last value for a repeated object member name.
  const containers = [];
  for (const [token, colon] of json.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}\[\]]/gs)) {
    if (token === '{' || token === '[') {
      containers.push(token === '{' ? new Set() : null);
      requireCheck(containers.length <= 32, 'Input nesting exceeds 32 levels.');
    } else if (token === '}' || token === ']') {
      containers.pop();
    } else if (colon) {
      const key = JSON.parse(token.slice(0, -colon.length));
      const members = containers.at(-1);
      requireCheck(!members.has(key), 'Duplicate JSON object key.');
      members.add(key);
    }
  }
  return parsed;
}

const links = { question: '/question', design: '/design', result: '/result', limitations: '/limitations' };

function check(source, sourceSha256, handoff) {
  requireCheck(keys(source, ['schemaVersion', 'kind', 'question', 'design', 'result', 'rivals', 'limitations']) &&
    source.schemaVersion === 1 && source.kind === 'synthetic-interpretation-source' && text(source.question) &&
    keys(source.design, ['scope', 'measurementOrder']) && Object.values(source.design).every(text) &&
    keys(source.result, ['contrast', 'estimate', 'unit', 'pairCount', 'uncertainty']) &&
    [source.result.contrast, source.result.unit, source.result.uncertainty].every(text) &&
    typeof source.result.estimate === 'string' && /^-?\d+(?:\.\d+)?$/.test(source.result.estimate) &&
    Number.isSafeInteger(source.result.pairCount) && source.result.pairCount > 0 &&
    Array.isArray(source.limitations) && source.limitations.length > 0 && source.limitations.every(text) &&
    Array.isArray(source.rivals) && source.rivals.length > 0, 'Unsupported synthetic source.');

  const required = new Map();
  for (const [index, rival] of source.rivals.entries()) {
    requireCheck(keys(rival, ['id', 'reason']) && text(rival.id) && text(rival.reason) && !required.has(rival.id),
      'Invalid or duplicate source rival ID.');
    required.set(rival.id, `/rivals/${index}`);
  }

  requireCheck(Array.isArray(handoff?.rivalDispositions), 'Missing rival dispositions.');
  requireCheck(keys(handoff, ['schemaVersion', 'kind', 'sourceSha256', 'links', 'result', 'claim', 'rivalDispositions', 'limitations']) &&
    handoff.schemaVersion === 1 && handoff.kind === 'synthetic-claim-interpretation', 'Unsupported interpretation record.');
  requireCheck(handoff.sourceSha256 === sourceSha256 && isDeepStrictEqual(handoff.links, links),
    'Source revision or exact artifact locators do not match.');
  requireCheck(isDeepStrictEqual(handoff.result, source.result), 'Descriptive result does not match the source.');
  requireCheck(isDeepStrictEqual(handoff.limitations, source.limitations), 'Source limitations were not preserved.');
  requireCheck(keys(handoff.claim, ['scope', 'text']) && handoff.claim.scope === 'descriptive-only' && text(handoff.claim.text),
    'Expected a human-authored claim labeled descriptive-only.');

  const seen = new Set();
  for (const row of handoff.rivalDispositions) {
    requireCheck(keys(row, ['id', 'link', 'status', 'rationale']) && required.has(row.id) &&
      row.link === required.get(row.id) && row.status === 'unresolved' && text(row.rationale),
      'Invalid rival disposition: expected an exact source link and an unresolved decision with rationale.');
    requireCheck(!seen.has(row.id), 'Duplicate rival disposition ID.');
    seen.add(row.id);
  }
  for (const id of required.keys()) requireCheck(seen.has(id), `Missing disposition for rival: ${id}.`);
}

try {
  const [path, ...extra] = process.argv.slice(2);
  requireCheck(path && !extra.length, 'Usage: node check-claim-interpretation.mjs SOURCE < HANDOFF');
  const stat = statSync(path);
  requireCheck(stat.isFile() && stat.size <= maxBytes, 'Expected a regular source file up to 64 KiB.');
  const sourceBytes = await readBounded(createReadStream(path));
  const inputBytes = await readBounded(process.stdin);
  const sourceSha256 = digest(sourceBytes);
  const handoff = parse(inputBytes);
  check(parse(sourceBytes), sourceSha256, handoff);
  console.log(JSON.stringify({
    status: 'handoff-recorded',
    inputSha256: digest(inputBytes),
    handoff,
    limits: 'Record consistency only; no estimate reproduction, evidence entailment, causal wording, or permission assessment. Rivals remain unresolved.',
  }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

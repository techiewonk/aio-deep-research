import { createHash } from 'node:crypto';
import process from 'node:process';

const byteLimit = 32 * 1024;
const digestPattern = /^[0-9a-f]{64}$/u;

function parseRecord(text) {
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    throw new Error('Expected one valid JSON record.');
  }

  // With syntax already checked, a string followed by a colon is an object key.
  // Scan string tokens whole so structural characters inside values are ignored.
  const stack = [];
  for (const [token, quoted, colon] of text.matchAll(/("(?:[^"\\]|\\.)*")([ \t\r\n]*:)?|[{}\[\]]/gu)) {
    if (token === '{' || token === '[') {
      stack.push(token === '{' ? new Set() : null);
      if (stack.length > 16) throw new Error('JSON nesting limit exceeded.');
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (colon) {
      const keys = stack.at(-1);
      const key = JSON.parse(quoted);
      if (keys.has(key)) throw new Error('Question record contains a duplicate JSON key.');
      keys.add(key);
    }
  }
  return record;
}

function requireShape(value, keys, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new Error(`Expected exactly these fields in ${label}: ${keys.join(', ')}.`);
  }
}

function checkSource(source, seen) {
  requireShape(source, ['id', 'sha256'], 'source revision');
  if (typeof source.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/u.test(source.id) ||
      typeof source.sha256 !== 'string' || !digestPattern.test(source.sha256)) {
    throw new Error('Each source requires an ID and a specific SHA-256 revision.');
  }
  if (seen.has(source.id)) throw new Error('Source IDs must be unique within the record.');
  seen.add(source.id);
}

function decide(record, inputSha256) {
  requireShape(record, ['schemaVersion', 'question', 'recordedDesign', 'sources'], 'question record');
  if (record.schemaVersion !== 1) throw new Error('Expected schemaVersion 1.');
  const { question, recordedDesign, sources } = record;
  requireShape(question, ['text', 'claimKind', 'unit', 'scope'], 'question');
  for (const key of ['text', 'unit', 'scope']) {
    if (typeof question[key] !== 'string' || !question[key].trim()) {
      throw new Error(`Question ${key} must be nonblank text.`);
    }
  }
  if (!['causal', 'descriptive'].includes(question.claimKind)) {
    throw new Error('This handoff only supports a declared causal or descriptive question.');
  }
  requireShape(recordedDesign, ['kind', 'source'], 'recorded design');
  if (recordedDesign.kind !== 'descriptive') {
    throw new Error('This handoff only supports a recorded descriptive design.');
  }
  if (!Array.isArray(sources) || sources.length < 1 || sources.length > 16) {
    throw new Error('Expected 1–16 evidence source revisions.');
  }
  const seen = new Set();
  checkSource(recordedDesign.source, seen);
  for (const source of sources) checkSource(source, seen);

  const held = question.claimKind === 'causal';
  return {
    schemaVersion: 1,
    inputSha256,
    status: held ? 'held-for-reframing' : 'for-protocol-review',
    reason: held ? 'causal-question-descriptive-design' : null,
    nextPhase: held ? 'R04' : 'R20',
    handoff: held ? null : { question, recordedDesign, sources },
    designValidated: false,
    executionApproved: false,
  };
}

try {
  const [expected, ...extra] = process.argv.slice(2);
  if (typeof expected !== 'string' || !digestPattern.test(expected) || extra.length) {
    throw new Error('Supply the expected SHA-256 of the frozen question record as the only argument.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > byteLimit) throw new Error('Question record exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) throw new Error('Frozen question record SHA-256 mismatch.');
  // Retain a BOM if present so JSON.parse rejects it rather than hiding it.
  const record = parseRecord(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  process.stdout.write(`${JSON.stringify(decide(record, actual))}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}

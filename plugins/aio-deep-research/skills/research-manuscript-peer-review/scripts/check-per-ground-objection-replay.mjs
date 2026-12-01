import { createHash } from 'node:crypto';

const maxBytes = 64 * 1024;
const maxGrounds = 16;
const kind = 'per-ground-objection-replay';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const hasFields = (record, fields) => record !== null && typeof record === 'object' &&
  !Array.isArray(record) && Object.keys(record).length === fields.length &&
  fields.every(field => Object.hasOwn(record, field));

function requireReplay(valid, message) {
  if (!valid) throw new Error(message);
}

function parse(text, label) {
  try { return JSON.parse(text); }
  catch { throw new Error(`${label} is not valid JSON`); }
}

function pinned(record, label) {
  requireReplay(hasFields(record, ['text', 'sha256']) && typeof record.text === 'string' &&
    typeof record.sha256 === 'string' && /^[0-9a-f]{64}$/u.test(record.sha256),
    `${label} must contain text and a SHA-256 pin`);
  const bytes = Buffer.from(record.text, 'utf8');
  requireReplay(bytes.toString('utf8') === record.text, `${label} is not lossless UTF-8`);
  requireReplay(sha(bytes) === record.sha256, `${label} SHA-256 mismatch`);
  return record;
}

function replay(bytes) {
  const input = parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), 'input');
  requireReplay(hasFields(input, ['kind', 'schemaVersion', 'arguments', 'response', 'evidence']) &&
    input.kind === kind && input.schemaVersion === 1, 'unsupported replay envelope');
  const argsDoc = pinned(input.arguments, 'arguments');
  const replyDoc = pinned(input.response, 'response');
  const evidenceDoc = pinned(input.evidence, 'evidence');
  const argumentsList = parse(argsDoc.text, 'arguments');
  const replies = parse(replyDoc.text, 'response');
  const evidenceLines = evidenceDoc.text.split('\n');
  requireReplay(Array.isArray(argumentsList) && argumentsList.length >= 1 && argumentsList.length <= maxGrounds,
    'expected 1 to 16 arguments');
  requireReplay(Array.isArray(replies) && replies.length <= argumentsList.length, 'too many replies or invalid reply list');

  const groundIds = new Set();
  for (const row of argumentsList) {
    requireReplay(hasFields(row, ['id', 'argument', 'closureCheck']) && validId(row.id) &&
      nonempty(row.argument) && nonempty(row.closureCheck), 'malformed argument');
    requireReplay(!groundIds.has(row.id), 'duplicate ground ID');
    groundIds.add(row.id);
  }

  const byGround = new Map();
  for (const [index, row] of replies.entries()) {
    requireReplay(hasFields(row, ['groundId', 'reply', 'line', 'quote']) && validId(row.groundId) &&
      nonempty(row.reply) && Number.isSafeInteger(row.line) && row.line >= 1 && nonempty(row.quote), 'malformed reply');
    requireReplay(groundIds.has(row.groundId), 'reply targets an unknown ground');
    requireReplay(!byGround.has(row.groundId), 'duplicate reply for a ground');
    requireReplay(evidenceLines[row.line - 1] === row.quote, 'reply evidence quote does not match its line');
    byGround.set(row.groundId, {
      reply: row.reply,
      responseRef: { sha256: replyDoc.sha256, pointer: `/${index}` },
      evidenceRef: { sha256: evidenceDoc.sha256, line: row.line, quote: row.quote },
    });
  }

  const conditions = [];
  const grounds = argumentsList.map(({ id, argument, closureCheck }, index) => {
    const response = byGround.get(id) ?? null;
    if (!response) conditions.push({ groundId: id, closureCheck });
    return { id, argument, closureCheck, argumentRef: { sha256: argsDoc.sha256, pointer: `/${index}` },
      status: response ? 'supported' : 'unanswered', response };
  });
  return {
    kind: `${kind}-receipt`, schemaVersion: 1, inputSha256: sha(bytes), grounds,
    disposition: { status: conditions.length ? 'conditional' : 'supported', conditions },
  };
}

try {
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireReplay(size <= maxBytes, 'input exceeds 64 KiB');
    chunks.push(chunk);
  }
  const receipt = replay(Buffer.concat(chunks, size));
  process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`Invalid objection replay: ${error.message}\n`);
  process.exitCode = 1;
}

import { createHash } from 'node:crypto';

const maxBytes = 32 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const ceilDiv = (n, d) => (n + d - 1n) / d;

function parseDeclaration(text) {
  let record;
  try { record = JSON.parse(text); }
  catch { throw new Error('Expected a JSON precision declaration.'); }

  // After the syntax check, a string followed by a colon can only be a key.
  // Match whole strings so braces, brackets, and colons inside them are skipped.
  const scopes = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")(?=[ \t\r\n]*:)|"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    if (key !== undefined) {
      const name = JSON.parse(key);
      const names = scopes.at(-1);
      if (names.has(name)) throw new Error('Duplicate JSON object key.');
      names.add(name);
    } else if (token === '{') scopes.push(new Set());
    else if (token === '[') scopes.push(null);
    else if (token === '}' || token === ']') scopes.pop();
  }
  return record;
}

function requireFields(record, fields, label) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== fields.length || !fields.every(field => Object.hasOwn(record, field))) {
    throw new Error(`Unexpected or missing fields in ${label}.`);
  }
}

function requireLabel(value, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512) {
    throw new Error(`${field} must be nonblank text (at most 512 characters).`);
  }
}

function integer(value, field) {
  if (typeof value !== 'string' || value !== value.trim() || !/^(?:0|[1-9][0-9]{0,17})$/.test(value)) {
    throw new Error(`${field} must be an unsigned integer string of at most 18 digits.`);
  }
  return BigInt(value);
}

function decimal(value, field, allowZero = false) {
  if (typeof value !== 'string' || value !== value.trim() || !/^(?:0|[1-9][0-9]{0,17})(?:\.[0-9]{1,18})?$/.test(value)) {
    throw new Error(`${field} must be a finite unsigned decimal string (at most 18 digits on each side).`);
  }
  const [whole, fraction = ''] = value.split('.');
  const numerator = BigInt(whole + fraction);
  if (!allowZero && numerator === 0n) throw new Error(`${field} must be positive.`);
  return { numerator, denominator: 10n ** BigInt(fraction.length) };
}

function plan(record, protocolSha256) {
  requireFields(record, ['kind', 'schemaVersion', 'protocolRevision', 'outcome', 'independentUnit', 'measurementsPerUnit',
    'unitSummary', 'plannedSd', 'sdBasis', 'targetHalfWidth', 'criticalMultiplier', 'multiplierBasis', 'plannedAttrition',
    'recruitmentCap'], 'precision declaration');
  if (record.kind !== 'independent-unit-precision-declaration' || record.schemaVersion !== 1) {
    throw new Error('Expected an independent-unit-precision-declaration, schema version 1.');
  }
  for (const field of ['protocolRevision', 'outcome', 'independentUnit', 'unitSummary', 'sdBasis', 'multiplierBasis']) {
    requireLabel(record[field], field);
  }
  if (integer(record.measurementsPerUnit, 'measurementsPerUnit') === 0n) {
    throw new Error('measurementsPerUnit must be positive.');
  }
  const sd = decimal(record.plannedSd, 'plannedSd', true);
  const halfWidth = decimal(record.targetHalfWidth, 'targetHalfWidth');
  const multiplier = decimal(record.criticalMultiplier, 'criticalMultiplier');
  const cap = integer(record.recruitmentCap, 'recruitmentCap');
  requireFields(record.plannedAttrition, ['numerator', 'denominator'], 'plannedAttrition');
  const lost = integer(record.plannedAttrition.numerator, 'plannedAttrition.numerator');
  const total = integer(record.plannedAttrition.denominator, 'plannedAttrition.denominator');
  if (lost >= total) throw new Error('plannedAttrition must satisfy 0 <= numerator < denominator.');

  // Square the ratio before rounding; exact decimals avoid off-by-one at a ceiling.
  const top = multiplier.numerator * sd.numerator * halfWidth.denominator;
  const bottom = multiplier.denominator * sd.denominator * halfWidth.numerator;
  const complete = sd.numerator === 0n ? 1n : ceilDiv(top ** 2n, bottom ** 2n);
  const recruit = ceilDiv(complete * total, total - lost);
  return {
    kind: 'independent-unit-precision-plan',
    schemaVersion: 1,
    protocolRevision: record.protocolRevision,
    protocolSha256,
    status: recruit > cap ? 'cap-exceeded' : 'within-cap-under-declared-assumptions',
    assumptions: Object.fromEntries(Object.entries(record).filter(([key]) => !['kind', 'schemaVersion', 'protocolRevision'].includes(key))),
    requiredCompleteUnits: complete.toString(),
    requiredRecruitUnits: recruit.toString(),
    limits: 'Matches declaration bytes to the supplied digest and checks planning arithmetic only. Does not verify the freeze, timing, authority, independence, assumptions, or interval coverage. Does not authorize recruitment.',
  };
}

try {
  const [expected] = process.argv.slice(2);
  if (process.argv.length !== 3 || !expected || expected.length !== 64 || !/^[0-9a-f]+$/.test(expected) || process.stdin.isTTY) {
    throw new Error('Pipe a frozen precision declaration into node scripts/plan-precision.mjs EXPECTED_PROTOCOL_SHA256.');
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('Precision declaration exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  const digest = sha256(bytes);
  if (digest !== expected) throw new Error('Frozen precision declaration digest mismatch.');
  const receipt = plan(parseDeclaration(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), digest);
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.status === 'cap-exceeded') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

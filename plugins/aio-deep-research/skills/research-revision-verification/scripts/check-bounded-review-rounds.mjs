import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(value);
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const require = (condition, message) => { if (!condition) throw new Error(message); };

function readLocalFile(path, limit) {
  const selected = lstatSync(path);
  require(selected.isFile() && selected.size <= limit, 'Select a regular local file within the size limit.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    require(opened.isFile() && opened.dev === selected.dev && opened.ino === selected.ino && opened.size <= limit,
      'Selected file changed before reading.');
    const bytes = Buffer.alloc(opened.size + 1);
    let count = 0;
    for (let n; count < bytes.length && (n = readSync(fd, bytes, count, bytes.length - count)) > 0;) count += n;
    const after = fstatSync(fd);
    require(count === opened.size && after.size === opened.size && after.mtimeMs === opened.mtimeMs,
      'Selected file changed while reading.');
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

function parseLedger(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text); // Validate grammar before walking the tokens for duplicate keys.
  const tokens = text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/gs);
  const next = () => tokens.next().value?.[0];
  function visit(token, depth) {
    require(depth <= 32, 'Ledger JSON is nested too deeply.');
    if (token === '{') {
      const keys = new Set();
      for (let key = next(); key !== '}'; key = next()) {
        const decoded = JSON.parse(key);
        require(!keys.has(decoded), 'Duplicate JSON object key.');
        keys.add(decoded);
        next(); // colon
        visit(next(), depth + 1);
        if (next() === '}') break; // otherwise comma
      }
    } else if (token === '[') {
      for (let item = next(); item !== ']'; item = next()) {
        visit(item, depth + 1);
        if (next() === ']') break; // otherwise comma
      }
    }
  }
  visit(next(), 0);
  return data;
}

function indexRows(rows, validate, label) {
  const index = new Map();
  for (const row of rows) {
    require(record(row) && identifier(row.id) && !index.has(row.id) && validate(row), `Invalid or duplicate ${label}.`);
    index.set(row.id, row);
  }
  return index;
}

function checkLedger(candidateSha256, bytes) {
  const input = parseLedger(bytes);
  require(record(input) && input.kind === 'bounded-review-round-ledger' && input.schemaVersion === 1 && identifier(input.runId) &&
    Number.isInteger(input.roundCap) && input.roundCap >= 1 && input.roundCap <= 32 &&
    list(input.findings, 1, 256) && list(input.rounds, 1, input.roundCap), 'Invalid bounded review ledger or round cap.');
  const findings = indexRows(input.findings, row => digest(row.findingSha256) && digest(row.closureCriterionSha256) &&
    ['required', 'advisory'].includes(row.level), 'finding');
  require([...findings.values()].some(row => row.level === 'required'), 'Declare at least one required finding.');
  const hasPins = row => findings.has(row.id) && identifier(row.runId) && Number.isSafeInteger(row.round) &&
    row.round > 0 && digest(row.candidateSha256) && digest(row.findingSha256) && digest(row.closureCriterionSha256);

  const rounds = input.rounds.map((round, i) => {
    require(record(round) && round.number === i + 1 && digest(round.candidateSha256) &&
      list(round.authorIds, 1, 128) && round.authorIds.every(identifier) &&
      list(round.evidence, 0, findings.size) && list(round.receipts, 0, findings.size), 'Invalid or out-of-order review round.');
    const authors = new Set(round.authorIds.map(author => author.toLowerCase()));
    require(authors.size === round.authorIds.length, 'Duplicate author ID.');
    const evidence = indexRows(round.evidence, row => hasPins(row) && digest(row.evidenceSha256), 'evidence declaration');
    const receipts = indexRows(round.receipts, row => hasPins(row) && identifier(row.reviewerId) &&
      ['closed', 'open', 'blocked', 'partial', 'unavailable'].includes(row.verdict) &&
      (row.evidenceSha256 === null || digest(row.evidenceSha256)), 'receipt');
    const current = (row, finding) => row.runId === input.runId && row.round === round.number &&
      row.candidateSha256 === round.candidateSha256 && row.findingSha256 === finding.findingSha256 &&
      row.closureCriterionSha256 === finding.closureCriterionSha256;
    const results = [...findings.values()].map(finding => {
      const receipt = receipts.get(finding.id) ?? null;
      const declaration = evidence.get(finding.id) ?? null;
      const status = !receipt ? 'missing' : !current(receipt, finding) ? 'stale-receipt' :
        authors.has(receipt.reviewerId.toLowerCase()) ? 'reviewer-is-author' : receipt.verdict !== 'closed' ? receipt.verdict :
        !receipt.evidenceSha256 || !declaration ? 'evidence-not-declared' : !current(declaration, finding) ? 'stale-evidence' :
        receipt.evidenceSha256 !== declaration.evidenceSha256 ? 'evidence-mismatch' : 'declared-closed';
      return { id: finding.id, level: finding.level, status, receipt, evidence: declaration };
    });
    return { number: round.number, candidateSha256: round.candidateSha256, results };
  });
  const final = rounds.at(-1);
  require(final.candidateSha256 === candidateSha256, 'Last round does not pin the supplied candidate bytes.');
  const remainingRequiredIds = final.results.filter(row => row.level === 'required' && row.status !== 'declared-closed').map(row => row.id);
  const status = remainingRequiredIds.length === 0 ? 'required-closures-recorded' :
    rounds.length === input.roundCap ? 'budget-exhausted' : 'pending';
  return { schemaVersion: 1, runId: input.runId, ledgerSha256: sha256(bytes), candidateSha256, roundCap: input.roundCap,
    status, remainingRequiredIds, rounds,
    limits: 'Read-only. Verifies candidate bytes for the last round and consistency of declarations only; does not run reviews, verify evidence contents or reviewer identity, or authorize release.' };
}

try {
  const [candidate, ledger, ...extra] = process.argv.slice(2);
  require(candidate && ledger && !extra.length, 'Usage: check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER');
  const result = checkLedger(sha256(readLocalFile(candidate, 16 * 1024 * 1024)), readLocalFile(ledger, 1024 * 1024));
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'required-closures-recorded') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid ledger JSON.' : error.code ? 'Could not read the selected local files.' : error.message);
  process.exitCode = 2;
}

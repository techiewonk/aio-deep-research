import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const key = (author, id) => `${author}/${id}`;
const LIMIT = 64 * 1024;

function requireEvidence(condition, message) {
  if (!condition) throw new Error(`Invalid contribution/declaration evidence: ${message}`);
}

function record(bytes, pin, kind) {
  requireEvidence(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= LIMIT, `${kind} size/type`);
  requireEvidence(digest(pin) && sha256(bytes) === pin, `${kind} pin mismatch`);
  let value;
  try {
    value = JSON.parse(bytes.toString('utf8'));
  } catch {
    requireEvidence(false, `${kind} JSON`);
  }
  requireEvidence(bytes.equals(Buffer.from(`${JSON.stringify(value, null, 2)}\n`)), `${kind} serialization`);
  requireEvidence(object(value) && value.schemaVersion === 1 && value.kind === kind, `${kind} schema`);
  return value;
}

function index(rows, name, validate, getKey, min = 0) {
  requireEvidence(Array.isArray(rows) && rows.length >= min && rows.length <= 64, `${name} size`);
  const items = new Map();
  for (const row of rows) {
    requireEvidence(validate(row), `malformed ${name} row`);
    const id = getKey(row);
    requireEvidence(!items.has(id), `duplicate ${name} row ${id}`);
    items.set(id, row);
  }
  return items;
}

const states = {
  contribution: ['reported-confirmed', 'unconfirmed', 'disputed'],
  declaration: ['reported-signed', 'unconfirmed', 'disputed'],
};

function observed(rows, kind, expected, pins) {
  const records = index(rows, kind, row => object(row) && token(row.author) && token(row.id) &&
    token(row.authorRevision) && digest(row.candidateSha256) && digest(row.checklistSha256) &&
    states[kind].includes(row.state) && (digest(row.evidenceSha256) ||
      (row.state === 'unconfirmed' && row.evidenceSha256 === null)), row => key(row.author, row.id));
  for (const id of records.keys()) requireEvidence(expected.has(id), `unexpected ${kind} ${id}`);
  return Array.from(expected, ([id, target]) => {
    const row = records.get(id);
    const stale = !row ? [] : [
      ...(row.candidateSha256 !== pins.candidate ? ['candidate'] : []),
      ...(row.checklistSha256 !== pins.checklist ? ['checklist'] : []),
      ...(row.authorRevision !== target.authorRevision ? ['author'] : []),
    ];
    return { ...target, recorded: row ?? null, stale,
      status: !row ? 'missing' : stale.length ? 'stale' : row.state };
  });
}

// Standalone, read-only comparison of supplied records. No signing or release operation.
export function checkContributionDeclarationBounds({ candidate, checklist, ledger, pins }) {
  requireEvidence(object(pins), 'retained pins are required');
  const candidateRecord = record(candidate, pins.candidate, 'contribution-candidate');
  const checklistRecord = record(checklist, pins.checklist, 'contribution-venue-checklist');
  const ledgerRecord = record(ledger, pins.ledger, 'contribution-declaration-ledger');
  requireEvidence(token(candidateRecord.revision) && digest(candidateRecord.manuscriptSha256), 'candidate revision');
  requireEvidence(token(checklistRecord.venue) && token(checklistRecord.revision), 'venue checklist revision');
  const requirements = index(checklistRecord.requiredDeclarations, 'declaration requirement', token, id => id, 1);
  const authors = index(candidateRecord.authors, 'author', row => object(row) && token(row.id) && token(row.revision), row => row.id, 1);
  const expectedRoles = new Map();
  const expectedDeclarations = new Map();
  for (const [author, { revision: authorRevision, roles }] of authors) {
    for (const id of index(roles, 'role', token, id => id, 1).keys()) {
      expectedRoles.set(key(author, id), { author, authorRevision, id });
    }
    for (const id of requirements.keys()) expectedDeclarations.set(key(author, id), { author, authorRevision, id });
  }
  requireEvidence(expectedRoles.size <= 64 && expectedDeclarations.size <= 64, 'expected matrix size');
  const contributions = observed(ledgerRecord.contributions, 'contribution', expectedRoles, pins);
  const declarations = observed(ledgerRecord.declarations, 'declaration', expectedDeclarations, pins);
  return {
    candidate: { revision: candidateRecord.revision, sha256: pins.candidate },
    checklist: { venue: checklistRecord.venue, revision: checklistRecord.revision, sha256: pins.checklist },
    ledgerSha256: pins.ledger,
    contributions,
    declarations,
    recordStatus: contributions.every(row => row.status === 'reported-confirmed') &&
      declarations.every(row => row.status === 'reported-signed') ? 'recorded-current' : 'needs-review',
    release: 'withheld',
  };
}

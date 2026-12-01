import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// This deliberately accepts only the compact JSON.stringify representation, not arbitrary JSON.
// Round-tripping rejects duplicate keys (including escaped aliases) and ambiguous numeric forms.
export function parsePinnedRecord(bytes, expectedSha256) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 16 * 1024) throw new Error('Expected at most 16 KiB of bytes.');
  if (!digest(expectedSha256) || sha256(bytes) !== expectedSha256) throw new Error('Record pin mismatch.');
  let value;
  try {
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    value = JSON.parse(source);
    if (JSON.stringify(value) !== source) throw new Error('Expected compact JSON without duplicate keys.');
  } catch {
    throw new Error('Expected compact UTF-8 JSON without duplicate keys.');
  }
  return value;
}

const token = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const pin = value => typeof value === 'string' && /^[a-z][a-z0-9-]*@[1-9][0-9]*$/.test(value);
const locator = value => typeof value === 'string' && /^[a-z][a-z0-9-]*\.[1-9][0-9]*$/.test(value);

function index(rows, valid, label) {
  if (!Array.isArray(rows)) throw new TypeError(`Expected ${label} rows.`);
  const byId = new Map();
  for (const row of rows) {
    if (!token(row?.id) || !valid(row) || byId.has(row.id)) throw new Error(`Invalid or duplicate ${label} row.`);
    byId.set(row.id, row);
  }
  return byId;
}

// Reconciles supplied fictional records only. Pins and locators are never opened as paths.
export function reviewSponsorCloseout({ award, links, snapshots }) {
  if (!pin(award?.pin) || !(snapshots instanceof Map)) throw new TypeError('Expected a pinned award and snapshot map.');
  const requirements = index(award.requirements, row => locator(row.clause) && token(row.metric) && token(row.unit), 'requirement');
  if (!requirements.size) throw new Error('Award has no evaluation requirements.');
  const byRequirement = index(links, row => requirements.has(row.id), 'link');

  const rows = [...requirements.values()].map(({ id, clause, metric, unit }) => {
    const requirement = { id, clause: `${award.pin}#${clause}`, metric, unit };
    const pending = reason => ({ ...requirement, status: 'pending', reason });
    const link = byRequirement.get(id);
    if (!link) return pending('missing-metric-or-approved-deviation');
    if (!pin(link.source) || !locator(link.locator) || !snapshots.has(link.source)) return pending('unlocated-evidence');

    let evidence;
    try {
      evidence = parsePinnedRecord(snapshots.get(link.source), link.sha256);
    } catch {
      return pending('invalid-snapshot');
    }
    if (evidence?.award !== award.pin || evidence.requirement !== id || evidence.source !== link.source ||
        evidence.locator !== link.locator || evidence.metric !== metric || evidence.kind !== link.kind) {
      return pending('evidence-scope-mismatch');
    }
    const anchor = { ref: `${evidence.source}#${evidence.locator}`, sha256: link.sha256 };
    if (link.kind === 'metric' && evidence.unit === unit && Number.isFinite(evidence.value) && evidence.value === link.value) {
      return { ...requirement, status: 'figure-verified-in-fixture', evidence: anchor, value: evidence.value };
    }
    if (link.kind === 'deviation' && evidence.decision === 'approved-in-fixture' &&
        typeof evidence.reason === 'string' && evidence.reason.trim()) {
      return { ...requirement, status: 'deviation-linked-in-fixture', evidence: anchor, reason: evidence.reason };
    }
    return pending('metric-or-deviation-not-verified');
  });
  return {
    award: award.pin,
    status: rows.some(row => row.status === 'pending') ? 'pending' : 'requirements-linked-in-fixture',
    rows,
    sponsorAuthorization: 'not-assessed',
  };
}

import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';

const maxBytes = 16 * 1024;
const maxRows = 32;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = value => typeof value === 'string' && value.length === 64 && /^[0-9a-f]+$/.test(value);
const isId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value) && !/\s/u.test(value);

function checkPin(bytes, expected, label) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > maxBytes ||
      !isDigest(expected) || sha256(bytes) !== expected) {
    throw new Error(`${label}: expected bounded bytes matching their SHA-256 pin`);
  }
}

function parseRecord(bytes, expected, label) {
  checkPin(bytes, expected, label);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const record = JSON.parse(text);
  if (JSON.stringify(record) !== text || record?.schemaVersion !== 1) {
    throw new Error(`${label}: expected compact version 1 JSON without duplicate keys`);
  }
  return record;
}

function indexRows(rows, key, validate, label) {
  if (!Array.isArray(rows) || rows.length > maxRows) throw new Error(`${label}: invalid row count`);
  const indexed = new Map();
  for (const row of rows) {
    if (!isId(row?.[key]) || indexed.has(row[key]) || !validate(row)) {
      throw new Error(`${label}: invalid or duplicate row`);
    }
    indexed.set(row[key], row);
  }
  return indexed;
}

export function traceCriterionCoverage({ planBytes, planSha256, candidateBytes, candidateSha256,
  receiptBytes, receiptSha256 }) {
  const plan = parseRecord(planBytes, planSha256, 'plan');
  const observed = parseRecord(receiptBytes, receiptSha256, 'receipts');
  checkPin(candidateBytes, candidateSha256, 'candidate');

  const definitions = indexRows(plan.criteria, 'id', row => typeof row.definition === 'string' &&
    Boolean(row.definition.trim()) && Buffer.from(row.definition, 'utf8').toString('utf8') === row.definition, 'criteria');
  if (!definitions.size) throw new Error('criteria: expected at least one criterion');
  const cases = indexRows(plan.cases, 'id', row => row.criterionId === null || definitions.has(row.criterionId), 'cases');
  const receipts = indexRows(observed.receipts, 'caseId', row => cases.has(row.caseId) &&
    isId(row.criterionId) && isDigest(row.criterionSha256) && isDigest(row.candidateSha256) &&
    ['pass', 'fail'].includes(row.outcome), 'receipts');

  const criteria = [...definitions.values()].map(({ id, definition }) => ({
    id, criterionSha256: sha256(Buffer.from(definition, 'utf8')), caseIds: [],
  }));
  const byId = new Map(criteria.map(row => [row.id, row]));
  const statusesByCase = new Map();
  const caseResults = [...cases.values()].map(({ id, criterionId }) => {
    const criterion = byId.get(criterionId);
    const receipt = receipts.get(id);
    const mismatches = [];
    let status;
    if (!criterion) {
      status = 'orphan';
    } else {
      criterion.caseIds.push(id);
      if (!receipt) {
        status = 'unrun';
      } else {
        if (receipt.criterionId !== criterionId) mismatches.push('criterion-id');
        if (receipt.criterionSha256 !== criterion.criterionSha256) mismatches.push('criterion-definition');
        if (receipt.candidateSha256 !== candidateSha256) mismatches.push('candidate-bytes');
        status = mismatches.length ? 'stale' : receipt.outcome === 'pass' ? 'evidenced' : 'failed';
      }
    }
    statusesByCase.set(id, status);
    return { id, criterionId, status, receiptPresent: Boolean(receipt), mismatches };
  });
  for (const criterion of criteria) {
    criterion.status = !criterion.caseIds.length ? 'uncovered'
      : criterion.caseIds.every(id => statusesByCase.get(id) === 'evidenced') ? 'evidenced' : 'open';
  }
  return { planSha256, candidateSha256, receiptSha256, criteria, cases: caseResults,
    openCriterionIds: criteria.filter(row => row.status !== 'evidenced').map(row => row.id),
    refreshCaseIds: caseResults.filter(row => row.status === 'stale').map(row => row.id) };
}

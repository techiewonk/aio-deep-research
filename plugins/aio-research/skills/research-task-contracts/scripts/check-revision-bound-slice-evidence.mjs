import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const locator = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9.-]{0,63}:[1-9][0-9]{0,3}$/.test(value);
const require = (ok, message) => { if (!ok) throw new Error(message); };
function shape(row, fields) {
  require(row && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).length === fields.length && fields.every(key => Object.hasOwn(row, key)), 'Unexpected record fields.');
}
function index(rows, validate) {
  require(Array.isArray(rows) && rows.length <= 32, 'Expected at most 32 records.');
  const map = new Map();
  for (const row of rows) {
    validate(row);
    require(id(row.id) && !map.has(row.id), 'Invalid or duplicate ID.');
    map.set(row.id, row);
  }
  return map;
}

// This deliberately accepts only the compact JSON.stringify representation, not arbitrary JSON.
// Round-tripping rejects duplicate keys (including escaped aliases) and ambiguous numeric forms.
export function parsePinnedRecord(bytes, expectedSha256) {
  require(Buffer.isBuffer(bytes) && bytes.length <= 16 * 1024, 'Expected at most 16 KiB of bytes.');
  require(digest(expectedSha256) && hash(bytes) === expectedSha256, 'Record pin mismatch.');
  let value;
  try {
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    value = JSON.parse(source);
    require(JSON.stringify(value) === source, 'Expected compact JSON without duplicate keys.');
  } catch {
    throw new Error('Expected compact UTF-8 JSON without duplicate keys.');
  }
  return value;
}

// A successful check must match the plan's independent subject pin, revision and check ID.
// A pass on any other revision, even with identical bytes, is not closure evidence.
export function reconcileSliceEvidence(planBytes, planSha256, receiptBytes, receiptSha256) {
  const plan = parsePinnedRecord(planBytes, planSha256);
  const record = parsePinnedRecord(receiptBytes, receiptSha256);
  shape(plan, ['schemaVersion', 'requirements', 'slices']);
  shape(record, ['schemaVersion', 'receipts']);
  require(plan.schemaVersion === 1 && record.schemaVersion === 1, 'Unsupported schema version.');
  const slices = index(plan.slices, row => {
    shape(row, ['id', 'owner', 'revision', 'subjectSha256', 'check']);
    require(id(row.owner) && id(row.revision) && digest(row.subjectSha256) && id(row.check), 'Invalid slice binding.');
  });
  const requirements = index(plan.requirements, row => {
    shape(row, ['id', 'slice']);
    require(row.slice === null || slices.has(row.slice), 'Unknown owning slice.');
  });
  const receipts = index(record.receipts, row => {
    shape(row, ['id', 'slice', 'revision', 'subjectSha256', 'check', 'outcome']);
    require(slices.has(row.slice) && id(row.revision) && digest(row.subjectSha256) && id(row.check) &&
      ['pass', 'fail'].includes(row.outcome), 'Invalid receipt binding.');
  });
  const current = new Map();
  const staleReceiptIds = [];
  const mismatchedReceiptIds = [];
  for (const receipt of receipts.values()) {
    const slice = slices.get(receipt.slice);
    if (receipt.revision !== slice.revision) staleReceiptIds.push(receipt.id);
    else if (receipt.check !== slice.check || receipt.subjectSha256 !== slice.subjectSha256) mismatchedReceiptIds.push(receipt.id);
    else {
      require(!current.has(slice.id), 'Multiple matching current receipts for one slice.');
      current.set(slice.id, receipt);
    }
  }
  return {
    currentPassingSliceIds: [...slices.keys()].filter(slice => current.get(slice)?.outcome === 'pass'),
    staleReceiptIds,
    mismatchedReceiptIds,
    coverage: [...requirements.values()].map(({ id, slice }) => ({
      requirement: id, slice, owner: slices.get(slice)?.owner ?? null,
      state: slice === null ? 'unowned' : current.get(slice)?.outcome === 'pass' ? 'covered' : 'unverified',
      receipt: current.get(slice)?.outcome === 'pass' ? current.get(slice).id : null,
    })),
  };
}

// Observe only explicitly tagged command/endpoint lines. Values are inert, never evaluated.
export function staleReferences(change, documents) {
  shape(change, ['retired', 'current', 'kind', 'slice']);
  const { retired, current, kind, slice } = change;
  require(['command', 'endpoint'].includes(kind) && id(slice) && typeof retired === 'string' &&
    typeof current === 'string' && retired !== current && retired.length <= 120 && current.length <= 120 &&
    /^[ -~]+$/.test(retired) && /^[ -~]+$/.test(current), 'Invalid reference contract.');
  require(Array.isArray(documents) && documents.length <= 8, 'Expected at most eight documents.');
  const locations = [];
  const seen = new Set();
  for (const row of documents) {
    shape(row, ['file', 'text']);
    const { file, text } = row;
    require(typeof file === 'string' && locator(`${file}:1`) && !seen.has(file) && typeof text === 'string' && text.length <= 4096, 'Invalid reference document.');
    seen.add(file);
    for (const [lineIndex, line] of text.split(/\r?\n/).entries()) {
      const prefix = `${kind}: `;
      if (!line.startsWith(prefix)) continue;
      const reference = line.slice(prefix.length);
      require(reference === retired || reference === current, 'Unknown tagged reference.');
      if (reference === retired) locations.push(`${file}:${lineIndex + 1}`);
    }
  }
  return { locations, upstreamReviewProposal: locations.length && kind === 'endpoint' ? { slice, approved: false } : null };
}

// Check the exact scope of a recorded synthetic decision. A match is not authorization.
const decisionFields = ['id', 'slice', 'revision', 'value'];
function matchesDecision(expected, observed) {
  if (observed === null) return false;
  shape(observed, decisionFields);
  return decisionFields.every(key => observed[key] === expected[key]);
}
function validateUnitContract(expected) {
  shape(expected, decisionFields);
  require(id(expected.id) && id(expected.slice) && id(expected.revision) && ['s', 'ms'].includes(expected.value),
    'Invalid unit decision contract.');
}

export function unitReadiness(expected, observed) {
  validateUnitContract(expected);
  return matchesDecision(expected, observed) ? 'decision-current' : 'waiting-for-unit-decision';
}

export function reviewUnits(expected, observed, outputs) {
  validateUnitContract(expected);
  require(Array.isArray(outputs) && outputs.length > 0 && outputs.length <= 8, 'Expected one to eight observed outputs.');
  const findings = [];
  const seen = new Set();
  const decisionCurrent = matchesDecision(expected, observed);
  for (const row of outputs) {
    shape(row, ['slice', 'file', 'text']);
    const { slice, file, text } = row;
    require(id(slice) && typeof file === 'string' && locator(`${file}:1`) && !seen.has(file) &&
      typeof text === 'string' && text.length <= 4096, 'Invalid unit output.');
    seen.add(file);
    let measurements = 0;
    for (const [lineIndex, line] of text.split(/\r?\n/).entries()) {
      if (!line.startsWith('mean:')) continue;
      const match = /^mean: -?(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,8})?(?: (s|ms))?$/.exec(line);
      require(match, 'Invalid labelled measurement.');
      measurements++;
      const unit = match[1] ?? null;
      if (decisionCurrent && unit !== expected.value) {
        findings.push({ slice, location: `${file}:${lineIndex + 1}`, unit, code: unit === null ? 'missing-unit' : 'stale-unit' });
      }
    }
    require(measurements === 1, 'Expected exactly one measurement per output.');
  }
  return { status: !decisionCurrent || findings.length ? 'blocked' : 'checks-match', findings };
}

export function reviewAggregation(expected, decision, negative) {
  shape(expected, [...decisionFields, 'subjectSha256', 'observed', 'alternative']);
  require(id(expected.id) && id(expected.slice) && id(expected.revision) && id(expected.value) && digest(expected.subjectSha256) &&
    Number.isFinite(expected.observed) && Number.isFinite(expected.alternative) && expected.observed !== expected.alternative,
    'Invalid aggregation decision contract.');
  const findings = [];
  if (!matchesDecision(expected, decision)) findings.push('missing-scoped-aggregation-decision');
  if (negative !== null) shape(negative, ['decisionId', 'slice', 'revision', 'subjectSha256', 'observed', 'alternative']);
  if (!negative || negative.decisionId !== expected.id || negative.slice !== expected.slice ||
      negative.revision !== expected.revision || negative.subjectSha256 !== expected.subjectSha256 ||
      negative.observed !== expected.observed || negative.alternative !== expected.alternative ||
      !Number.isFinite(negative.observed) || !Number.isFinite(negative.alternative) || negative.observed === negative.alternative) {
    findings.push('missing-linked-aggregation-counterexample');
  }
  return { status: findings.length ? 'blocked' : 'checks-match', findings };
}

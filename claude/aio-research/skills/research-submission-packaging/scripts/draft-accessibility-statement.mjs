import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, parse, resolve, sep } from 'node:path';

const recordLimit = 64 * 1024;
const artifactLimit = 8 * 1024 * 1024;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value) && value.length === 64;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const text = (value, limit) => typeof value === 'string' && value.length > 0 && value.length <= limit &&
  value.trim() === value && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const id = value => text(value, 80) && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u.test(value);
const disclaimer = 'Local draft only. No accessibility conformance, compliance, or release determination.';

function requireThat(condition, error) {
  if (!condition) throw new Error(error);
}

// Intended for trusted local inputs that are not being changed during the run.
function snapshot(input, limit, label) {
  try {
    if (!input || /^[\\/]{2}/u.test(input) || /[\x00-\x1f]/u.test(input)) throw new Error();
    const path = resolve(input);
    const { root } = parse(path);
    if (process.platform === 'win32') {
      const unsafe = /[:?*<>|"]|[ .]$|^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$) *(?:\.|$)/iu;
      if (!/^[A-Za-z]:\\$/u.test(root) || /^[A-Za-z]:(?![\\/])/u.test(input) ||
          path.slice(root.length).split(sep).some(part => unsafe.test(part))) throw new Error();
    }
    if (path === root) throw new Error();
    const ancestors = [];
    for (let parent = dirname(path); parent !== root; parent = dirname(parent)) ancestors.push(parent);
    for (const parent of ancestors.reverse()) {
      if (!lstatSync(parent).isDirectory()) throw new Error();
    }
    if (!lstatSync(path).isFile()) throw new Error();
    const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.size < 1 || stat.size > limit) throw new Error();
      const bytes = Buffer.alloc(stat.size);
      let offset = 0;
      while (offset < bytes.length) {
        const count = readSync(fd, bytes, offset, bytes.length - offset, null);
        if (!count) throw new Error();
        offset += count;
      }
      if (readSync(fd, Buffer.alloc(1), 0, 1, null)) throw new Error();
      return bytes;
    } finally {
      closeSync(fd);
    }
  } catch {
    throw new Error(`${label}: expected a nonempty bounded local regular file without symlink components.`);
  }
}

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function parseRecord(bytes, kind, fields) {
  let source, record;
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    record = JSON.parse(source);
  } catch {
    throw new Error(`Invalid ${kind} JSON.`);
  }
  // Match the retest serialization. Duplicate keys (even escaped names) cannot round-trip.
  requireThat(source === `${JSON.stringify(record, null, 2)}\n`,
    `${kind}: expected generated UTF-8 JSON without duplicate keys.`);
  requireThat(hasFields(record, ['schemaVersion', 'kind', ...fields]) && record.schemaVersion === 1 &&
    record.kind === kind, `Invalid ${kind} fields.`);
  return record;
}

function readPlan(bytes) {
  const plan = parseRecord(bytes, 'document-accessibility-plan', ['standard', 'scope', 'required']);
  requireThat(['WCAG 2.0', 'WCAG 2.1', 'WCAG 2.2'].includes(plan.standard),
    'Plan must name a supported explicit standard version: WCAG 2.0, WCAG 2.1, or WCAG 2.2.');
  requireThat(text(plan.scope, 240) && Array.isArray(plan.required) &&
    plan.required.length >= 2 && plan.required.length <= 64, 'Invalid plan scope or check count.');
  const checks = new Map();
  const targets = new Set();
  const methods = new Set();
  for (const check of plan.required) {
    requireThat(hasFields(check, ['id', 'method', 'criterion', 'locator']) && id(check.id) &&
      ['manual', 'automated'].includes(check.method) && text(check.criterion, 240) && text(check.locator, 240),
    'Invalid plan check.');
    const target = JSON.stringify([check.method, check.criterion, check.locator]);
    requireThat(!checks.has(check.id) && !targets.has(target), 'Duplicate plan check ID or target.');
    checks.set(check.id, check);
    targets.add(target);
    methods.add(check.method);
  }
  requireThat(methods.size === 2, 'Plan must declare manual and automated checks.');
  return { plan, checks };
}

function readReceipts(bytes, checks, artifactSha256, planSha256) {
  const run = parseRecord(bytes, 'document-accessibility-receipts', ['artifactSha256', 'planSha256', 'receipts']);
  requireThat(run.artifactSha256 === artifactSha256 && run.planSha256 === planSha256,
    'Stale receipt binding: the artifact or plan differs from the reviewed bytes.');
  requireThat(Array.isArray(run.receipts) && run.receipts.length <= checks.size, 'Invalid receipt count.');
  const receipts = new Map();
  for (const row of run.receipts) {
    requireThat(hasFields(row, ['id', 'locator', 'result', 'environment', 'note', 'severity', 'remediation']) &&
      checks.has(row.id) && !receipts.has(row.id), 'Invalid, unknown, or duplicate receipt ID.');
    const check = checks.get(row.id);
    requireThat(row.locator === check.locator && ['pass', 'fail', 'not-run', 'scan-failed'].includes(row.result) &&
      (row.result !== 'scan-failed' || check.method === 'automated') &&
      (row.result === 'not-run' ? row.environment === null : text(row.environment, 240)) && text(row.note, 400) &&
      (row.result === 'fail' ? ['low', 'medium', 'high', 'critical'].includes(row.severity) && text(row.remediation, 400) :
        row.severity === null && row.remediation === null), 'Invalid receipt location, result, or evidence.');
    receipts.set(row.id, row);
  }
  requireThat(receipts.size === checks.size, 'Missing required receipt; record an explicit not-run when appropriate.');
  return receipts;
}

function draft(args) {
  const [artifactPath, planPath, receiptsPath, briefPath, briefPin] = args;
  requireThat(args.length === 5 && digest(briefPin),
    'Usage: draft-accessibility-statement.mjs ARTIFACT PLAN RECEIPTS BRIEF RETAINED_BRIEF_SHA256');
  const briefBytes = snapshot(briefPath, recordLimit, 'Statement brief');
  requireThat(hash(briefBytes) === briefPin, 'Retained statement brief digest mismatch.');
  const brief = parseRecord(briefBytes, 'accessibility-statement-brief',
    ['artifactSha256', 'planSha256', 'receiptsSha256', 'annexCheckIds', 'feedback']);
  requireThat([brief.artifactSha256, brief.planSha256, brief.receiptsSha256].every(digest), 'Invalid brief pins.');
  const feedback = brief.feedback;
  requireThat((hasFields(feedback, ['owner']) && text(feedback.owner, 160)) ||
    (hasFields(feedback, ['route']) && text(feedback.route, 160)), 'Declare exactly one feedback owner or route.');
  const annexIds = brief.annexCheckIds;
  requireThat(Array.isArray(annexIds) && annexIds.length > 0 && annexIds.length <= 64 &&
    annexIds.every(id) && new Set(annexIds).size === annexIds.length, 'Declare distinct untested annex check IDs.');

  function pinnedSnapshot(path, limit, label, expected) {
    const bytes = snapshot(path, limit, label);
    requireThat(hash(bytes) === expected, `Stale ${label}: digest does not match the retained statement brief.`);
    return bytes;
  }
  pinnedSnapshot(artifactPath, artifactLimit, 'artifact', brief.artifactSha256);
  const { plan, checks } = readPlan(pinnedSnapshot(planPath, recordLimit, 'plan', brief.planSha256));
  const receipts = readReceipts(pinnedSnapshot(receiptsPath, recordLimit, 'receipts', brief.receiptsSha256),
    checks, brief.artifactSha256, brief.planSha256);
  requireThat(annexIds.every(checkId => receipts.get(checkId)?.result === 'not-run'),
    'Each declared untested annex check needs an explicit not-run receipt.');
  const annex = new Set(annexIds);
  const reviewedChecks = [...checks.values()].map(check => {
    const receipt = receipts.get(check.id);
    return { ...check, ...(annex.has(check.id) ? { area: 'annex' } : {}),
      status: { pass: 'check-passed', fail: 'known-barrier', 'not-run': 'untested', 'scan-failed': 'scan-failed' }[receipt.result],
      ...(receipt.result === 'pass' ? {} : { recordedObservation: receipt.note }),
      ...(receipt.result === 'fail' ? { severity: receipt.severity } : {}) };
  });
  requireThat(reviewedChecks.some(check => check.status === 'known-barrier'), 'No known barrier in the pinned review.');

  return { schemaVersion: 1, kind: 'accessibility-statement-draft', status: 'local-draft', disclaimer,
    statement: { standard: plan.standard, declaredScope: plan.scope,
      limitation: 'Only the listed checks on the pinned artifact are described. Untested checks, including the listed annex scope, and failed scans provide no passing evidence. Content and checks not listed were not assessed by this draft.',
      reviewedChecks, declaredFeedback: feedback },
    pins: { artifactSha256: brief.artifactSha256, planSha256: brief.planSha256,
      receiptsSha256: brief.receiptsSha256, briefSha256: briefPin } };
}

try {
  console.log(JSON.stringify(draft(process.argv.slice(2)), null, 2));
} catch (error) {
  console.log(JSON.stringify({ schemaVersion: 1, status: 'invalid-evidence', disclaimer, error: error.message }, null, 2));
  process.exitCode = 2;
}

import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, parse, resolve, sep } from 'node:path';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const text = (value, max = 240) => typeof value === 'string' && value.length > 0 && value.length <= max &&
  value === value.trim() && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const token = value => text(value, 80) && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(value);
const methods = ['manual', 'automated'];
const states = ['pass', 'fail', 'not-run', 'scan-failed'];
const severities = ['low', 'medium', 'high', 'critical'];
const rationale = 'Receipt reconciliation only; no accessibility, conformance, or release determination.';
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function requireThat(ok, message) { if (!ok) throw new Error(message); }

// This preflight assumes a quiescent, trusted local directory, not hostile concurrent changes.
function readBounded(path, limit, label) {
  const invalid = `${label}: expected a readable, bounded local regular file without symlink components.`;
  try {
    requireThat(path && !/^[\\/]{2}/.test(path), invalid);
    const absolute = resolve(path);
    const root = parse(absolute).root;
    if (process.platform === 'win32') {
      requireThat(/^[A-Za-z]:\\$/.test(root) && !/^[A-Za-z]:(?![\\/])/.test(path), invalid);
      const unsafeSegment = /[:?*<>|"\x00-\x1f]|[ .]$|^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$) *(?:\.|$)/i;
      requireThat(!absolute.slice(root.length).split(sep).some(part => unsafeSegment.test(part)), invalid);
    }
    requireThat(absolute !== root, invalid);
    const parents = [];
    for (let parent = dirname(absolute); parent !== root; parent = dirname(parent)) parents.push(parent);
    for (const parent of parents.reverse()) requireThat(lstatSync(parent).isDirectory(), invalid);
    requireThat(lstatSync(absolute).isFile(), invalid);
    const fd = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = fstatSync(fd);
      requireThat(stat.isFile() && stat.size > 0 && stat.size <= limit, invalid);
      const bytes = Buffer.alloc(stat.size + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const count = readSync(fd, bytes, offset, bytes.length - offset, null);
        if (!count) break;
        offset += count;
      }
      requireThat(offset === stat.size, invalid);
      return bytes.subarray(0, offset);
    } finally { closeSync(fd); }
  } catch { throw new Error(invalid); }
}

function fields(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function record(bytes, kind, keys) {
  let value;
  let source;
  let canonical;
  try {
    source = utf8.decode(bytes);
    value = JSON.parse(source);
    canonical = `${JSON.stringify(value, null, 2)}\n`;
  } catch { throw new Error(`Invalid ${kind} JSON.`); }
  // Exact round-trip rejects duplicate keys (including escaped spellings) at every depth.
  requireThat(source === canonical, `${kind}: expected generated UTF-8 JSON without duplicate keys.`);
  requireThat(fields(value, ['schemaVersion', 'kind', ...keys]) && value.schemaVersion === 1 &&
    value.kind === kind, `Invalid ${kind} fields.`);
  return value;
}

function readPlan(bytes) {
  const plan = record(bytes, 'document-accessibility-plan', ['standard', 'scope', 'required']);
  requireThat(text(plan.standard) && text(plan.scope) && Array.isArray(plan.required) &&
    plan.required.length >= 2 && plan.required.length <= 64, 'Invalid accessibility plan.');
  const checks = new Map();
  const targets = new Set();
  for (const check of plan.required) {
    requireThat(fields(check, ['id', 'method', 'criterion', 'locator']) && token(check.id) &&
      methods.includes(check.method) && text(check.criterion) && text(check.locator), 'Invalid required check.');
    const target = JSON.stringify([check.method, check.criterion, check.locator]);
    requireThat(!checks.has(check.id) && !targets.has(target), 'Duplicate required check ID or target.');
    checks.set(check.id, check);
    targets.add(target);
  }
  requireThat(methods.every(method => plan.required.some(check => check.method === method)),
    'Plan must declare required manual and automated checks.');
  return { plan, checks };
}

function readRun(bytes, checks) {
  const run = record(bytes, 'document-accessibility-receipts', ['artifactSha256', 'planSha256', 'receipts']);
  requireThat(digest(run.artifactSha256) && digest(run.planSha256) && Array.isArray(run.receipts) &&
    run.receipts.length <= checks.size, 'Invalid receipt bindings or count.');
  const receipts = new Map();
  for (const row of run.receipts) {
    requireThat(fields(row, ['id', 'locator', 'result', 'environment', 'note', 'severity', 'remediation']) &&
      checks.has(row.id) && !receipts.has(row.id), 'Invalid, unknown, or duplicate receipt ID.');
    const check = checks.get(row.id);
    requireThat(row.locator === check.locator && states.includes(row.result) &&
      (row.result !== 'scan-failed' || check.method === 'automated') &&
      (row.result === 'not-run' ? row.environment === null : text(row.environment)) && text(row.note, 400) &&
      (row.result === 'fail' ? severities.includes(row.severity) && text(row.remediation, 400) :
        row.severity === null && row.remediation === null), 'Invalid receipt location, result, or evidence.');
    receipts.set(row.id, row);
  }
  return { ...run, receipts };
}

function outcomes(checks, run, artifactSha256, planSha256) {
  const bindingCurrent = run.artifactSha256 === artifactSha256 && run.planSha256 === planSha256;
  const results = Array.from(checks.values(), check => {
    const row = run.receipts.get(check.id);
    return { ...check, result: bindingCurrent && row ? row.result : 'not-run',
      evidenceStatus: !row ? 'missing' : bindingCurrent ? 'bound' : 'stale',
      reportedResult: row?.result ?? null, environment: row?.environment ?? null, note: row?.note ?? null,
      severity: row?.severity ?? null, remediation: row?.remediation ?? null };
  });
  return { artifactSha256, recordedArtifactSha256: run.artifactSha256, recordedPlanSha256: run.planSha256,
    bindingCurrent, coverage: { required: results.length,
      tested: results.filter(row => row.result === 'pass' || row.result === 'fail').length,
      ...Object.fromEntries(states.map(state => [state, results.filter(row => row.result === state).length])) }, results };
}

function reconcile(baseline, current) {
  const grouped = new Map();
  for (let i = 0; i < current.results.length; i++) {
    const { criterion, locator } = current.results[i];
    const key = JSON.stringify([criterion, locator]);
    if (!grouped.has(key)) grouped.set(key, { id: sha256(key), criterion, locator, indexes: [] });
    grouped.get(key).indexes.push(i);
  }
  const findings = [];
  for (const { indexes, ...finding } of grouped.values()) {
    const prior = indexes.map(i => baseline.results[i]);
    const latest = indexes.map(i => current.results[i]);
    const baselineCheckIds = prior.filter(row => row.result === 'fail').map(row => row.id);
    const currentCheckIds = latest.filter(row => row.result === 'fail').map(row => row.id);
    if (!baselineCheckIds.length && !currentCheckIds.length) continue;
    const resolved = baselineCheckIds.length > 0 && baseline.artifactSha256 !== current.artifactSha256 &&
      latest.every(row => row.result === 'pass');
    const change = resolved ? 'resolved' : baselineCheckIds.length ? 'carried' :
      baseline.artifactSha256 !== current.artifactSha256 && prior.every(row => row.result === 'pass') ?
        'introduced' : 'newly-recorded';
    findings.push({ ...finding, status: resolved ? 'resolved' : 'open', change, baselineCheckIds, currentCheckIds });
  }
  return findings;
}

function verify(args) {
  const [candidatePath, baselinePath, planPath, baselineReceiptPath, currentReceiptPath, planPin, baselinePin] = args;
  requireThat(args.length === 7 && digest(planPin) && digest(baselinePin),
    'Usage: check-document-accessibility-retest.mjs CANDIDATE BASELINE PLAN BASELINE_RECEIPTS CURRENT_RECEIPTS RETAINED_PLAN_SHA256 RETAINED_BASELINE_RECEIPTS_SHA256');
  const readRecord = (path, label) => readBounded(path, 65_536, label);
  const planBytes = readRecord(planPath, 'Plan');
  const planSha256 = sha256(planBytes);
  requireThat(planSha256 === planPin, 'Retained plan digest mismatch.');
  const baselineBytes = readRecord(baselineReceiptPath, 'Baseline receipts');
  const baselineReceiptSha256 = sha256(baselineBytes);
  requireThat(baselineReceiptSha256 === baselinePin, 'Retained baseline receipt digest mismatch.');
  const currentBytes = readRecord(currentReceiptPath, 'Current receipts');
  const { plan, checks } = readPlan(planBytes);
  const baselineRun = readRun(baselineBytes, checks);
  const currentRun = readRun(currentBytes, checks);
  const artifactLimit = 8 * 1024 * 1024;
  const baseline = outcomes(checks, baselineRun, sha256(readBounded(baselinePath, artifactLimit, 'Baseline artifact')), planSha256);
  const current = outcomes(checks, currentRun, sha256(readBounded(candidatePath, artifactLimit, 'Candidate artifact')), planSha256);
  const findings = reconcile(baseline, current);
  const blockers = [];
  if (!baseline.bindingCurrent) blockers.push({ code: 'stale-baseline-binding' });
  if (!current.bindingCurrent) blockers.push({ code: 'stale-current-binding' });
  for (const { id, result } of current.results) {
    if (result !== 'pass') blockers.push({ code: `required-check-${result}`, id });
  }
  for (const { id, status } of findings) if (status === 'open') blockers.push({ code: 'open-finding', id });
  return { schemaVersion: 1, status: blockers.length ? 'blocked' : 'recorded-retest-reconciled',
    rationale, standard: plan.standard, scope: plan.scope, planSha256, baselineReceiptSha256,
    currentReceiptSha256: sha256(currentBytes), baseline, current, findings, blockers };
}

try {
  const result = verify(process.argv.slice(2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.blockers.length ? 1 : 0;
} catch (error) {
  console.log(JSON.stringify({ schemaVersion: 1, status: 'invalid-evidence', rationale, error: error.message }, null, 2));
  process.exitCode = 2;
}

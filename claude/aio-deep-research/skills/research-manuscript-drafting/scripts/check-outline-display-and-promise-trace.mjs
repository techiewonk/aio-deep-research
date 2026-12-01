import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-manuscript-plan.mjs', import.meta.url));
const maxBytes = 256 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && value.length === 64;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const nullableId = value => value === null || id(value);
const line = value => typeof value === 'string' && value.length > 0 && value.length <= 1000 &&
  value === value.trim() && !/[\x00-\x1f\x7f`]/.test(value) && Buffer.from(value).toString('utf8') === value;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function readLocal(path) {
  const before = lstatSync(path);
  requireThat(before.isFile(), 'Select regular local files, not links or directories.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && before.dev === stat.dev && before.ino === stat.ino && stat.size <= maxBytes,
      'Select stable regular local files up to 256 KiB each.');
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const n = readSync(fd, bytes, length, bytes.length - length, null);
      if (!n) break;
      length += n;
    }
    const after = fstatSync(fd);
    requireThat(length === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs &&
      after.ctimeMs === stat.ctimeMs, 'Input changed while reading.');
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function fields(value, names, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
    `Invalid ${label} fields.`);
}

function record(bytes) {
  const raw = decode(bytes);
  const value = JSON.parse(raw);
  const stack = [];
  for (const [token, key] of raw.matchAll(/("(?:\\.|[^"\\])*"(?=\s*:))|"(?:\\.|[^"\\])*"|[{}\[\]]/gs)) {
    if (key !== undefined) {
      const name = JSON.parse(key);
      requireThat(!stack.at(-1).has(name), 'Duplicate JSON object key.');
      stack.at(-1).add(name);
    } else if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
  }
  fields(value, ['kind', 'schemaVersion', 'manuscriptPlanSha256', 'artifacts', 'displayBindings', 'opening', 'promises'], 'trace');
  requireThat(value.kind === 'outline-display-and-promise-trace' && value.schemaVersion === 1 &&
    digest(value.manuscriptPlanSha256), 'Expected an outline-display-and-promise-trace version 1 and a plan digest.');
  return value;
}

function pin(span, label) {
  fields(span, ['start', 'end', 'sha256'], label);
  requireThat(Number.isSafeInteger(span.start) && Number.isSafeInteger(span.end) &&
    span.start >= 0 && span.end > span.start && span.end <= maxBytes && digest(span.sha256), `Invalid ${label} byte span.`);
}

function matches(bytes, span) {
  if (span.end > bytes.length) return false;
  const slice = bytes.subarray(span.start, span.end);
  try { decode(slice); } catch { return false; }
  return sha(slice) === span.sha256;
}

const sameSpan = (a, b) => a.start === b.start && a.end === b.end && a.sha256 === b.sha256;
const overlaps = (a, b) => a.start < b.end && b.start < a.end;

function index(rows, min, max, key, label) {
  requireThat(Array.isArray(rows) && rows.length >= min && rows.length <= max, `Invalid ${label} count.`);
  const out = new Map();
  for (const row of rows) {
    const value = row?.[key];
    requireThat(id(value) && !out.has(value), `Invalid or duplicate ${label} ID.`);
    out.set(value, row);
  }
  return out;
}

function readAssembly(bytes, sectionIds) {
  const sections = new Map();
  let current;
  for (const text of decode(bytes).split(/\r?\n/)) {
    requireThat(!/^\s*(?:`{3,}|~{3,})/.test(text), 'Use assembled prose without fenced blocks.');
    if (text.startsWith('## ')) {
      const sectionId = text.slice(3);
      requireThat(sectionIds.has(sectionId) && !sections.has(sectionId), 'Unknown or repeated assembled section heading.');
      current = [];
      sections.set(sectionId, current);
    } else if (text.trim()) {
      requireThat(current, 'Place assembled prose under an exact section heading.');
      current.push(text);
    }
  }
  return sections;
}

function check(tracePath, planPath, claimsPath, sourcePath, reviewPath, assembledPath, reviewedTraceSha256) {
  const traceBytes = readLocal(tracePath);
  const traceSha256 = sha(traceBytes);
  const trace = record(traceBytes);
  if (assembledPath !== undefined) {
    requireThat(digest(reviewedTraceSha256) && traceSha256 === reviewedTraceSha256, 'Reviewed trace digest does not match the supplied trace bytes.');
  }
  const child = spawnSync(process.execPath, [checker, planPath, claimsPath, sourcePath, reviewPath],
    { encoding: 'utf8', shell: false, timeout: 10000, maxBuffer: 16 * 1024 * 1024 });
  if (child.error) throw child.error;
  requireThat([0, 1].includes(child.status) && !child.stderr, child.stderr.trim() || 'Manuscript plan checker failed.');
  const base = JSON.parse(child.stdout);
  requireThat(trace.manuscriptPlanSha256 === base.planSha256, 'Manuscript plan revision does not match trace.');
  const claims = readLocal(claimsPath);
  const source = readLocal(sourcePath);
  requireThat(sha(claims) === base.claimFileSha256 && sha(source) === base.sourceFileSha256,
    'Claim or source bytes changed after checking the plan.');
  const sectionIds = new Set(base.sections.map(section => section.id));
  const findings = [...base.findings];
  const sourceCurrent = !findings.some(row => row.code === 'source-file-changed');
  const claimsCurrent = !findings.some(row => row.code === 'claim-file-changed');

  const artifacts = index(trace.artifacts, 0, 64, 'id', 'artifact');
  const held = new Set();
  const spans = [];
  for (const artifact of artifacts.values()) {
    fields(artifact, ['id', 'status', 'span'], 'artifact');
    requireThat(['current', 'obsolete'].includes(artifact.status), 'Expected current or obsolete artifact status.');
    pin(artifact.span, 'artifact');
    requireThat(!spans.some(span => overlaps(span, artifact.span)), 'Artifact spans must not overlap.');
    spans.push(artifact.span);
    if (sourceCurrent && matches(source, artifact.span)) held.add(artifact.id);
    else findings.push({ code: 'artifact-bytes-not-current', artifactId: artifact.id });
  }

  const bindings = index(trace.displayBindings, base.displays.length, base.displays.length, 'displayId', 'display binding');
  const displays = base.displays.map(display => {
    const binding = bindings.get(display.id);
    fields(binding, ['displayId', 'artifactId'], 'display binding');
    requireThat(nullableId(binding.artifactId), 'Expected a display artifact ID or null.');
    const artifact = artifacts.get(binding.artifactId) ?? null;
    const location = { displayId: display.id, sectionId: display.sectionId, owner: display.owner, artifactId: binding.artifactId };
    if (display.source !== null) {
      if (!artifact) findings.push({ code: 'display-artifact-missing', ...location });
      else {
        if (artifact.status === 'obsolete') findings.push({ code: 'display-artifact-obsolete', ...location });
        if (!held.has(artifact.id) || !sameSpan(display.source, artifact.span)) {
          findings.push({ code: 'display-artifact-pin-mismatch', ...location });
        }
      }
    } else if (binding.artifactId !== null) findings.push({ code: 'proposed-display-binding-must-be-null', ...location });
    return { ...display, artifactId: binding.artifactId, artifact };
  });

  pin(trace.opening, 'opening');
  if (!claimsCurrent || !matches(claims, trace.opening)) findings.push({ code: 'opening-bytes-not-current' });
  const promises = [...index(trace.promises, 1, 48, 'id', 'promise').values()];
  const openingSpans = [];
  const answers = new Set();
  for (const promise of promises) {
    fields(promise, ['id', 'openingSpan', 'sectionId', 'owner', 'artifactId', 'answer', 'notation'], 'promise');
    pin(promise.openingSpan, 'opening promise');
    requireThat(nullableId(promise.sectionId) && nullableId(promise.owner) && nullableId(promise.artifactId) &&
      line(promise.answer) && !promise.answer.startsWith('## ') && (promise.notation === null || line(promise.notation)),
    'Expected nullable promise IDs, a literal answer line and optional notation.');
    requireThat(!openingSpans.some(span => overlaps(span, promise.openingSpan)), 'Opening promise spans must not overlap.');
    openingSpans.push(promise.openingSpan);
    const answerKey = JSON.stringify([promise.sectionId, promise.answer]);
    requireThat(!answers.has(answerKey), 'Promise answer lines must be distinct within each section.');
    answers.add(answerKey);
    const location = { promiseId: promise.id, sectionId: promise.sectionId, owner: promise.owner, artifactId: promise.artifactId };
    if (!claimsCurrent || promise.openingSpan.start < trace.opening.start || promise.openingSpan.end > trace.opening.end ||
      !matches(claims, promise.openingSpan)) findings.push({ code: 'opening-promise-not-current', ...location });
    if (!sectionIds.has(promise.sectionId)) findings.push({ code: 'promise-section-missing', ...location });
    if (promise.owner === null) findings.push({ code: 'promise-owner-missing', ...location });
    if (!held.has(promise.artifactId) || artifacts.get(promise.artifactId).status !== 'current') {
      findings.push({ code: 'promise-support-not-current', ...location });
    }
  }

  let assembledSha256 = null;
  if (assembledPath !== undefined) {
    const bytes = readLocal(assembledPath);
    assembledSha256 = sha(bytes);
    const sections = readAssembly(bytes, sectionIds);
    for (const promise of promises) {
      const { id: promiseId, sectionId, answer, notation } = promise;
      const candidates = (sections.get(sectionId) ?? []).filter(text => text === answer ||
        (notation !== null && text.startsWith(`${answer} \``) && text.endsWith('`')));
      const location = { promiseId, sectionId };
      if (!candidates.length) findings.push({ code: 'promise-unanswered', ...location });
      else if (candidates.length > 1) findings.push({ code: 'promise-answer-ambiguous', ...location });
      if (notation !== null && candidates.some(text => text !== `${answer} \`${notation}\``)) {
        findings.push({ code: 'promise-notation-drift', ...location, expectedNotation: notation });
      }
    }
  }

  return { kind: 'outline-display-and-promise-handoff', schemaVersion: 1,
    status: findings.length ? 'not-ready' : assembledPath === undefined ? 'outline-ready' : 'assembly-trace-matched',
    traceSha256, assembledSha256, planSha256: base.planSha256, claimFileSha256: base.claimFileSha256,
    sourceFileSha256: base.sourceFileSha256, wordBudget: base.wordBudget, allocatedWords: base.allocatedWords,
    sections: base.sections, approval: base.approval, openItems: base.openItems, displays, opening: trace.opening,
    promises: promises.map(row => ({ ...row, artifact: artifacts.get(row.artifactId) ?? null })), findings };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 5 || args.length === 7,
    'Usage: check-outline-display-and-promise-trace.mjs TRACE PLAN CLAIMS SOURCE REVIEW [ASSEMBLED REVIEWED_TRACE_SHA256]');
  const report = check(...args);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.findings.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}

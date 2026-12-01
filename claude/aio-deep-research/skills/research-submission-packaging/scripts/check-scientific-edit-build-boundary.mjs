import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const buildChecker = fileURLToPath(new URL('./check-manuscript-build.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/.test(value);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };

function read(path) {
  requireThat(lstatSync(path).isFile(), 'Expected a regular file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    requireThat(stat.isFile() && size > 0 && size <= 65_536, 'Expected a nonempty regular evidence file up to 64 KiB.');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) break;
      offset += n;
    }
    requireThat(offset === size, 'File size changed during read.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function record(bytes, kind) {
  const text = utf8.decode(bytes);
  const row = JSON.parse(text);
  requireThat(row?.kind === kind && row.schemaVersion === 1 && text === `${JSON.stringify(row, null, 2)}\n`,
    `Expected canonical version 1 ${kind} JSON.`);
  return row;
}

function round(dir, pin) {
  requireThat(digest(pin) && lstatSync(dir).isDirectory(), 'Expected a real round directory and retained review digest.');
  const path = name => join(dir, name);
  const inputs = path('inputs');
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  const run = spawnSync(process.execPath, [buildChecker, inputs, path('manifest.json'), path('requirements.json'),
    path('recorded.log'), path('manuscript.pdf'), path('build-review.json'), pin], {
    shell: false, windowsHide: true, env, encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024,
  });
  if (run.error) throw run.error;
  requireThat([0, 1].includes(run.status) && run.stdout, 'Invalid recorded build evidence.');
  const build = JSON.parse(run.stdout);
  const manifestBytes = read(path('manifest.json'));
  requireThat(build.kind === 'manuscript-build-preflight' && build.reviewSha256 === pin &&
    build.manifestSha256 === sha(manifestBytes), 'Build evidence changed during inspection.');
  const manifest = record(manifestBytes, 'manuscript-build-inputs');
  const files = new Map(manifest.files.map(row => [row.name, row]));
  function source(name) {
    const bytes = read(join(inputs, name));
    requireThat(files.get(name)?.role === 'section' && files.get(name).sha256 === sha(bytes), `${name}: source must match the round manifest.`);
    utf8.decode(bytes);
    return bytes;
  }
  return { build, files, section: source('section.tex'), appendix: source('appendix.tex') };
}

function inspect(root, pin) {
  requireThat(digest(pin) && lstatSync(root).isDirectory(), 'Expected a real evidence directory and a retained boundary digest.');
  const bytes = read(join(root, 'boundary.json'));
  requireThat(sha(bytes) === pin, 'Retained boundary digest mismatch.');
  const input = record(bytes, 'scientific-edit-build-boundary');
  const baseline = round(join(root, 'baseline'), input.baselineReviewSha256);
  const candidate = round(join(root, 'candidate'), input.candidateReviewSha256);
  const { start, before, after } = input.approvedTextPatch ?? {};
  requireThat(Number.isSafeInteger(start) && start >= 0 && typeof before === 'string' && before.length > 0 &&
    typeof after === 'string' && before !== after && before.isWellFormed() && after.isWellFormed() &&
    !/[\r\n]/.test(before + after), 'Expected one declared wording-only patch on a single line.');
  const end = start + Buffer.byteLength(before);
  requireThat(end <= baseline.section.length && baseline.section.subarray(start, end).equals(Buffer.from(before)),
    'Approved wording does not match the pinned baseline at the byte offset.');
  const approvedSection = Buffer.concat([baseline.section.subarray(0, start), Buffer.from(after), baseline.section.subarray(end)]);
  const changedInputs = [...new Set([...baseline.files.keys(), ...candidate.files.keys()])]
    .filter(name => name !== 'section.tex' && (baseline.files.get(name)?.sha256 !== candidate.files.get(name)?.sha256 ||
      baseline.files.get(name)?.role !== candidate.files.get(name)?.role));
  const scopeFindings = changedInputs.map(name => ({ code: 'input-outside-approved-scope', name }));
  if (!candidate.section.equals(approvedSection)) scopeFindings.push({ code: 'section-outside-approved-patch', name: 'section.tex' });
  const { theoremStart } = input;
  requireThat(Number.isSafeInteger(theoremStart) && theoremStart >= end && theoremStart < baseline.section.length &&
    baseline.section[theoremStart - 1] === 0x0a, 'Expected a protected theorem suffix beginning on a line after the approved patch.');
  const candidateTheoremStart = theoremStart + Buffer.byteLength(after) - Buffer.byteLength(before);
  const statementPairs = [
    ['section.tex', baseline.section.subarray(theoremStart), candidate.section.subarray(candidateTheoremStart)],
    ['appendix.tex', baseline.appendix, candidate.appendix],
  ].map(([name, original, revised]) => ({ name, baselineSha256: sha(original), candidateSha256: sha(revised),
    status: original.equals(revised) ? 'unchanged' : 'statement-mismatch' }));
  const restatement = { status: statementPairs.some(row => row.status === 'statement-mismatch') ? 'statement-mismatch' : 'unchanged',
    statements: statementPairs };
  const rounds = Object.fromEntries(Object.entries({ baseline, candidate }).map(([label, { build }]) => {
    const observation = input.renderReviews?.[label] ?? null;
    let render = { status: 'not-run', finding: null };
    if (observation !== null) {
      requireThat(digest(observation.outputSha256) && ['no-clipping-observed', 'clipped-table'].includes(observation.result) &&
        typeof observation.tool === 'string' && observation.tool.trim() && typeof observation.locator === 'string' && observation.locator.trim() &&
        typeof observation.note === 'string' && observation.note.trim(), 'Invalid table render observation.');
      const current = build.output.status === 'matches-recorded-build' && observation.outputSha256 === build.output.sha256;
      render = { status: current ? observation.result : 'stale-render-review',
        finding: current && observation.result === 'clipped-table' ? observation : null };
    }
    return [label, { build, render }];
  }));
  requireThat(input.renderReviews === undefined || (input.renderReviews && typeof input.renderReviews === 'object' &&
    !Array.isArray(input.renderReviews) && Object.keys(input.renderReviews).every(key => Object.hasOwn(rounds, key))),
  'Render reviews must name baseline or candidate.');
  const buildPair = baseline.build.manifestSha256 !== candidate.build.manifestSha256 &&
    baseline.build.logSha256 !== candidate.build.logSha256 && !!baseline.build.output.sha256 &&
    !!candidate.build.output.sha256 && baseline.build.output.sha256 !== candidate.build.output.sha256 ? 'distinct' : 'not-distinct';
  const ready = buildPair === 'distinct' && !scopeFindings.length && restatement.status === 'unchanged' &&
    Object.values(rounds).every(({ build, render }) => build.status === 'recorded-build-checks-current' && render.status === 'no-clipping-observed');
  return { schemaVersion: 1, kind: 'checked-scientific-edit-build-boundary', status: ready ? 'recorded-checks-current' : 'blocked',
    boundarySha256: pin, buildPair, rounds, scope: { status: scopeFindings.length ? 'failed' : 'matches-approved-patch', findings: scopeFindings },
    restatement, limits: 'Exact listed bytes and declared review only. Does not interpret theorem meaning, compile, render, authenticate approval, or submit.' };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 2, 'Usage: check-scientific-edit-build-boundary.mjs EVIDENCE_DIR RETAINED_BOUNDARY_SHA256');
  const result = inspect(...args);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status === 'blocked' ? 1 : 0;
} catch (error) {
  console.error(`Invalid scientific edit build evidence: ${error.message}`);
  process.exitCode = 2;
}

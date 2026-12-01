import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { reviewScripts } from './check-pinned-interface-and-dependency-review.mjs';

export function loadFixture() {
  const text = readFileSync(new URL('../assets/scoped-script-transform-and-ci-review.md', import.meta.url), 'utf8');
  const [block, extra] = text.matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm);
  if (!block || extra) throw new Error('Expected one fictional review fixture');
  return JSON.parse(block[1]);
}

const sourceLines = source => source.replace(/\r?\n$/, '').split(/\r?\n/);
const sha256 = source => createHash('sha256').update(source).digest('hex');
const location = (revision, path, line) => `${revision}#${path}:${line}`;

function scopedScripts(revision, { declared, excluded }) {
  const paths = [...declared.map(row => row.path), ...excluded];
  if (new Set(paths).size !== paths.length) throw new Error('Script scope must not overlap');
  const receipts = declared.map(({ path, source }) => {
    const lines = sourceLines(source);
    const [prior] = reviewScripts([{ path, source: lines, revision, runtime: 'not-run' }]).receipts;
    const code = lines.map((text, i) => ({ text: text.trim(), line: i + 1 }))
      .filter(({ text }) => text && !text.startsWith('#'));
    const parameter = /^\w+ <- function\((\w+)\) \{$/.exec(code[0]?.text)?.[1];
    const factorArg = /^return\(as\.numeric\(factor\((\w+)\)\)\)$/.exec(code[1]?.text)?.[1];
    const scope = { revision, sha256: sha256(source), checks: { seed: 'not-run' } };
    if (!parameter || factorArg !== parameter || code.length !== 3 || code[2].text !== '}') {
      return { ...prior, ...scope };
    }
    const at = location(revision, path, code[1].line);
    return { path, ...scope, status: 'findings', runtime: 'not-run', location: at, findings: [{
      id: 'implicit-factor-recode', severity: 'blocking', location: at,
      evidence: 'The numeric cast returns factor level codes rather than the original label values.',
    }] };
  });
  receipts.push(...excluded.map(path => ({ path, status: 'uninspected', runtime: 'not-run' })));
  const inspected = receipts.filter(row => row.status !== 'uninspected');
  const severity = { blocking: 0, advisory: 0 };
  for (const row of inspected) for (const finding of row.findings) severity[finding.severity]++;
  return { receipts, inspected: inspected.length, severity };
}

function transformReview(revision, { path, source, columns, groups }) {
  const lines = sourceLines(source);
  const scope = { path, revision, sha256: sha256(source), nativeExecution: 'not-run' };
  const primary = /^    data\.frame\(([a-z]+) = length\(values\), ([a-z]+) = sum\(values\)\),$/.exec(lines[2]);
  const fallback = /^    error = function\(e\) data\.frame\(([a-z]+) = length\(values\), ([a-z]+) = 0\)$/.exec(lines[3]);
  const rethrows = lines[3] === '    error = function(e) stop(e)';
  if (lines.length !== 6 || lines[0] !== 'summarize <- function(values) {' || lines[1] !== '  tryCatch('
    || lines[4] !== '  )' || lines[5] !== '}' || !primary || (!fallback && !rethrows)
    || primary[1] === primary[2] || (fallback && fallback[1] === fallback[2])) {
    return { ...scope, status: 'unassessed' };
  }

  // Deliberately implement only sum on the small toy numeric/character vectors, never eval R text.
  function runModel(values) {
    const numeric = Array.isArray(values) && values.every(Number.isSafeInteger);
    const character = Array.isArray(values) && values.length > 0 && values.every(x => typeof x === 'string');
    if (!numeric && !character) throw new Error('Outside the toy vector model');
    if (character) {
      const error = 'sum-requires-numeric-values';
      return { error, returned: fallback ? { [fallback[1]]: values.length, [fallback[2]]: 0 } : null };
    }
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isSafeInteger(total)) throw new Error('Outside the toy sum range');
    return { error: null, returned: { [primary[1]]: values.length, [primary[2]]: total } };
  }

  const trials = Object.entries(groups).map(([group, values]) => {
    const { error, returned } = runModel(values);
    const actual = returned === null ? null : Object.keys(returned);
    return { group, error, returned, columns: actual,
      contract: actual === null ? 'no-return' : actual.length === columns.length && actual.every((key, i) => key === columns[i])
        ? 'matches' : 'mismatch' };
  });
  const findings = trials.flatMap(row => {
    if (!row.error || row.contract !== 'matches' || row.returned[fallback[2]] !== 0) return [];
    return [{ id: 'error-masked-as-valid-zero', severity: 'blocking', group: row.group,
      locations: [3, 4].map(line => location(revision, path, line)) }];
  });
  return { ...scope, status: 'modeled', trials, findings };
}

function workflowReview(revision, { path, source }) {
  const lines = sourceLines(source);
  const scope = { revision, path, sha256: sha256(source), execution: 'not-run' };
  const unknown = { ...scope, status: 'unassessed', jobs: [], findings: [] };
  if (!/^name: [A-Za-z ]+$/.test(lines[0]) || lines[1] !== 'on:' || lines[2] !== '  pull_request:' || lines[3] !== 'jobs:') return unknown;
  const jobs = [];
  for (let i = 4; i < lines.length; i += 6) {
    const id = /^  ([a-z][a-z0-9-]*):$/.exec(lines[i])?.[1];
    const permission = /^      contents: (read|write)$/.exec(lines[i + 4])?.[1];
    if (!id || jobs.some(job => job.id === id) || !/^    name: [A-Za-z ]+$/.test(lines[i + 1])
      || lines[i + 2] !== '    runs-on: ubuntu-latest' || lines[i + 3] !== '    permissions:'
      || !permission || lines[i + 5] !== '    steps: []') return unknown;
    jobs.push({ id, permission, execution: 'not-run',
      jobLocation: location(revision, path, i + 1), permissionLocation: location(revision, path, i + 5) });
  }
  if (!jobs.length) return unknown;
  const event = { name: 'pull_request', trust: 'untrusted', location: location(revision, path, 3) };
  const findings = jobs.filter(job => job.permission === 'write').map(job => ({ id: 'write-on-untrusted-event',
    severity: 'blocking', job: job.id, locations: [event.location, job.jobLocation, job.permissionLocation] }));
  return { ...scope, status: 'statically-reviewed', event, jobs, findings };
}

export function reviewPacket({ revision, scripts, transform, workflow }) {
  if (typeof revision !== 'string' || !revision.trim()) throw new Error('A fixture revision is required');
  return { scripts: scopedScripts(revision, scripts), transform: transformReview(revision, transform),
    workflow: workflowReview(revision, workflow) };
}

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const limit = 128 * 1024;
const compare = fileURLToPath(new URL('../../research-claim-audit/scripts/check-reported-values.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = s => typeof s === 'string' && /^[a-f0-9]{64}(?![\s\S])/.test(s);
const id = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}(?![\s\S])/.test(s);
const locator = s => typeof s === 'string' && s.length <= 200 && s.startsWith('/') && !/[\s\p{C}]/u.test(s);
const date = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const shape = (obj, fields) => obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === fields.length && fields.every(key => Object.hasOwn(obj, key));

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function parse(text) {
  // Check syntax first, then check decoded member names before using any parsed values.
  const data = JSON.parse(text);
  const levels = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]/g)) {
    const token = match[0];
    if (token === '{' || token === '[') {
      levels.push(token === '{' ? new Set() : null);
      requireThat(levels.length <= 12, 'JSON nesting exceeds 12 levels.');
    } else if (token === '}' || token === ']') levels.pop();
    else if (levels.at(-1) && /^\s*:/.test(text.slice(match.index + token.length))) {
      const keys = levels.at(-1);
      const key = JSON.parse(token);
      requireThat(!keys.has(key), 'Duplicate JSON key.');
      keys.add(key);
    }
  }
  return data;
}

function evidence(raw) {
  requireThat(typeof raw === 'string' && Buffer.byteLength(raw) <= 48 * 1024, 'Expected bounded local evidence bytes.');
  const data = parse(raw);
  requireThat(shape(data, ['kind', 'schemaVersion', 'sourceId', 'revision', 'replacesSha256', 'counts']) &&
    data.kind === 'synthetic-count-evidence' && data.schemaVersion === 1 && id(data.sourceId) && id(data.revision) &&
    (data.replacesSha256 === null || digest(data.replacesSha256)), 'Invalid evidence revision.');
  const counts = index(data.counts, 'claimId', row => shape(row, ['claimId', 'metricId', 'locator', 'unit', 'value']) &&
    id(row.metricId) && locator(row.locator) && id(row.unit) && typeof row.value === 'string' && /^(?:0|[1-9]\d{0,14})(?![\s\S])/.test(row.value),
  'Invalid or duplicate evidence count.');
  requireThat(new Set([...counts.values()].map(row => row.locator)).size === counts.size, 'Evidence locators must be unique within a revision.');
  return { data, counts, sha256: sha(raw) };
}

function index(rows, key, valid, error) {
  requireThat(Array.isArray(rows) && rows.length > 0 && rows.length <= 64, error);
  const entries = new Map();
  for (const row of rows) {
    requireThat(id(row?.[key]) && !entries.has(row[key]) && valid(row), error);
    entries.set(row[key], row);
  }
  return entries;
}

function numericFindings(worklist) {
  const bytes = JSON.stringify(worklist);
  const result = spawnSync(process.execPath, [compare], { input: bytes, encoding: 'utf8', timeout: 5000, maxBuffer: 128 * 1024, windowsHide: true });
  requireThat(!result.error && !result.signal && !result.stderr && [0, 1].includes(result.status) && result.stdout,
    'Reported-values check did not return a receipt.');
  const receipt = parse(result.stdout);
  requireThat(receipt.schemaVersion === 1 && receipt.inputSha256 === sha(bytes) &&
    receipt.manuscriptSha256 === worklist.manuscriptSha256 && receipt.resultsSha256 === worklist.resultsSha256 &&
    Array.isArray(receipt.findings) && receipt.status === (result.status ? 'discrepancies-recorded' : 'declared-values-match') &&
    Boolean(receipt.findings.length) === Boolean(result.status), 'Invalid reported-values receipt.');
  const occurrences = new Set(worklist.observed.map(row => row.id));
  const mismatches = new Set();
  for (const finding of receipt.findings) {
    requireThat(occurrences.delete(finding.occurrenceId) && finding.metricId === finding.occurrenceId && finding.location === 'prose' &&
      finding.issues?.length === 1 && finding.issues[0] === 'displayValue', 'Unexpected reported-values finding.');
    mismatches.add(finding.occurrenceId);
  }
  return { mismatches, worklistSha256: receipt.inputSha256 };
}

function handoff(input, inputSha256) {
  requireThat(shape(input, ['schemaVersion', 'kind', 'publication', 'notBefore', 'asOf', 'priorEvidence', 'currentEvidence', 'reports']) &&
    input.schemaVersion === 1 && input.kind === 'synthetic-monitoring-ledger' &&
    shape(input.publication, ['id', 'revision', 'evidenceSha256']) && id(input.publication.id) && id(input.publication.revision) &&
    digest(input.publication.evidenceSha256) && date(input.notBefore) && date(input.asOf) && input.notBefore <= input.asOf,
  'Invalid local monitoring ledger.');
  const prior = evidence(input.priorEvidence);
  const current = evidence(input.currentEvidence);
  requireThat(input.publication.evidenceSha256 === prior.sha256 && prior.data.replacesSha256 === null &&
    current.data.replacesSha256 === prior.sha256 && current.data.sourceId === prior.data.sourceId && current.data.revision !== prior.data.revision,
  'Evidence revisions do not form the pinned prior-to-current chain.');
  const reports = index(input.reports, 'id', row => shape(row, ['id', 'claimId', 'claimLocator', 'checkedOn', 'confirmation']) &&
    id(row.claimId) && locator(row.claimLocator) && date(row.checkedOn) && (row.confirmation === null ||
      (shape(row.confirmation, ['sourceSha256', 'sourceLocator']) && digest(row.confirmation.sourceSha256) && locator(row.confirmation.sourceLocator))),
  'Invalid or duplicate monitoring report.');
  requireThat(new Set([...reports.values()].map(row => row.claimId)).size === reports.size, 'Only one report per claim is supported.');

  const eligible = [];
  const triage = [];
  for (const row of reports.values()) {
    const previous = prior.counts.get(row.claimId);
    const next = current.counts.get(row.claimId);
    const claim = { publicationId: input.publication.id, publicationRevision: input.publication.revision,
      claimId: row.claimId, locator: row.claimLocator, priorEvidenceSha256: prior.sha256 };
    const reason = !row.confirmation ? 'unconfirmed' :
      row.checkedOn < input.notBefore || row.checkedOn > input.asOf ? 'outside-review-window' :
      previous?.locator !== row.claimLocator ? 'claim-link-mismatch' :
      row.confirmation.sourceSha256 !== current.sha256 || next?.locator !== row.confirmation.sourceLocator ? 'current-evidence-mismatch' :
      previous.metricId !== next.metricId || previous.unit !== next.unit ? 'non-comparable-counts' : null;
    const item = { reportId: row.id, checkedOn: row.checkedOn, claim, status: 'open', reason };
    triage.push(item);
    if (reason === null) eligible.push({ item, previous, next });
  }

  const value = row => ({ metricId: row.claimId, displayValue: row.value, unit: row.unit, denominator: null });
  const checked = eligible.length ? numericFindings({ schemaVersion: 1, kind: 'reported-values-worklist',
    manuscriptSha256: prior.sha256, resultsSha256: current.sha256,
    expected: eligible.map(({ next }) => ({ ...value(next), requiredIn: ['prose'] })),
    observed: eligible.map(({ previous }) => ({ ...value(previous), id: previous.claimId, location: 'prose', locator: previous.locator })) }) : null;
  const pointer = ({ data, sha256 }) => ({ sourceId: data.sourceId, revision: data.revision, sha256 });
  const revisions = { prior: pointer(prior), current: pointer(current) };
  const corrections = [];
  for (const { item, previous, next } of eligible) {
    if (!checked.mismatches.has(item.claim.claimId)) {
      item.reason = 'no-numeric-discrepancy';
      continue;
    }
    item.status = 'proposed-correction';
    item.reason = 'confirmed-numeric-discrepancy';
    corrections.push({ status: 'proposed-only', reportId: item.reportId, claim: item.claim, metricId: next.metricId, unit: next.unit,
      prior: { ...revisions.prior, locator: previous.locator, value: previous.value },
      current: { ...revisions.current, locator: next.locator, value: next.value } });
  }
  return { schemaVersion: 1, kind: 'synthetic-correction-handoff', inputSha256, notBefore: input.notBefore, asOf: input.asOf,
    revisions, reportedValuesWorklistSha256: checked?.worklistSha256 ?? null, triage, corrections,
    limits: 'Supplied synthetic snapshots and recorded confirmations only. No independent source authentication, freshness or coverage check, live monitoring, authorization, or notice posting.' };
}

try {
  requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe a synthetic monitoring ledger into the checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Monitoring ledger exceeds 128 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const ledger = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  console.log(JSON.stringify(handoff(ledger, sha(bytes)), null, 2));
} catch (error) {
  console.error(error instanceof SyntaxError || error instanceof TypeError ? 'Invalid UTF-8 JSON record.' : error.message);
  process.exitCode = 1;
}

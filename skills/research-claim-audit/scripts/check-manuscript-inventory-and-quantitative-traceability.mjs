import { createHash } from 'node:crypto';

export const sha256 = text => createHash('sha256').update(text).digest('hex');
const digest = value => sha256(JSON.stringify(value));

// Deliberately limited to one candidate per nonblank, nonheading line.
const measured = /^(?:Caption: )?([A-Za-z][A-Za-z -]*): ([A-Za-z][A-Za-z -]*) = (-?[0-9]+(?:\.[0-9]+)?)\.$/;

export function auditDraft(markdown, raw, verdicts) {
  const draftSha256 = sha256(markdown);
  const claims = markdown.split(/\r?\n/).flatMap((line, i) => {
    const text = line.trim();
    if (!text || /^#{1,6} /.test(text)) return [];
    const match = measured.exec(text);
    const kind = match ? 'numeric' : /^\[Literature\] /.test(text) ? 'literature'
      : /^\[Proposal\] /.test(text) ? 'proposal' : 'ambiguous';
    return [{ id: `L${i + 1}-${sha256(text).slice(0, 12)}`, locator: `line ${i + 1}`, kind, text }];
  });
  const evidence = index(raw, 'raw output');
  const byClaim = new Map(claims.map(row => [row.id, row]));
  const judgments = new Map();
  for (const verdict of verdicts) {
    if (!byClaim.has(verdict.claimId) || judgments.has(verdict.claimId) ||
        !Array.isArray(verdict.rawBindings) || !verdict.rawBindings.length ||
        new Set(verdict.rawBindings.map(row => row.id)).size !== verdict.rawBindings.length ||
        !['supports', 'uncertain', 'contradicts'].includes(verdict.judgment)) {
      throw new Error('Invalid or duplicate verdict');
    }
    judgments.set(verdict.claimId, verdict);
  }
  for (const claim of claims) {
    const verdict = judgments.get(claim.id);
    const linked = (verdict?.rawBindings ?? []).map(binding => {
      const row = evidence.get(binding.id);
      return { id: binding.id, row, current: Boolean(row && digest(row) === binding.sha256) };
    });
    const match = measured.exec(claim.text);
    const unsupported = match && !linked.some(({ row }) => row?.kind === 'measured-result' &&
      row.scope === match[1] && row.metric === match[2] && row.value === match[3]);
    const requiredKind = claim.kind === 'literature' ? 'source-passage' : claim.kind === 'proposal' ? 'plan' : null;
    const ineligible = requiredKind && !linked.some(({ row }) => row?.kind === requiredKind);
    claim.evidenceIds = linked.map(({ id }) => id);
    claim.status = !verdict ? 'missing-verdict'
      : verdict.draftSha256 !== draftSha256 || linked.some(row => !row.current) ? 'stale'
      : claim.kind === 'ambiguous' ? 'needs-interpretation'
      : unsupported ? 'unsupported-scope-or-value'
      : ineligible ? 'ineligible-evidence'
      : verdict.judgment === 'supports' ? 'recorded-support' : 'review-open';
  }
  const inventoryMarkdown = claims.map(row => `- ${row.id} (${row.locator}, ${row.kind}): ${JSON.stringify(row.text)}`).join('\n');
  return { draftSha256, resultsSha256: digest(raw), claims, inventoryMarkdown,
    status: claims.length && claims.every(row => row.status === 'recorded-support') ? 'coverage-recorded' : 'not-ready',
    independence: 'unverified' };
}

export const rawDigest = digest;

function index(rows, kind) {
  const result = new Map();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id || result.has(row.id)) throw new Error(`Invalid or duplicate ${kind} ID`);
    result.set(row.id, row);
  }
  return result;
}

// Fixed-point arithmetic for the bounded decimal fixture (at most six fractional digits).
const scale = 1000000n;
function fixed(value) {
  if (typeof value !== 'string' || !/^-?\d{1,12}(?:\.\d{1,6})?$/.test(value)) throw new Error('Invalid decimal');
  const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  return (BigInt(whole) * scale + BigInt(fraction.padEnd(6, '0'))) * (value.startsWith('-') ? -1n : 1n);
}

function round(value, places) {
  if (!Number.isInteger(places) || places < 0 || places > 6) throw new Error('Invalid display precision');
  const amount = fixed(value);
  const step = 10n ** BigInt(6 - places);
  const magnitude = amount < 0n ? -amount : amount;
  const digits = ((magnitude + step / 2n) / step).toString().padStart(places + 1, '0');
  return (amount < 0n && BigInt(digits) !== 0n ? '-' : '') +
    (places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits);
}

// Inputs are pre-extracted records, not a PDF parser or a code executor.
export function traceValues({ revision, source, results, displays, equations = [], pdfAnchors = [],
  exhibitCitations = [], rerun, release }) {
  const outputById = index(results, 'result');
  index(displays, 'display');
  index(equations, 'equation');
  const lines = source.split(/\r?\n/);
  const sourceSha256 = sha256(source);
  const resultsSha256 = digest(results);
  const candidateSha256 = digest([displays, equations, pdfAnchors, exhibitCitations]);
  const findings = [];
  const traces = [];
  const mapped = new Set();
  const missingCitations = new Set();
  for (const display of displays) {
    const note = (code, id = display.id) => findings.push({ id, code });
    if (display.pdfAnchor !== undefined && !pdfAnchors.includes(display.pdfAnchor)) note('broken-backlink');
    if (display.exhibitId && !exhibitCitations.includes(display.exhibitId)) missingCitations.add(display.exhibitId);
    const result = outputById.get(display.resultId);
    if (!result || result.revision !== revision || !Array.isArray(result.inputs) || !result.inputs.length ||
        !Number.isSafeInteger(result.line) || !result.sourceText || lines[result.line - 1] !== result.sourceText) {
      note('unverified-result-link');
      continue;
    }
    mapped.add(result.id);
    fixed(result.value);
    const expected = display.decimals === undefined ? result.value : round(result.value, display.decimals);
    if (display.value !== expected) note('display-mismatch');
    if (result.group !== undefined && display.group !== result.group) note('group-label-mismatch');
    if (result.marker !== undefined && display.marker !== result.marker) note('significance-marker-mismatch');
    traces.push({ id: display.id, locator: display.locator, resultId: result.id, revision, line: result.line, sourceText: result.sourceText, inputs: [...result.inputs] });
  }
  for (const id of missingCitations) findings.push({ id, code: 'missing-exhibit-citation' });
  for (const result of results) {
    if (result.primary && !mapped.has(result.id)) findings.push({ id: result.id, code: 'unmapped-primary-output' });
  }
  for (const equation of equations) {
    const body = /^const [A-Za-z]+ = (.+);$/.exec(lines[equation.line - 1] ?? '')?.[1];
    if (body !== equation.expression || !body) findings.push({ id: equation.id, code: 'formula-not-in-pinned-line' });
  }
  if (release && (release.sourceSha256 !== sourceSha256 || release.revision !== revision)) {
    findings.push({ id: release.id, code: 'stale-release-code' });
  }
  if (rerun) {
    if (rerun.revision !== revision || rerun.sourceSha256 !== sourceSha256 || rerun.resultsSha256 !== resultsSha256) {
      findings.push({ id: rerun.id, code: 'stale-rerun' });
    }
    const result = outputById.get(rerun.resultId);
    if (!result) findings.push({ id: rerun.id, code: 'unknown-rerun-result' });
    else {
      const difference = fixed(rerun.value) - fixed(result.value);
      const tolerance = fixed(rerun.tolerance);
      if (tolerance < 0n) throw new Error('Rerun tolerance cannot be negative');
      if ((difference < 0n ? -difference : difference) > tolerance) {
        findings.push({ id: rerun.id, code: 'rerun-difference-outside-tolerance' });
      }
    }
  }
  return { candidateSha256, sourceSha256, resultsSha256, traces, findings, rerunIndependence: 'unverified' };
}

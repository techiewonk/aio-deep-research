// Bounded, inert fixture checks. No engine, browser, network, or disk asset lookup.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const sha = text => createHash('sha256').update(text).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const need = (ok, message) => { if (!ok) throw new Error(message); };
const text = value => typeof value === 'string' && Buffer.byteLength(value) <= 65_536;
const rows = value => Array.isArray(value) && value.length <= 64;
const filename = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}\.[a-z]{1,8}$/.test(value);
const lineAt = (source, index) => source.slice(0, index).split('\n').length;
const hold = { promotion: 'withheld' };

// Supplement check-manuscript-build rather than replacing its full-output preflight.
// Page classifications and inspection findings here are declarations, not PDF measurements.
export function checkPageAndReview({ baseline, current, scope, inputs = [], inspections = [] }) {
  need([baseline, current].every(b => digest(b?.manifestSha256) && digest(b?.outputSha256)) &&
    digest(scope?.manifestSha256) && digest(scope?.outputSha256) && rows(scope.pages) && scope.pages.length &&
    scope.pages.every(p => ['main', 'appendix'].includes(p)) && Number.isSafeInteger(scope.maxMain) && scope.maxMain > 0 &&
    typeof scope.appendixExempt === 'boolean' && rows(inspections) && rows(inputs), 'Invalid page/review declarations');
  const names = new Set();
  const inputDrift = [];
  for (const row of inputs) {
    need(filename(row?.name) && !names.has(row.name) && digest(row.expectedSha256) && text(row.current), 'Invalid input pin');
    names.add(row.name);
    if (sha(row.current) !== row.expectedSha256) inputDrift.push(row.name);
  }
  const same = (a, b) => a.manifestSha256 === b.manifestSha256 && a.outputSha256 === b.outputSha256;
  const blockers = [], currentScope = same(current, scope);
  if (inputDrift.length) blockers.push('changed-input');
  if (inputDrift.length || (!same(baseline, current) && baseline.outputSha256 === current.outputSha256)) blockers.push('stale-output');
  if (!currentScope) blockers.push('stale-page-scope');
  const counted = scope.pages.filter(p => p === 'main' || !scope.appendixExempt).length;
  if (counted > scope.maxMain) blockers.push('recorded-main-overage');
  for (const i of inspections) need(digest(i?.manifestSha256) && digest(i?.outputSha256) && Number.isSafeInteger(i.page) && i.page > 0 &&
    ['clipping', 'substituted-math-font'].includes(i.kind) && text(i.locator) && i.locator.trim() &&
    (!same(current, i) || i.page <= scope.pages.length), 'Invalid inspection finding');
  const findings = inspections.map(i => ({ ...i, binding: same(current, i) ? 'current' : 'stale', closure: 'reinspection-required' }));
  return { ...hold, blockers, inputDrift, findings, countedPages: counted, totalPages: scope.pages.length,
    pageEvidence: currentScope ? 'current-declaration' : 'stale-declaration', renderInspection: 'not-run' };
}

// One literal command argument per occurrence, flat ASCII filenames, no macro expansion.
export function checkTex({ sourceName, source, files, template, engine, bibliography, crosswalk = [], origin = null }) {
  need(filename(sourceName) && text(source) && files && !Array.isArray(files) && typeof files === 'object' &&
    Object.entries(files).length <= 64 && Object.entries(files).every(([name, bytes]) => filename(name) && text(bytes)) &&
    filename(template?.name) && digest(template?.expectedSha256) && id(engine) && id(bibliography) && rows(crosswalk), 'Invalid TeX fixture');
  const findings = [], labels = new Map(), operations = [], keys = new Set();
  const clean = source.replace(/(?<!\\)%[^\n]*/g, match => ' '.repeat(match.length));
  const hit = (code, key, index, details = {}) => findings.push({ code, key, locator: `${sourceName}:${lineAt(source, index)}`, ...details });
  for (const match of clean.matchAll(/\\(documentclass|label|eqref|ref|cite|includegraphics|bibliography|bibliographystyle)(?:\[[^\]\n]*\])?\{([^{}\n]{1,128})\}/g)) {
    const [, op, key] = match;
    operations.push({ op, key, index: match.index });
    if (op === 'label') {
      if (labels.has(key)) hit('duplicate-label', key, match.index, { firstLocator: `${sourceName}:${lineAt(source, labels.get(key))}` });
      else labels.set(key, match.index);
    }
    if (op === 'bibliography') {
      const name = `${key}.bib`;
      if (!Object.hasOwn(files, name)) hit('missing-bibliography', name, match.index);
      else for (const found of files[name].matchAll(/^\s*@\w+\s*\{([\w:.-]+),/gm)) keys.add(found[1]);
    }
  }
  const classes = operations.filter(({ op }) => op === 'documentclass');
  if (classes.length !== 1) hit('missing-or-ambiguous-class-declaration', template.name, 0);
  for (const { op, key, index } of operations) {
    if (op === 'documentclass') {
      if (!Object.hasOwn(files, `${key}.cls`)) hit('missing-class', key, index);
      if (`${key}.cls` !== template.name) hit('class-profile-mismatch', key, index);
    }
    if (op === 'includegraphics' && !Object.hasOwn(files, key)) hit('missing-image', key, index);
    if (['ref', 'eqref'].includes(op) && !labels.has(key)) hit('undefined-reference', key, index);
    if (op === 'cite' && !keys.has(key)) hit('missing-citekey', key, index);
    if (op === 'bibliographystyle' && key !== bibliography) hit('bibliography-style-mismatch', key, index);
  }
  const observedSha256 = Object.hasOwn(files, template.name) ? sha(files[template.name]) : null;
  if (observedSha256 !== template.expectedSha256) hit('template-pin-mismatch', template.name, classes[0]?.index ?? 0);
  need(origin === null || (filename(origin?.name) && text(origin.source) && digest(origin.retainedSha256)), 'Invalid conversion origin');
  const originSha256 = origin === null ? null : sha(origin.source);
  if (origin !== null && originSha256 !== origin.retainedSha256) hit('origin-pin-mismatch', origin.name, 0);
  const preservation = crosswalk.map(row => {
    need(id(row?.id) && text(row.literal) && row.literal.trim() &&
      (origin === null || (text(row.originLiteral) && row.originLiteral.trim())), 'Invalid preservation item');
    const index = clean.indexOf(row.literal);
    const unique = index >= 0 && clean.indexOf(row.literal, index + 1) < 0;
    if (!unique) hit('preservation-not-located', row.id, Math.max(0, index));
    let originLocator = null;
    if (origin !== null) {
      const from = origin.source.indexOf(row.originLiteral);
      if (from < 0 || origin.source.indexOf(row.originLiteral, from + 1) >= 0) {
        findings.push({ code: 'origin-item-not-located', key: row.id, locator: `${origin.name}:${lineAt(origin.source, Math.max(0, from))}` });
      } else originLocator = `${origin.name}:${lineAt(origin.source, from)}`;
    }
    return { id: row.id, literal: row.literal, originLocator, locator: unique ? `${sourceName}:${lineAt(source, index)}` : null };
  });
  need(new Set(preservation.map(p => p.id)).size === preservation.length, 'Repeated preservation item');
  return { ...hold, sourceSha256: sha(source), engine, bibliography, template: { ...template, observedSha256 },
    findings, preservation, build: 'not-run', renderInspection: 'not-run' };
}

const dotPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Markdown subset: two H2s with explicit IDs, plain paragraphs, single-line
// footnotes, and numbered image lines. Results are inline only; no downloads.
export function exportReader(markdown, json) {
  need(text(markdown) && text(json), 'Oversize reader input');
  const record = JSON.parse(json);
  need(rows(record?.results) && record.results.every(r => text(r?.label) && r.label.trim() &&
    (r.value === null || Number.isFinite(r.value)) && text(r.unit) && r.unit.trim() && text(r.locator) && r.locator.trim()), 'Invalid results');
  const notes = new Map(), used = new Set(), sections = new Set(), exhibits = new Set(), failures = [];
  const lines = markdown.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const footnote = /^\[\^([a-z][a-z0-9-]*)\]: (.+)$/.exec(line);
    if (!footnote) continue;
    if (notes.has(footnote[1])) failures.push({ code: 'duplicate-footnote', line: index + 1 });
    else notes.set(footnote[1], footnote[2]);
  }
  const body = [];
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || /^\[\^[a-z][a-z0-9-]*\]: .+$/.test(line)) continue;
    const heading = /^## (.+) \{#([a-z][a-z0-9-]*)\}$/.exec(line);
    if (heading && !sections.has(heading[2])) {
      sections.add(heading[2]);
      body.push(`<h2 id="s-${heading[2]}">${escape(heading[1])}</h2>`);
      continue;
    }
    const figure = /^Figure ([1-9][0-9]{0,3}): !\[([^\]]+)\]\(([^)]+)\)$/.exec(line);
    if (figure) {
      const [, number, alt, target] = figure;
      if (target !== 'dot.png') failures.push({ code: /:|^\/\//.test(target) ? 'remote-asset' : 'missing-local-asset', line: index + 1 });
      else if (exhibits.has(number)) failures.push({ code: 'duplicate-exhibit', line: index + 1 });
      else {
        exhibits.add(number);
        body.push(`<figure data-exhibit="${number}"><img alt="${escape(alt)}" src="${dotPng}"><figcaption>Figure ${number}: ${escape(alt)}</figcaption></figure>`);
      }
      continue;
    }
    if (/^#|!\[|\]\(/.test(line)) {
      failures.push({ code: 'unsupported-markup', line: index + 1 });
      continue;
    }
    body.push(`<p>${escape(line).replace(/\[\^([a-z][a-z0-9-]*)\]/g, (_, key) => {
      used.add(key);
      if (!notes.has(key)) failures.push({ code: 'unresolved-footnote', line: index + 1 });
      return notes.has(key) ? `<sup><a href="#f-${key}">${key}</a></sup>` : `[missing footnote: ${key}]`;
    })}</p>`);
  }
  if (sections.size !== 2) failures.push({ code: 'expected-two-sections' });
  const sourceSha256 = sha(markdown);
  const html = '<!doctype html>\n<html lang="en"><meta charset="utf-8"><title>Local reading edition</title>' +
    '<meta name="source-sha256" content="' + sourceSha256 + '"><style>@media print{nav{display:none}figure{break-inside:avoid}}</style>' +
    '<body><nav aria-label="Sections">' + [...sections].map(section => `<a href="#s-${section}">${section}</a>`).join(' ') + '</nav>' +
    body.join('\n') + '<dl>' + record.results.map(r => `<dt>${escape(r.label)}</dt><dd>${escape(r.value ?? 'Missing')} ${escape(r.unit)} — ${escape(r.locator)}</dd>`).join('') + '</dl>' +
    '<ol>' + [...used].filter(key => notes.has(key)).map(key => `<li id="f-${key}">${escape(notes.get(key))}</li>`).join('') + '</ol></body></html>\n';
  return { html, receipt: { sourceSha256, resultsSha256: sha(json), outputSha256: sha(html), sections: [...sections], exhibits: [...exhibits],
    failures, structural: failures.length ? 'blocked' : 'generated-structure-current', browser: 'not-run', printPreview: 'not-run' } };
}

// Compare against the exact generated edition for a pinned hand-mapped source.
// Diagnostics describe only generated-format markers; byte comparison fails closed
// for all other edits, including alternate markup or URL encodings.
export function checkReaderCandidate({ canonical, retainedSourceSha256, retainedReportSha256, retainedResultsSha256, report, results, candidate }) {
  need(text(canonical) && [retainedSourceSha256, retainedReportSha256, retainedResultsSha256].every(digest) && text(candidate), 'Invalid reader comparison');
  const expected = exportReader(report, results);
  const findings = [];
  if (sha(canonical) !== retainedSourceSha256 || expected.receipt.sourceSha256 !== retainedReportSha256 ||
      expected.receipt.resultsSha256 !== retainedResultsSha256) findings.push('stale-source');
  // The only TeX crosswalk supported by this replay is explicit numbered exhibit markers.
  const numbers = source => [...source.matchAll(/^% exhibit: ([1-9][0-9]{0,3})$/gm)].map(m => m[1]);
  const actual = [...candidate.matchAll(/data-exhibit="([0-9]+)"/g)].map(m => m[1]);
  if (JSON.stringify(actual) !== JSON.stringify(numbers(canonical))) findings.push('exhibit-number-drift');
  if (expected.receipt.sections.some(section => !candidate.includes(`href="#s-${section}"`) || !candidate.includes(`id="s-${section}"`))) findings.push('broken-section-anchor');
  if (/(?:src|href)\s*=\s*["'](?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(candidate.replaceAll(`src="${dotPng}"`, ''))) findings.push('disallowed-remote-asset');
  if (/\bdownload(?:\s*=|[\s>])/i.test(candidate)) findings.push('disallowed-download');
  if (candidate !== expected.html) findings.push('candidate-byte-drift');
  if (expected.receipt.failures.length) findings.push('source-export-blocked');
  return { ...hold, findings, sourceSha256: sha(canonical), ...{ candidateSha256: sha(candidate) },
    fidelity: findings.length ? 'blocked' : 'exact-generated-bytes', renderFidelity: 'not-run' };
}

// A retained baseline event is never replaced by a later snapshot. Closures
// are scoped to a single candidate/report revision and are not human sign-off.
export function checkIntegrity({ retained, retainedSha256, candidate, report, closures = [] }) {
  need(text(retained) && digest(retainedSha256) && sha(retained) === retainedSha256 && text(candidate) && text(report) && rows(closures), 'Invalid integrity inputs');
  const candidateSha256 = sha(candidate), reportSha256 = sha(report);
  const old = JSON.parse(retained), current = JSON.parse(report);
  need(rows(old?.reports) && old.reports.length, 'Expected retained findings history');
  const obligations = new Map(), flaggedCandidates = new Map();
  for (const batch of [...old.reports, current]) {
    need(digest(batch?.candidateSha256) && rows(batch.findings), 'Invalid findings report');
    const seen = new Set();
    for (const r of batch.findings) {
      need(id(r?.id) && !seen.has(r.id) && text(r.locator) && r.locator.trim() && text(r.note) && r.note.trim(), 'Invalid or repeated finding');
      seen.add(r.id);
      const prior = obligations.get(r.id);
      need(!prior || prior.original.locator === r.locator, 'Finding ID changed locator; retain the old ID and record a new finding');
      if (!prior) {
        obligations.set(r.id, { original: { ...r, candidateSha256: batch.candidateSha256 }, state: 'open' });
        flaggedCandidates.set(r.id, new Set());
      }
      flaggedCandidates.get(r.id).add(batch.candidateSha256);
    }
  }
  const currentReport = current.candidateSha256 === candidateSha256;
  const closureChecks = [], seen = new Set();
  for (const row of closures) {
    need(id(row?.id) && !seen.has(row.id) && digest(row.evidenceSha256) && text(row.evidence), 'Invalid or repeated closure');
    seen.add(row.id);
    const evidence = JSON.parse(row.evidence);
    const prior = obligations.get(row.id);
    const matched = currentReport && prior && !flaggedCandidates.get(row.id).has(candidateSha256) && sha(row.evidence) === row.evidenceSha256 &&
      evidence?.findingId === row.id && evidence?.locator === prior.original.locator && evidence?.candidateSha256 === candidateSha256 &&
      evidence?.reportSha256 === reportSha256 && evidence?.result === 'recorded-pass';
    if (matched) prior.state = 'recorded-closure-current';
    closureChecks.push({ id: row.id, result: matched ? 'current-binding' : 'unmatched-closure' });
  }
  const blocked = !currentReport || [...obligations.values()].some(r => r.state === 'open') || closureChecks.some(r => r.result !== 'current-binding');
  return { ...hold, status: blocked ? 'blocked' : 'recorded-obligations-reconciled', candidateSha256, reportSha256, retainedSha256,
    obligations: [...obligations.values()], closureChecks, independentReview: 'not-run' };
}

const checks = { pages: checkPageAndReview, tex: checkTex, export: i => exportReader(i.markdown, i.results), reader: checkReaderCandidate, integrity: checkIntegrity };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const mode = process.argv[2];
    need(process.argv.length === 3 && Object.hasOwn(checks, mode), 'Choose pages, tex, export, reader, or integrity');
    let length = 0;
    const chunks = [];
    for await (const chunk of process.stdin) {
      length += chunk.length;
      need(length <= 524_288, 'Oversize fixture record');
      chunks.push(chunk);
    }
    const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
    const input = JSON.parse(raw);
    need([JSON.stringify(input), JSON.stringify(input, null, 2)].some(form => raw === form || raw === `${form}\n`), 'Use generated JSON without duplicate keys');
    const output = checks[mode](input);
    console.log(JSON.stringify(output, null, 2));
    if (output.status === 'blocked' || output.fidelity === 'blocked' || output.blockers?.length || output.findings?.length || output.receipt?.failures.length) process.exitCode = 1;
  } catch (error) {
    console.error(`Invalid local fixture: ${error.message}`);
    process.exitCode = 2;
  }
}

import { createHash } from 'node:crypto';
import { posix } from 'node:path';

export const sha = text => createHash('sha256').update(text).digest('hex');
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function checked({ text, sha256 }) {
  requireThat(typeof text === 'string' && sha(text) === sha256, 'Snapshot digest mismatch');
  return text;
}
function locate(snapshot, line, quote) {
  const actual = checked(snapshot).split(/\r?\n/)[line - 1];
  requireThat(Number.isSafeInteger(line) && line > 0 && actual !== undefined &&
    (quote === undefined || (quote.length > 0 && actual.includes(quote))), 'Invalid source locator');
  return { line, sha256: snapshot.sha256 };
}
function unique(rows, key) {
  const index = new Map(rows.map(row => [row[key], row]));
  requireThat(index.size === rows.length && !index.has(undefined), `Missing or duplicate ${key}`);
  return index;
}

export function readEditions({ editions, excerpt, reading, counterreading }) {
  unique(editions, 'edition');
  return { excerpt, sources: editions.map(({ edition, translator, page, snapshot, line }) => {
    requireThat(edition && translator && Number.isSafeInteger(page) && page > 0, 'Missing edition provenance');
    return { edition, translator, page, ...locate(snapshot, line, excerpt) };
  }), readings: [reading, counterreading].map(text => ({ kind: 'interpretation', text })) };
}

// In-memory archive, explicit extensions and paths relative to the containing member.
const memberPath = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?(?:\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?)*$/;
const relativeReference = /^(?:\.\.?\/)*[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.[a-zA-Z0-9]+$/;
const directive = /^\s*\\(input|include|includegraphics)\{([^{}]+)\}\s*(?:%.*)?$/;
export function archiveClosure({ entry, members }) {
  const files = unique(members, 'file');
  requireThat(files.has(entry) && entry.endsWith('.tex') && members.every(({ file }) => memberPath.test(file)), 'Invalid archive inventory');
  const visited = new Set();
  const active = new Set();
  const findings = [];
  function visit(file) {
    if (visited.has(file)) return;
    active.add(file);
    const snapshot = files.get(file).snapshot;
    for (const [index, row] of checked(snapshot).split(/\r?\n/).entries()) {
      const match = directive.exec(row);
      if (!match) continue;
      const [, command, reference] = match;
      const source = { file, line: index + 1, sha256: snapshot.sha256 };
      const resolved = posix.normalize(posix.join(posix.dirname(file), reference));
      let code;
      if (!relativeReference.test(reference) || (command !== 'includegraphics' && !reference.endsWith('.tex'))) code = 'unsupported-reference';
      else if (resolved.startsWith('../')) code = 'outside-archive';
      else if (!files.has(resolved)) code = 'missing-member';
      else if (command !== 'includegraphics' && active.has(resolved)) code = 'include-cycle';
      if (code) findings.push({ code, reference, source });
      else if (command !== 'includegraphics') visit(resolved);
      else checked(files.get(resolved).snapshot);
    }
    active.delete(file);
    visited.add(file);
  }
  visit(entry);
  return { status: findings.length ? 'blocked' : 'declared-references-resolved', build: 'not-run', findings };
}

// Normalized held records, not a compiler or native log parser.
export function replayDiagnostics({ members, log, output }) {
  const manifestSha256 = sha(JSON.stringify(members.map(({ file, snapshot }) => [file, snapshot.sha256])));
  const files = unique(members, 'file');
  for (const { snapshot } of members) checked(snapshot);
  const record = JSON.parse(checked(log));
  requireThat(Array.isArray(record.diagnostics) && Number.isSafeInteger(record.exit) && record.exit >= 0, 'Invalid held attempt');
  const findings = [];
  const current = record.manifestSha256 === manifestSha256;
  if (!current) findings.push({ code: 'stale-log' });
  if (record.exit !== 0) findings.push({ code: 'build-failed' });
  if (current) for (const { severity, code, file, line, quote } of record.diagnostics) {
    requireThat(['error', 'warning'].includes(severity) && files.has(file), 'Invalid diagnostic');
    findings.push({ code, severity, source: { file, ...locate(files.get(file).snapshot, line, quote) } });
  }
  const matchesOutput = output && checked(output) && output.sha256 === record.outputSha256;
  const outputSha256 = current && record.exit === 0 && matchesOutput ? output.sha256 : null;
  if (record.exit === 0 && !outputSha256) findings.push({ code: 'current-output-needed' });
  return { manifestSha256, logSha256: log.sha256, outputSha256, findings,
    status: findings.length ? 'not-ready' : 'held-records-current', compiler: 'not-run' };
}

export function auditArgument({ sections, claims, results }) {
  const drafts = unique(sections, 'section');
  const evidence = unique(results, 'id');
  unique(claims, 'id');
  function cite({ section, line, quote }) {
    requireThat(drafts.has(section), 'Unknown section');
    return { section, ...locate(drafts.get(section).snapshot, line, quote) };
  }
  const findings = [];
  const reverseOutline = sections.map(({ section, snapshot }) => ({ section, sha256: snapshot.sha256,
    claims: [], results: [] }));
  const outlines = unique(reverseOutline, 'section');
  const roles = new Set();
  for (const claim of claims) {
    const source = cite(claim);
    const links = claim.results.map(id => {
      requireThat(evidence.has(id), 'Unknown result');
      const row = evidence.get(id);
      const resultSource = cite(row);
      if (row.topic !== claim.topic) findings.push({ code: 'unrelated-result', id, claim: claim.id, source: resultSource });
      else if (claim.population !== row.population) findings.push({ code: 'scope-mismatch', id: claim.id, source,
        result: resultSource, supportedPopulation: row.population });
      else { roles.add(id); return id; }
      return null;
    });
    outlines.get(claim.section).claims.push({ id: claim.id, source, results: links.filter(Boolean) });
  }
  for (const row of results) {
    const source = cite(row);
    outlines.get(row.section).results.push({ id: row.id, source, outcome: row.outcome });
    if (!roles.has(row.id)) findings.push({ code: 'orphan-result', id: row.id, source });
    if (row.outcome === 'null' && !row.disclosed) findings.push({ code: 'omitted-null-result', id: row.id, source });
  }
  const labels = new Map();
  const staticAssembly = [];
  for (const { section, snapshot } of sections) {
    for (const [index, line] of checked(snapshot).split(/\r?\n/).entries()) {
      for (const [, label] of line.matchAll(/\\label\{([\w:-]+)\}/g)) {
        const source = { section, line: index + 1, sha256: snapshot.sha256 };
        if (labels.has(label)) staticAssembly.push({ code: 'duplicate-label', label, first: labels.get(label), source });
        else labels.set(label, source);
      }
    }
  }
  return { reverseOutline, findings, staticAssembly, status: findings.length || staticAssembly.length ? 'not-ready' : 'no-declared-blockers' };
}

export function introductionFollowups({ introduction, abstract, unsupported, contribution, related, term, rationale }) {
  const queries = unsupported.map(({ line, quote, query }) => {
    requireThat(typeof query === 'string' && query.trim(), 'Missing proposed query');
    return { code: 'evidence-needed', source: locate(introduction, line, quote), quote, query, state: 'not-run' };
  });
  requireThat(new Set(queries.map(({ query }) => query.trim().toLowerCase())).size === queries.length, 'Use distinct evidence queries');
  const roles = related.rows.map(({ category, role, snapshot, line, quote }) => ({ category, role, ...locate(snapshot, line, quote) }));
  const findings = [...queries];
  if (related.scope !== contribution.gapScope) findings.push({ code: 'related-gap-conflict', source: locate(introduction, contribution.gapLine, contribution.gapQuote), relatedScope: related.scope });
  if (abstract.scope !== related.scope) findings.push({ code: 'abstract-novelty-stale', source: locate(abstract.snapshot, abstract.line, abstract.quote) });
  if (!contribution.experiment) findings.push({ code: 'experiment-needed', source: locate(introduction, contribution.line, contribution.quote) });
  if (term) findings.push({ code: 'author-terminology-review', owner: 'author', term: term.quote,
    source: locate(introduction, term.line, term.quote) });
  const boundedRationale = rationale && rationale.population === related.scope && rationale.result.population === related.scope &&
    rationale.topic === rationale.result.topic && rationale.result.status === 'completed' ?
    { population: rationale.population, text: rationale.text, result: locate(rationale.result.snapshot, rationale.result.line, rationale.result.quote) } : null;
  return { roles, boundedRationale, findings, status: findings.length ? 'not-ready' : 'no-declared-blockers' };
}

export function surveyPatterns({ surveys, recommendation }) {
  const eligible = [...unique(surveys, 'id').values()].filter(row => row.permitted === true);
  const patterns = new Map();
  for (const { id, snapshot, occurrences } of eligible) {
    checked(snapshot);
    for (const { pattern, section, line, quote } of occurrences) {
      if (!patterns.has(pattern)) patterns.set(pattern, []);
      patterns.get(pattern).push({ id, section, ...locate(snapshot, line, quote) });
    }
  }
  return { observations: [...patterns].map(([pattern, locators]) => ({ pattern, locators,
    surveyCount: new Set(locators.map(({ id }) => id)).size, corpusSize: eligible.length })),
  recommendation: { kind: 'template-advice', text: recommendation } };
}

export function communicationBrief({ result, questions, summary, visual, review }) {
  const { snapshot, line, quote, plainText, scope, uncertainty, id } = result;
  const source = locate(snapshot, line, quote);
  const rows = questions.map(({ question, resultId }) => resultId === id ?
    { question, resultId, source, plainText, scope, uncertainty } : { question, status: 'open' });
  const findings = [];
  for (const [part, bytes] of [['summary', summary], ['visual', visual]]) {
    const text = checked(bytes);
    if (![scope, uncertainty, plainText].every(value => value && text.includes(value))) findings.push({ code: 'missing-result-qualification', part });
  }
  const reviewCurrent = review?.resultSha256 === snapshot.sha256 && review.summarySha256 === summary.sha256 && review.visualSha256 === visual.sha256;
  return { rows, findings, ownerReview: reviewCurrent ? 'matching-held-record' : 'required', release: 'not-authorized' };
}

import { createHash } from 'node:crypto';
import { at } from './check-overlap-receipt-crosswalk-and-reporting-review.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const text = value => typeof value === 'string' && !!value.trim() && value.length <= 8192;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const need = (ok, message) => { if (!ok) throw new Error(message); };

const worklistLimit = 64 * 1024;
const worklistDecode = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const worklistKey = '[A-Za-z][A-Za-z0-9:_-]{0,95}';

function worklistText(bytes) {
  need(Buffer.isBuffer(bytes) && bytes.length <= worklistLimit, 'Expected bounded local UTF-8 bytes.');
  return worklistDecode.decode(bytes);
}

export function citationWorklist(draft, bibliography) {
  const references = new Set();
  for (const row of worklistText(bibliography).split(/\r?\n/)) {
    if (!row.trim()) continue;
    const match = row.match(new RegExp(`^@[A-Za-z]+\\{(${worklistKey}),[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}$`));
    need(match && !references.has(match[1]), 'Expected distinct single-line BibTeX entries.');
    references.add(match[1]);
  }
  const occurrences = [];
  const structural = [];
  for (const [i, lineText] of worklistText(draft).split(/\r?\n/).entries()) {
    const marks = new RegExp(`\\[@(${worklistKey})\\]|\\[[^\\[\\]\\r\\n]+\\]\\((https?://[^\\s()<>]+)\\)`, 'g');
    const context = lineText.startsWith('Caption: ') ? 'caption' : 'prose';
    for (const match of lineText.matchAll(marks)) {
      const [, keyMarker, link] = match;
      const line = i + 1;
      const column = match.index + 1;
      const occurrenceId = `${line}:${column}`;
      occurrences.push({ id: occurrenceId, line, column, context, kind: keyMarker ? 'key' : 'link', reference: keyMarker ?? link, lineText });
      if (keyMarker && !references.has(keyMarker)) structural.push({ id: occurrenceId, code: 'unheld-reference', reference: keyMarker });
    }
    if (/\[@|\]\(https?:/i.test(lineText.replace(marks, ''))) structural.push({ line: i + 1, code: 'unsupported-marker' });
  }
  return { schemaVersion: 1, draftSha256: sha(draft), bibliographySha256: sha(bibliography), occurrences, structural };
}

function inputPins({ records, checklistExcerpt, checklistSha256 }) {
  need(['draft', 'ledger', 'bibliography'].every(key => Object.hasOwn(records ?? {}, key) && text(records[key])), 'Expected bounded local records');
  need(text(checklistExcerpt) && sha(checklistExcerpt) === checklistSha256, 'Checklist digest mismatch');
  return { draft: sha(records.draft), ledger: sha(records.ledger), bibliography: sha(records.bibliography), checklist: checklistSha256 };
}

// Review supplied dispositions for the fictional catalog-trial format. Neither the excerpt
// pin nor any located statement authenticates checklists, observations or review decisions.
export function auditCatalogTrial(input) {
  const pins = inputPins(input);
  const { records, checklistExcerpt, assessments, flow, claims } = input;
  const { version, design, items } = JSON.parse(checklistExcerpt);
  need(id(version) && design === 'catalog-trial' && Array.isArray(items) && items.length > 0 && items.length <= 32,
    'Invalid catalog-trial checklist');
  const criteria = new Map();
  for (const item of items) {
    need(id(item?.id) && !criteria.has(item.id) && text(item.prompt) && typeof item.conditional === 'boolean', 'Invalid or duplicate criterion');
    criteria.set(item.id, item);
  }

  function located(record, ref) {
    need(ref?.record === record, `Expected locator in ${record}`);
    const current = at(records, record, ref.line);
    need(current.sha256 === ref.sha256 && current.quote === ref.quote, 'Stale or incorrect locator');
    return current;
  }

  const rows = new Map();
  need(Array.isArray(assessments) && assessments.length <= criteria.size, 'Invalid checklist dispositions');
  for (const row of assessments) {
    const item = criteria.get(row?.id);
    need(item && !rows.has(row.id) && text(row.reason), 'Unknown, duplicate or unexplained disposition');
    need(['present', 'missing', 'unclear', 'inapplicable'].includes(row.status), 'Invalid item status');
    need(row.status !== 'inapplicable' || item.conditional, 'Unconditional item cannot be marked inapplicable');
    rows.set(row.id, { id: row.id, status: row.status, reason: row.reason, evidence: located('draft', row.evidence) });
  }
  const checklist = [...criteria.keys()].map(key => rows.get(key) ?? {
    id: key, status: 'not-recorded', reason: 'No current disposition was supplied.', evidence: null,
  });

  const screening = located('draft', flow?.screening);
  const figure = located('draft', flow?.figure);
  const tally = /^Screening tally — screened: (\d+); excluded: (\d+); included: (\d+)\.$/u.exec(screening.quote);
  const node = /^Flow transcription — included: (\d+)\.$/u.exec(figure.quote);
  need(tally && node, 'Expected exact labeled count records');
  const [screened, excluded, included, shown] = [...tally.slice(1), node[1]].map(Number);
  need([screened, excluded, included, shown].every(Number.isSafeInteger), 'Count is out of bounds');
  const expected = screened - excluded;
  const flowStatus = expected < 0 || expected !== included || included !== shown ? 'inconsistent' : 'consistent';

  need(Array.isArray(claims) && claims.length > 0 && claims.length <= 32, 'Expected bounded claim inventory');
  const seen = new Set();
  const estimate = /^(?:Estimate|Ledger) ([a-z][a-z0-9-]{0,63}): (-?(?:0|[1-9]\d*)(?:\.\d+)?) points; n=([1-9]\d*)\.$/u;
  const claimFindings = claims.map(row => {
    need(id(row?.id) && !seen.has(row.id), 'Invalid or duplicate claim');
    seen.add(row.id);
    const draft = located('draft', row.draft);
    const ledger = located('ledger', row.ledger);
    const a = estimate.exec(draft.quote), b = estimate.exec(ledger.quote);
    need(a && b && draft.quote.startsWith('Estimate ') && ledger.quote.startsWith('Ledger ') && a[1] === row.id,
      'Invalid estimate or ledger statement');
    return { id: row.id, draft, ledger, status: a.slice(1).every((part, i) => part === b[i + 1]) ? 'declared-values-match' : 'binding-mismatch' };
  });

  const worklist = citationWorklist(Buffer.from(records.draft), Buffer.from(records.bibliography));
  const citations = worklist.structural.map(issue => ({ ...issue,
    evidence: at(records, 'draft', worklist.occurrences.find(({ id: key }) => key === issue.id)?.line ?? issue.line),
  }));
  const blockers = [
    ...checklist.filter(({ status }) => ['missing', 'unclear', 'not-recorded'].includes(status)).map(({ id }) => `item:${id}`),
    ...(flowStatus === 'inconsistent' ? ['flow:count-mismatch'] : []),
    ...claimFindings.filter(({ status }) => status === 'binding-mismatch').map(({ id }) => `claim:${id}`),
    ...citations.map(issue => `citation:${issue.id ?? issue.line}:${issue.code}`),
  ];
  return { pins, checklistVersion: version, checklist, flow: { status: flowStatus, expected, included, shown, screening, figure },
    claims: claimFindings, citations, blockers, readiness: blockers.length ? 'withheld' : 'not-assessed' };
}

export function catalogReceiptStatus(receipt, currentInput) {
  const pins = inputPins(currentInput);
  return Object.entries(pins).every(([key, value]) => receipt?.pins?.[key] === value) ? 'current' : 'stale';
}

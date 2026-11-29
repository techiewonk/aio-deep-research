// Offline transforms for held records. No fetches, file resolution or native app access.
const record = (ok, message) => { if (!ok) throw new Error(message); };
const text = (value, max = 4096) => typeof value === 'string' && value.length <= max && !!value.trim();
const key = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
const pin = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const list = (value, max = 128) => Array.isArray(value) && value.length <= max;
const uniqueKeys = rows => list(rows) && new Set(rows.map(row => row?.id)).size === rows.length && rows.every(row => key(row?.id));

function aliasKey(kind, value) {
  if (!text(value, 256)) return null;
  if (kind === 'doi') {
    const doi = value.trim().replace(/^(?:doi:\s*|https:\/\/doi\.org\/)/i, '');
    return /^10\.\d{4,9}\/\S+$/.test(doi) ? `doi:${doi.toLowerCase()}` : null;
  }
  return kind === 'repository' ? `repository:${value.trim()}` : null;
}

export function buildNoteIndex(papers, notes) {
  record(uniqueKeys(papers) && uniqueKeys(notes), 'Expected bounded paper and note records with unique IDs');
  const aliases = new Map();
  for (const paper of papers) {
    record(list(paper.verifiedAliases, 16), 'Expected locally verified aliases');
    for (const { kind, value } of paper.verifiedAliases) {
      const alias = aliasKey(kind, value);
      record(alias && (!aliases.has(alias) || aliases.get(alias) === paper.id), 'Invalid or ambiguous verified alias');
      aliases.set(alias, paper.id);
    }
  }
  const resolve = reference => aliases.get(aliasKey(reference?.kind, reference?.value));
  const known = new Map(notes.map(note => [note.id, note]));
  const first = new Map();
  const rows = notes.map(note => {
    const paperId = resolve(note.reference);
    record(paperId && text(note.text) && list(note.tags, 16) && note.tags.every(tag => text(tag, 80)) &&
      text(note.population, 80), 'Invalid note or unknown source identity');
    const replacement = note.supersededBy == null ? null : known.get(note.supersededBy);
    record(note.supersededBy == null || (replacement && replacement !== note && replacement.supersededBy == null &&
      resolve(replacement.reference) === paperId && replacement.population === note.population), 'Invalid supersession');
    const signature = JSON.stringify([paperId, note.text]);
    const duplicateOf = replacement ? null : first.get(signature) ?? null;
    if (!replacement && duplicateOf === null) first.set(signature, note.id);
    return { ...structuredClone(note), paperId, duplicateOf };
  });
  return {
    lookup({ tag, population, reference } = {}) {
      return structuredClone(rows.filter(row => row.supersededBy == null &&
        (tag === undefined || row.tags.includes(tag)) && (population === undefined || row.population === population) &&
        (reference === undefined || resolve(reference) === row.paperId)));
    },
    history: () => structuredClone(rows),
  };
}

export function attributeTranscript(turns, selections, evidence) {
  record(uniqueKeys(turns) && uniqueKeys(evidence) && list(selections), 'Invalid transcript packet');
  for (const turn of turns) record(typeof turn.time === 'string' && /^\d{2}:[0-5]\d:[0-5]\d\.\d{3}$/.test(turn.time) &&
    text(turn.speaker, 80) && text(turn.text), 'Invalid transcript turn');
  for (const item of evidence) record(pin(item.sha256) && text(item.locator, 128), 'Missing held evidence pin or locator');
  const turnById = new Map(turns.map(turn => [turn.id, turn]));
  const evidenceById = new Map(evidence.map(item => [item.id, item]));
  return selections.map(({ turnId, quote, evidenceId = null }) => {
    const turn = turnById.get(turnId);
    const source = evidenceId === null ? null : evidenceById.get(evidenceId);
    const offset = turn?.text.indexOf(quote) ?? -1;
    record(turn && text(quote) && offset >= 0 && turn.text.indexOf(quote, offset + 1) < 0 &&
      (evidenceId === null || source), 'Claim must name one exact turn span and any held evidence must resolve');
    return { turnId, claim: quote, offset, time: turn.time, speaker: turn.speaker,
      status: source ? 'evidence-linked' : 'unverified', evidence: source ? { id: source.id, sha256: source.sha256, locator: source.locator } : null };
  });
}

const header = '<!-- held-reading-note/v1 ';
const generated = '\n```json\n';
const manualBoundary = '\n```\n\n';
const maxMarkdown = 1_048_576;
const page = value => Number.isSafeInteger(value) && value >= 1;
const pageLink = (pdfSha256, physicalPage) => `./pdf/${pdfSha256}.pdf#page=${physicalPage}`;
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');

function validateNote({ noteId, citationKey, itemKey, pdfSha256, annotations, manual }) {
  record(key(noteId) && key(citationKey) && key(itemKey) && pin(pdfSha256) && uniqueKeys(annotations) &&
    typeof manual === 'string' && manual.length <= 32768 && Buffer.from(manual).toString('utf8') === manual, 'Invalid held reading note');
  const validAnchor = anchor => page(anchor?.physicalPage) && text(anchor.printedPage, 80) &&
    anchor.link === pageLink(pdfSha256, anchor.physicalPage);
  for (const annotation of annotations) {
    record(text(annotation.text) && (annotation.anchor === null || validAnchor(annotation.anchor)) &&
      list(annotation.history) && annotation.history.every(old => validAnchor(old) && old.status === 'superseded'), 'Invalid annotation or anchor history');
  }
}

export function renderNote(note) {
  validateNote(note);
  const { noteId, citationKey, itemKey, pdfSha256, annotations, manual } = note;
  const markdown = `${header}${json({ noteId, citationKey, itemKey, pdfSha256 })} -->${generated}${json(annotations)}${manualBoundary}${manual}`;
  record(markdown.length <= maxMarkdown, 'Reading note Markdown exceeds its format limit');
  return markdown;
}

export function readNote(markdown) {
  record(typeof markdown === 'string' && markdown.length <= maxMarkdown && markdown.startsWith(header), 'Expected bounded v1 reading note Markdown');
  const start = markdown.indexOf(' -->' + generated);
  const end = markdown.indexOf(manualBoundary, start + 4 + generated.length);
  record(start >= header.length && end >= 0, 'Missing generated span or manual boundary');
  const note = { ...JSON.parse(markdown.slice(header.length, start)),
    annotations: JSON.parse(markdown.slice(start + 4 + generated.length, end)), manual: markdown.slice(end + manualBoundary.length) };
  record(renderNote(note) === markdown, 'Noncanonical reading note Markdown');
  return note;
}

export function refreshNote(markdown, item) {
  const held = readNote(markdown);
  record(item?.key === held.itemKey && item.pdfSha256 === held.pdfSha256 && list(item.annotations), 'Expected matching held item and PDF pin');
  const annotations = new Map(held.annotations.map(row => [row.id, row]));
  const seen = new Set();
  const missing = [];
  for (const row of item.annotations) {
    record(key(row?.key) && !seen.has(row.key) && text(row.annotationText), 'Invalid or repeated annotation');
    seen.add(row.key);
    const old = annotations.get(row.key);
    if (row.pageIndex == null || row.annotationPageLabel == null || row.annotationPageLabel === '') {
      missing.push({ id: row.key, status: 'missing-page-anchor' });
      continue; // Incomplete import is not a correction or a deletion of the held row.
    }
    const physicalPage = row.pageIndex + 1;
    record(Number.isSafeInteger(row.pageIndex) && page(physicalPage) && text(row.annotationPageLabel, 80), 'Invalid page locator');
    const anchor = { physicalPage, printedPage: row.annotationPageLabel, link: pageLink(held.pdfSha256, physicalPage) };
    const history = old?.history ?? [];
    const moved = old?.anchor && (old.anchor.physicalPage !== physicalPage || old.anchor.printedPage !== anchor.printedPage);
    annotations.set(row.key, { id: row.key, text: row.annotationText, anchor,
      history: moved ? [...history, { ...old.anchor, status: 'superseded' }] : history });
  }
  return { markdown: renderNote({ ...held, annotations: [...annotations.values()] }), missing };
}

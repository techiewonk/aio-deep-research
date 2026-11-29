import { createHash } from 'node:crypto';

export const sha256 = value => createHash('sha256').update(value).digest('hex');
const points = value => Array.from(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

// Only exact claims in the declared fixture format are eligible for support.
export function inspectProposal(raw, source) {
  let proposal;
  try { proposal = JSON.parse(raw); }
  catch { return { state: 'malformed-json' }; }
  if (!proposal || !nonempty(proposal.field) || !Number.isFinite(proposal.value) ||
      (proposal.unit !== undefined && !nonempty(proposal.unit)) ||
      (proposal.condition !== undefined && !nonempty(proposal.condition))) {
    return { state: 'invalid-schema' };
  }
  const { field, value, unit, condition, locator } = proposal;
  if (unit === undefined) return { state: 'missing-unit', field };
  const excerpt = `${field}: ${value} ${unit}${condition === undefined ? '' : ` at ${condition}`}.`;
  const { sourceId, sha256: pin, start, end } = locator ?? {};
  const chars = points(source.text);
  if (sourceId !== source.id || pin !== sha256(source.text) || !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) || start < 0 || end <= start || end > chars.length ||
      (start > 0 && chars[start - 1] !== '\n') || (end < chars.length && chars[end] !== '\n') ||
      chars.slice(start, end).join('') !== excerpt) {
    return { state: 'unsupported', field };
  }
  return { state: 'verified-literal', field, value, unit, ...(condition === undefined ? {} : { condition }),
    locator: { sourceId, sha256: pin, start, end }, excerpt };
}

export function replayProposals(proposals, source) {
  const attempts = [];
  for (let i = 0; i < Math.min(proposals.length, 2); i++) {
    const check = inspectProposal(proposals[i], source);
    attempts.push(check);
    if (check.state === 'verified-literal') return { state: 'verified-literal', attempts, accepted: check };
  }
  return { state: 'unresolved', exhausted: attempts.length === 2, attempts, accepted: null };
}

// The fixture supplies typed section elements; this does not infer document layout.
function indexSection(section, pin) {
  return section.elements.map(({ id, kind, text }) => ({ id, kind, locator: {
    sourceSha256: pin, section: section.id, element: id, kind, start: 0, end: points(text).length
  } }));
}

export function checkpointStructure(sections, split) {
  if (!Number.isSafeInteger(split) || split < 1 || split >= sections.length) throw new Error('invalid split');
  const sourceSha256 = sha256(JSON.stringify(sections));
  return { split, sourceSha256, before: sections.slice(0, split).flatMap(section => indexSection(section, sourceSha256)) };
}

export function resumeStructure(sections, checkpoint) {
  const { split, sourceSha256, before } = checkpointStructure(sections, checkpoint.split);
  if (checkpoint.sourceSha256 !== sourceSha256) throw new Error('stale source digest');
  if (JSON.stringify(checkpoint.before) !== JSON.stringify(before)) throw new Error('checkpoint locator mismatch');
  const after = sections.slice(split).flatMap(section => indexSection(section, sourceSha256));
  const all = [...checkpoint.before, ...after];
  const locate = (id, kind) => all.find(entry => entry.id === id && entry.kind === kind)?.locator ?? null;
  return {
    split, sourceSha256, references: all.filter(entry => entry.kind === 'reference').map(entry => {
      const caption = locate(entry.id, 'caption');
      const table = locate(entry.id, 'table');
      return { id: entry.id, reference: entry.locator, caption, table,
        state: !table ? 'unresolved' : 'located', reason: !table ? (caption ? 'caption-only' : 'table-missing') : null };
    })
  };
}

// Replay annotations for held synthetic image bytes; never acts as OCR or visual review.
export function inspectRegions(image, manifest) {
  const imageSha256 = sha256(image);
  if (imageSha256 !== manifest.imageSha256) throw new Error('image digest mismatch');
  return manifest.regions.map(({ id, box, reference, transcription, blurred }) => {
    const locator = { imageSha256, region: id, box: [...box] };
    const discrepancies = [
      ['minus-sign', /[−]/gu], ['subscript', /[₀-₉]/gu]
    ].filter(([, symbol]) => (reference.match(symbol)?.length ?? 0) > (transcription.match(symbol)?.length ?? 0))
      .map(([name]) => `dropped-${name}`);
    return { locator, transcription, discrepancies,
      state: blurred || transcription !== reference ? 'pending-visual-review' : 'unchanged',
      uncertainty: blurred ? 'blurred-word' : null };
  });
}

// The local BioC JSON fixture declares absolute UTF-8 byte offsets for its passages.
export function mapBioCSpan(document, request) {
  if (!nonempty(request.pmid) || document.id !== request.pmid) throw new Error('record ID mismatch');
  const passages = document.passages.filter(item => item.infons?.section_type === request.section);
  const unresolved = reason => ({ state: 'unresolved', reason, locator: null });
  if (passages.length !== 1) return unresolved(passages.length ? 'ambiguous-section' : 'missing-section-mapping');
  const { text, offset } = passages[0];
  const { startByte, endByte } = request;
  if (typeof text !== 'string' || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(startByte) || !Number.isSafeInteger(endByte) || endByte <= startByte) {
    return unresolved('invalid-offset-mapping');
  }
  const chars = points(text);
  const boundaries = new Map([[offset, 0]]);
  let byte = offset;
  for (const [index, char] of chars.entries()) {
    byte += Buffer.byteLength(char);
    boundaries.set(byte, index + 1);
  }
  const start = boundaries.get(startByte);
  const end = boundaries.get(endByte);
  if (start === undefined || end === undefined) return unresolved('invalid-offset-mapping');
  return { state: 'located', excerpt: chars.slice(start, end).join(''), locator: {
    sourceId: document.id, sourceSha256: sha256(JSON.stringify(document)), section: request.section,
    startByte, endByte, start, end, offsetUnit: 'section-relative Unicode code points'
  } };
}

export function compareField(field, documents) {
  return documents.map(({ source, proposals }) => {
    const candidates = proposals.map(raw => inspectProposal(raw, source))
      .filter(check => check.state === 'verified-literal' && check.field === field);
    const distinct = [...new Map(candidates.map(check => [JSON.stringify(check.locator), check])).values()];
    const selected = distinct.length === 1 ? distinct[0] : null;
    return { sourceId: source.id, field, value: selected?.value ?? null, locator: selected?.locator ?? null,
      reviewerState: selected ? 'source-matched' : proposals.length ? 'needs-review' : 'not-found',
      candidates: distinct.map(({ locator }) => locator) };
  });
}

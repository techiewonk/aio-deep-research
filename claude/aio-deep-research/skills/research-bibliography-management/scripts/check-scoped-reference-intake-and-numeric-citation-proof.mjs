// Pure preview of a normalized, already-held export. No provider, file, or write interface.
// A revision is one captured batch, not a provider record version or page offset.
const identity = ({ edition, title }, catalogId) => ({ edition, title, ...(catalogId === undefined ? {} : { catalogId }) });
const citation = (item, collections, catalogId = item.catalogId) => ({ id: item.id, ...identity(item, catalogId), collections });
const digestPattern = /^[a-f0-9]{64}(?![\s\S])/;

function checkPin(note, attachments, findings) {
  const { attachmentId, sha256, locator } = note.pin;
  const pin = { attachmentId, sha256, locator };
  const report = (code, status) => {
    findings.push({ code, noteId: note.id, itemId: note.itemId, edition: note.edition, attachmentId });
    return { ...note, pin, attachmentStatus: status };
  };
  if (!digestPattern.test(sha256 ?? '')) return report('missing-attachment-digest', 'unresolved');
  const matches = attachments.filter(file => file.itemId === note.itemId && file.edition === note.edition && file.id === attachmentId);
  if (matches.length !== 1) return report('exact-attachment-not-held', 'unresolved');
  if (!digestPattern.test(matches[0].sha256 ?? '')) return report('missing-attachment-digest', 'unresolved');
  if (matches[0].sha256 !== sha256) return report('attachment-digest-mismatch', 'unresolved');
  return { ...note, pin, attachmentStatus: 'matched-held-digest' };
}

export function previewIntake(held, recorded, scope) {
  const { previousRevision, throughRevision, batches } = recorded;
  if (![held.revision, previousRevision, throughRevision].every(n => Number.isSafeInteger(n) && n >= 0) ||
      throughRevision < previousRevision) throw new Error('Invalid revision window');
  const permitted = new Set(scope.collections);
  const items = new Map();
  const notes = new Map();
  const findings = [];
  for (const item of held.items) {
    const collections = item.collections.filter(id => permitted.has(id));
    if (collections.length) items.set(item.id, citation(item, [...new Set(collections)]));
  }
  let appliedThrough = held.revision;
  let partial = false;
  if (held.revision !== previousRevision) {
    partial = true;
    findings.push({ code: 'base-revision-mismatch', expected: held.revision, observed: previousRevision });
  } else {
    for (const batch of batches) {
      const expected = appliedThrough + 1;
      if (batch.revision !== expected || batch.revision > throughRevision) {
        partial = true;
        findings.push({ code: 'revision-gap', expected, observed: batch.revision });
        break;
      }
      for (const row of batch.items) {
        const collections = row.collections.filter(id => permitted.has(id));
        if (!collections.length) continue;
        const existing = items.get(row.id);
        if (existing && (existing.edition !== row.edition || existing.title !== row.title ||
            (existing.catalogId !== undefined && row.catalogId !== undefined && existing.catalogId !== row.catalogId))) {
          findings.push({ code: 'item-conflict', id: row.id, retained: identity(existing, existing.catalogId),
            incoming: identity(row, row.catalogId), revision: batch.revision });
          continue;
        }
        items.set(row.id, citation(row, [...new Set([...(existing?.collections ?? []), ...collections])], row.catalogId ?? existing?.catalogId));
        for (const attachment of row.attachments ?? []) {
          if (attachment.access === 'restricted' && !findings.some(finding => finding.code === 'blocked-text-transfer' &&
              finding.itemId === row.id && finding.edition === row.edition && finding.attachmentId === attachment.id)) {
            findings.push({ code: 'blocked-text-transfer', itemId: row.id, edition: row.edition, attachmentId: attachment.id });
          }
        }
        for (const note of row.notes ?? []) {
          const noteCollections = note.collections.filter(id => collections.includes(id));
          if (!noteCollections.length || note.edition !== row.edition || !scope.noteIds.includes(note.id)) continue;
          const existingNote = notes.get(note.id);
          const pin = note.pin && { attachmentId: note.pin.attachmentId, sha256: note.pin.sha256 ?? null, locator: note.pin.locator };
          if (existingNote && (existingNote.itemId !== row.id || existingNote.edition !== note.edition ||
              existingNote.kind !== note.kind || JSON.stringify(existingNote.pin) !== JSON.stringify(pin))) {
            throw new Error('Ambiguous scoped note identity');
          }
          notes.set(note.id, { id: note.id, kind: note.kind, itemId: row.id, edition: note.edition,
            collections: [...new Set([...(existingNote?.collections ?? []), ...noteCollections])], ...(pin ? { pin } : {}) });
        }
      }
      appliedThrough = batch.revision;
    }
    if (!partial && appliedThrough < throughRevision) {
      partial = true;
      findings.push({ code: 'missing-batch', expected: appliedThrough + 1 });
    }
  }
  const observedNotes = [...notes.values()].map(note => note.pin ? checkPin(note, held.attachments ?? [], findings) : note);
  return { status: partial ? 'partial' : findings.some(finding => finding.code === 'item-conflict') ? 'conflicted' : 'captured-window',
    previousRevision, throughRevision, appliedThrough, items: [...items.values()], notes: observedNotes,
    findings, deletionAssessment: 'not-performed' };
}

// A local review receipt, never an instruction to mutate the held library.
export function previewFieldDeltas(before, proposed) {
  const deltas = [];
  for (const field of ['tags', 'attachmentLinks']) {
    const old = [...before[field]];
    const next = [...proposed[field]];
    if (old.length === next.length && old.every((value, index) => value === next[index])) continue;
    deltas.push({ field, before: old, proposed: next,
      decision: field === 'tags' ? 'permitted' : 'blocked' });
  }
  return { deltas, batchAcceptance: deltas.some(delta => delta.decision === 'blocked') ? 'blocked' : 'preview-only' };
}

// Pin the local first-use rule, not an external CSL file or a renderer.
const numericStyle = 'vancouver-first-use@1';
export function verifyFirstUse({ style, paragraphs, referenceKeys }) {
  if (style !== numericStyle) throw new Error('Unrecognized numeric style pin');
  const references = new Set(referenceKeys);
  const assigned = new Map();
  const findings = [];
  for (const { id, citations } of paragraphs) {
    for (const [index, { key, number }] of citations.entries()) {
      if (!assigned.has(key)) {
        assigned.set(key, assigned.size + 1);
        if (!references.has(key)) findings.push({ code: 'missing-reference', key });
      }
      const expected = assigned.get(key);
      if (number !== expected) findings.push({ code: 'stale-first-use-number', paragraphId: id, index, key, observed: number, expected });
    }
  }
  return { style, findings };
}

import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pinMatches = (bytes, pin) => bytes != null && digest(bytes) === pin;
const nonempty = text => typeof text === 'string' && text.trim().length > 0;

// No renderer: observations are supplied, never inferred from source markup.
export function reconstructionReceipt({ reference, editable, page, labels, mapping, scale, proof }) {
  const issues = [];
  for (const [name, file] of Object.entries({ reference, editable, page })) {
    if (!file || !pinMatches(file.bytes, file.sha256)) issues.push(`${name}-pin`);
  }
  if (!proof || proof.referenceSha256 !== reference?.sha256 ||
      proof.sourceSha256 !== editable?.sha256 || proof.pageSha256 !== page?.sha256 ||
      !Number.isFinite(scale) || scale <= 0 || proof.scale !== scale) {
    issues.push('intended-size-proof-missing-or-stale');
    return { issues, observationStatus: 'not-tested' };
  }
  if (proof.geometryMatches !== true) issues.push('geometry');
  if (proof.edgesMatch !== true) issues.push('edges');
  const mappedSources = new Set();
  for (const [id, label] of Object.entries(labels)) {
    const entry = mapping[id];
    if (!nonempty(entry?.sourceRegion) || mappedSources.has(entry.sourceRegion)) issues.push(`mapping:${id}`);
    else mappedSources.add(entry.sourceRegion);
    if (entry?.ambiguous === true) issues.push(`ambiguous:${id}`);
    else if (entry?.referenceText !== label.text) issues.push(`reference-text:${id}`);
    const observed = proof.labels[id];
    if (!observed) { issues.push(`unobserved:${id}`); continue; }
    if (observed.text !== label.text) issues.push(`page-text:${id}`);
    if (observed.clipped !== false) issues.push(`clipping:${id}`);
    if (!nonempty(label.font) || observed.font !== label.font) issues.push(`font:${id}`);
  }
  if (!Object.keys(labels).length || Object.keys(mapping).some(id => !Object.hasOwn(labels, id))) issues.push('label-inventory');
  return { issues, observationStatus: 'supplied-record-only' };
}

// Pure scaffold: no file writes and no mutation of existing work, reviewed or otherwise.
export function surveyVisuals(notes, briefs, existing) {
  if (existing != null) throw new Error('Existing survey work must not be overwritten');
  const byKey = new Map(notes.map(note => [note.key, note]));
  if (byKey.size < 3 || byKey.size !== notes.length || briefs.length < 2 ||
      notes.some(note => !nonempty(note.key) || !nonempty(note.milestone)) ||
      new Set(briefs.map(brief => brief.id)).size !== briefs.length) throw new Error('Insufficient distinct survey coverage');
  const specs = briefs.map(({ id, question, citationKeys }) => {
    if (!nonempty(id) || !nonempty(question) || !citationKeys.length) throw new Error('Incomplete survey brief');
    for (const key of citationKeys) if (!byKey.has(key)) throw new Error(`Unknown citation key: ${key}`);
    return { id, question, citationKeys: [...citationKeys] };
  });
  const dated = [], undated = [];
  for (const { key, milestone, year } of notes) {
    if (year == null) undated.push({ key, milestone, dateStatus: 'unknown' });
    else if (!Number.isSafeInteger(year) || year < 1 || year > 9999) throw new Error(`Invalid year: ${key}`);
    else dated.push({ key, milestone, year });
  }
  dated.sort((a, b) => a.year - b.year);
  return { timeline: { dated, undated }, briefs: specs };
}

export function posterReview(plan, { master, pdf, proof } = {}) {
  const issues = [];
  const roles = ['question', 'result', 'caveat'];
  if (!roles.every(role => Number.isSafeInteger(plan.areaPercent[role]) && plan.areaPercent[role] > 0) ||
      roles.reduce((sum, role) => sum + plan.areaPercent[role], 0) !== 100 ||
      plan.areaPercent.result <= Math.max(plan.areaPercent.question, plan.areaPercent.caveat)) issues.push('panel-budget');
  if (!nonempty(plan.primaryResult) || ![plan.walkBy, plan.explanation].every(item =>
    item.result === plan.primaryResult && nonempty(item.script) && item.script.includes(plan.primaryResult))) issues.push('primary-result-drift');
  if (plan.walkBy.seconds !== 30 || !Number.isSafeInteger(plan.explanation.seconds) ||
      plan.explanation.seconds <= 30) issues.push('walkthrough-timing');
  if (!master || !pdf || !proof || proof.planSha256 !== digest(JSON.stringify(plan)) || !pinMatches(master.bytes, proof.masterSha256) ||
      !pinMatches(pdf.bytes, proof.pdfSha256) || plan.scale <= 0 || !Number.isFinite(plan.scale) || proof.scale !== plan.scale) {
    return { issues, observationStatus: 'not-tested' };
  }
  if (proof.caveatClipped !== false) issues.push('clipped-or-unobserved-caveat');
  if (proof.axisReadable !== true) issues.push('unreadable-or-unobserved-axis');
  return { issues, observationStatus: 'supplied-record-only' };
}

// A bounded outline, not a presentation generator. The fixed paper is a local JSON record.
export function conferenceOutline(paperBytes, paperSha256) {
  if (!pinMatches(paperBytes, paperSha256)) throw new Error('Paper revision mismatch');
  const { question, method, result, caveat } = JSON.parse(paperBytes);
  if (![question, method, result, caveat].every(nonempty)) throw new Error('Incomplete paper record');
  return { paperSha256, slides: [
    { id: 'question', seconds: 90, text: question, notes: `Introduce the question: ${question}` },
    { id: 'method', seconds: 150, text: method, notes: `Explain the setup: ${method}` },
    { id: 'result', seconds: 240, text: result, notes: `Explain the primary result: ${result}` },
    { id: 'caveat', seconds: 120, text: caveat, notes: `Close with the limitation: ${caveat}` },
  ] };
}

export function reviewConferenceOutline(paperBytes, paperSha256, outline, exportRecord, pdfBytes) {
  const expected = conferenceOutline(paperBytes, paperSha256);
  const issues = [];
  if (outline.paperSha256 !== paperSha256) issues.push('outline-paper-revision');
  if (outline.slides.length !== expected.slides.length || outline.slides.some((slide, i) => slide.id !== expected.slides[i]?.id)) issues.push('slide-order');
  if (outline.slides.some(slide => !Number.isSafeInteger(slide.seconds) || slide.seconds <= 0) ||
      outline.slides.reduce((sum, slide) => sum + slide.seconds, 0) !== 600) issues.push('ten-minute-budget');
  for (const { id, text } of expected.slides) {
    const actual = outline.slides.find(slide => slide.id === id);
    if (actual?.text !== text || !nonempty(actual?.notes) || !actual.notes.includes(text)) issues.push(`missing-or-changed:${id}`);
  }
  if (!exportRecord || exportRecord.outlineSha256 !== digest(JSON.stringify(outline)) ||
      !pinMatches(pdfBytes, exportRecord.pdfSha256)) issues.push('stale-or-unbound-pdf');
  return issues;
}

const recordDigest = record => digest(JSON.stringify(record));

// Proposal only. Panel identities are stable; displays are recomputed from the new order.
export function previewSequence({ figures, references, missingAnalysis = [] }, order, removals = []) {
  const byId = new Map(figures.map(figure => [figure.id, figure]));
  const panels = new Map(figures.flatMap(figure => figure.panels.map(panel => [panel.id, { ...panel, figureId: figure.id }])));
  if (byId.size !== figures.length || panels.size !== figures.reduce((n, f) => n + f.panels.length, 0) ||
      order.length !== figures.length || new Set(order).size !== figures.length || order.some(id => !byId.has(id))) {
    throw new Error('Invalid figure or panel inventory');
  }
  const sourceSha256 = recordDigest({ figures, references, missingAnalysis });
  const omit = new Set(removals.map(decision => decision.panelId));
  for (const decision of removals) {
    const panel = panels.get(decision.panelId), replacement = panels.get(decision.duplicateOf);
    if (decision.action !== 'remove-redundant' || decision.sourceSha256 !== sourceSha256 || !nonempty(decision.reason) ||
        !panel || !replacement || digest(panel.bytes) !== digest(replacement.bytes) || omit.has(replacement.id)) {
      throw new Error('Removal needs a matching explicit redundancy decision with a retained duplicate');
    }
  }
  if (omit.size !== removals.length) throw new Error('Duplicate removal decision');
  const ordered = order.map(id => {
    const retained = byId.get(id).panels.filter(panel => !omit.has(panel.id));
    if (!retained.length) throw new Error('Cannot empty a figure');
    const bytes = JSON.stringify(retained.map(panel => [panel.id, panel.bytes]));
    return { id, bytes, panels: retained.map(panel => ({ id: panel.id, sha256: digest(panel.bytes) })), sha256: digest(bytes) };
  });
  const reconciled = references.map(({ locator, panelId }) => {
    const decision = removals.find(item => item.panelId === panelId);
    const target = panels.get(decision?.duplicateOf ?? panelId);
    if (!target) throw new Error(`Unknown panel reference: ${panelId}`);
    const index = order.indexOf(target.figureId);
    return { locator, panelId: target.id, display: `Figure ${index + 1}, panel ${ordered[index].panels.findIndex(p => p.id === target.id) + 1}` };
  });
  const evidence = byId.get(order[0])?.openingEvidence;
  if (!nonempty(evidence)) throw new Error('Opening figure needs an evidence anchor');
  const preview = { sourceSha256, openingEvidence: evidence, ordered, references: reconciled,
    omissions: removals.map(decision => ({ ...decision })), missingAnalysis: missingAnalysis.map(id => ({ id, status: 'open' })) };
  return { ...preview, previewSha256: recordDigest(preview) };
}

export function sequenceRereview(preview, observed) {
  if (preview.previewSha256 !== observed.previewSha256 || preview.previewSha256 !==
      recordDigest(Object.fromEntries(Object.entries(preview).filter(([key]) => key !== 'previewSha256')))) {
    throw new Error('Stale sequence re-review');
  }
  return { observationStatus: 'supplied-record-only',
    omissions: preview.omissions.map(({ panelId }) => ({ panelId,
      status: observed.omittedPanelIds.includes(panelId) ? 'recorded-absent' : 'open' })),
    missingAnalysis: preview.missingAnalysis.map(item => ({ ...item })) };
}

const escapeXml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Generate only plain SVG text from a supplied transcription; no OCR or image transfer.
export function rebuildLabels(reference, draft, corrections = []) {
  if (!pinMatches(reference.bytes, reference.sha256)) throw new Error('Reference digest mismatch');
  if (!draft) {
    if (corrections.length) throw new Error('Corrections require editable reconstruction');
    return { mode: 'reference-only', referenceSha256: reference.sha256, bytes: reference.bytes };
  }
  if (!pinMatches(draft.bytes, draft.sha256)) throw new Error('Draft digest mismatch');
  const rows = JSON.parse(draft.bytes);
  if (!Array.isArray(rows) || !rows.length || rows.length > 20 || new Set(rows.map(row => row.id)).size !== rows.length ||
      rows.some(row => !/^[a-z][a-z0-9-]{0,40}$/.test(row.id) || !nonempty(row.sourceRegion) || !nonempty(row.text) || row.text.length > 80)) {
    throw new Error('Invalid label transcription');
  }
  const changes = new Map(corrections.map(change => [change.id, change]));
  if (changes.size !== corrections.length || corrections.some(({ id, from, to }) =>
    rows.find(row => row.id === id)?.text !== from || !nonempty(from) || !nonempty(to) || to === from || to.length > 80)) {
    throw new Error('Correction must bind the exact prior label');
  }
  const labels = Object.fromEntries(rows.map(row => [row.id, { text: changes.get(row.id)?.to ?? row.text, font: 'serif' }]));
  const mapping = Object.fromEntries(rows.map(row => [row.id, {
    sourceRegion: row.sourceRegion, ambiguous: row.ambiguous === true,
    referenceText: row.referenceText ?? row.text,
  }]));
  const textNodes = rows.map(({ id }, i) => `  <text id="${id}" x="2" y="${16 * (i + 1)}" font-family="serif">${escapeXml(labels[id].text)}</text>`);
  const bytes = `<svg xmlns="http://www.w3.org/2000/svg">\n${textNodes.join('\n')}\n</svg>\n`;
  return { mode: 'editable-reconstruction', referenceSha256: reference.sha256, draftSha256: draft.sha256,
    editable: { bytes, sha256: digest(bytes) }, corrections: corrections.map(change => ({ ...change })), labels, mapping };
}

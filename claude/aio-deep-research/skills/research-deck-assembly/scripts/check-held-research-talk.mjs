import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
const seconds = value => Number.isSafeInteger(value) && value > 0 && value <= 86400;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const esc = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const passageLocator = '/results/0/passage';
const figureLocator = '/figures/0';

function bounded(bytes, max, label) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= max, `Expected bounded ${label} bytes.`);
  return bytes;
}

function decode(bytes) {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

function record(bytes, label, canonical = false) {
  const text = decode(bounded(bytes, 128 * 1024, label));
  const value = JSON.parse(text);
  if (canonical) requireThat(text === `${JSON.stringify(value, null, 2)}\n`, `Expected canonical ${label} JSON.`);
  return value;
}

// Supplemental check after deck.mjs verify; consumes snapshots of the same kit.
// Pins are supplied declarations, not authenticated records or a visual review.
export function checkHeldResearchTalk({ paper, figure, handoff, outline, notes, html, privateNotes, receipt }) {
  const source = record(paper, 'paper', true);
  const pins = record(handoff, 'handoff', true);
  requireThat(pins?.schemaVersion === 1 && pins.kind === 'synthetic-research-talk-handoff' &&
    typeof source?.revision === 'string' && source.revision.length > 0 && source.revision === pins.paperRevision &&
    sha(paper) === pins.paperSha256, 'Paper revision or bytes differ.');
  const quote = source.results?.[0]?.passage;
  requireThat(Array.isArray(source.results) && source.results.length === 1 && typeof quote === 'string' && quote.trim() &&
    pins.claim?.locator === passageLocator && pins.claim.quote === quote, 'Exact passage mismatch.');
  const asset = source.figures?.[0];
  requireThat(Array.isArray(source.figures) && source.figures.length === 1 && id(asset?.id) &&
    typeof asset.caption === 'string' && asset.caption.trim() && pins.figure?.locator === figureLocator &&
    hex(asset.sha256) && pins.figure.sha256 === asset.sha256 &&
    sha(bounded(figure, 1024 * 1024, 'source figure')) === asset.sha256, 'Source figure mismatch.');

  const edit = record(outline, 'outline');
  const inputNotes = record(notes, 'input notes');
  const separate = record(privateNotes, 'private notes');
  const build = record(receipt, 'build receipt');
  const rendered = decode(bounded(html, 2 * 1024 * 1024, 'HTML export'));
  const exportSha256 = sha(html);
  const artifacts = [
    { path: 'public/deck.html', sha256: exportSha256, bytes: html.length },
    { path: 'private/speaker-notes.json', sha256: sha(privateNotes), bytes: privateNotes.length },
  ];
  requireThat(build?.schemaVersion === 1 && build.kind === 'research-deck-build-receipt' &&
    build.outlineSha256 === sha(outline) && build.notesInputSha256 === sha(notes) && build.useRevision === edit?.useRevision &&
    Array.isArray(build.artifacts) && build.artifacts.length === artifacts.length && artifacts.every(expected =>
      build.artifacts.filter(item => item?.path === expected.path && item.sha256 === expected.sha256 &&
        item.bytes === expected.bytes).length === 1), 'Kit bytes differ.');

  const slides = edit?.slides;
  requireThat(edit?.kind === 'reviewed-research-deck' && Array.isArray(slides) &&
    same(slides.map(slide => slide?.kind), ['orientation', 'result', 'takeaway']) && slides.every(slide => id(slide.id) &&
      typeof slide.title === 'string' && typeof slide.statement === 'string'), 'Expected three ordered talk slides.');
  const order = slides.map(slide => slide.id);
  const ids = order.map(slideId => `s-${slideId}`);
  const sections = [...rendered.matchAll(/<section id="(s-[\w-]+)"[^>]*>(.*?)<\/section>/gs)];
  requireThat(new Set(order).size === 3 && same(build.slideOrder, order) &&
    same(sections.map(section => section[1]), ids), 'Render IDs or slide order differ.');
  requireThat(slides.every((slide, i) => sections[i][2].includes(
    `<h2 id="h-${slide.id}">${esc(slide.title)}</h2><p>${esc(slide.statement)}</p>`)), 'Slide content differs from the outline.');

  const slide = slides[1];
  const renderId = ids[1];
  const section = sections[1][2];
  const result = build.results?.[0];
  const claimSha256 = sha(JSON.stringify([slide.claimId, edit.useRevision, 'measured', slide.statement]));
  requireThat(Array.isArray(build.results) && build.results.length === 1 && id(slide.claimId) && id(slide.evidenceId) &&
    slide.statement.length < quote.length && slide.statement.trim() && result?.slideId === slide.id &&
    result.claimId === slide.claimId && result.evidenceId === slide.evidenceId && result.claimSha256 === claimSha256 &&
    pins.claim.sha256 === claimSha256 && result.sourceRevision === source.revision && result.locator === passageLocator &&
    result.evidenceSha256 === pins.paperSha256 &&
    section.includes(`<p class="source">Evidence ${slide.evidenceId} · ${passageLocator}</p>`), 'Claim lineage differs.');

  const imageCount = [...rendered.matchAll(/<img\b/gi)].length;
  const image = section.match(/<figure><img src="data:image\/png;base64,([A-Za-z0-9+/=]+)"[^>]*><figcaption>(.*?)<\/figcaption><\/figure>/s);
  requireThat(imageCount === 1 && image && image[1] === figure.toString('base64') && image[2] === esc(asset.caption) &&
    edit.figure?.id === asset.id && edit.figure.sha256 === asset.sha256 &&
    build.figure?.id === asset.id && build.figure.sha256 === asset.sha256, 'Figure lineage differs.');

  function noteRows(doc) {
    requireThat(doc?.schemaVersion === 1 && doc.kind === 'research-deck-notes' && Array.isArray(doc.notes) &&
      doc.notes.length === 3 && doc.notes.every(note => id(note?.slideId) && typeof note.text === 'string'), 'Invalid note rows.');
    return doc.notes;
  }
  const draft = new Map(noteRows(inputNotes).map(note => [note.slideId, note.text]));
  const actual = noteRows(separate);
  requireThat(draft.size === 3 && same(actual.map(note => note.slideId), order) &&
    actual.every(note => draft.get(note.slideId) === note.text), 'Separate notes differ from the slide-keyed input.');
  requireThat(seconds(pins.budgetSeconds) && Array.isArray(pins.notes) && pins.notes.length === 3 &&
    same(pins.notes.map(note => note?.slideId), order) && pins.notes.every(note => hex(note.sha256) && seconds(note.speechSeconds)),
  'Expected one pinned note and planned duration per slide in render order.');
  const findings = [];
  const timing = actual.map(({ slideId, text }, i) => {
    const notesSha256 = sha(text);
    if (notesSha256 !== pins.notes[i].sha256) findings.push({ code: 'note-drift', slideId, renderId: ids[i] });
    return { slideId, renderId: ids[i], notesSha256, speechSeconds: pins.notes[i].speechSeconds };
  });
  const totalSeconds = timing.reduce((sum, row) => sum + row.speechSeconds, 0);
  if (totalSeconds > pins.budgetSeconds) findings.push({ code: 'time-budget-exceeded' });
  const provenance = { renderId, sourceRevision: source.revision, paperSha256: pins.paperSha256 };
  return { ids, exportSha256, handoffSha256: sha(handoff), claim: { ...provenance, text: slide.statement, quote, locator: passageLocator },
    figure: { ...provenance, id: asset.id, locator: figureLocator, sha256: asset.sha256 }, timing, budgetSeconds: pins.budgetSeconds,
    totalSeconds, findings };
}

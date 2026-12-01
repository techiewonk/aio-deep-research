import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KiB = 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
const recordSha = value => sha(Buffer.from(JSON.stringify(value), 'utf8'));
const hex = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value) && value === value.trim();
const base = value => typeof value === 'string' && value === value.trim() && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(value) &&
  !value.endsWith('.') && !/^(?:con|aux|prn|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);
const text = (value, limit, empty = false) => typeof value === 'string' && value.length <= limit && value.isWellFormed() &&
  (empty || Boolean(value.trim())) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const shape = (obj, keys) => obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const esc = value => value.replace(/[&<>"']/gu, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const layout = ['public/deck.html', 'private/speaker-notes.json', 'private/build-receipt.json'];

function snapshot(path, max) {
  const before = lstatSync(path);
  requireThat(before.isFile() && before.size > 0 && before.size <= max, 'Expected a bounded regular input file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.dev === before.dev && stat.ino === before.ino && stat.size === before.size, 'Input changed before reading.');
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fstatSync(fd);
    requireThat(size === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs && after.ctimeMs === stat.ctimeMs,
      'Input changed while reading.');
    return buffer.subarray(0, size);
  } finally { closeSync(fd); }
}

function json(bytes) {
  const data = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const parsed = JSON.parse(data, (key, value, context) => {
    if (['width', 'height'].includes(key) && typeof value === 'number' && !/^[1-9]\d*$/.test(context.source)) {
      throw new Error('Pixel dimensions require exact positive integer tokens.');
    }
    return value;
  });
  const stack = [];
  let previous;
  for (const [token] of data.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const scope = stack.at(-1);
      requireThat(!scope.has(key), 'Duplicate JSON object key.');
      scope.add(key);
    }
    requireThat(stack.length <= 20, 'JSON nesting exceeds the deck limit.');
    previous = token;
  }
  return parsed;
}

function pinned(root, ref, max, label, extra = []) {
  requireThat(shape(ref, ['name', 'sha256', ...extra]) && base(ref.name) && hex(ref.sha256), `Invalid ${label} input reference.`);
  const bytes = snapshot(join(root, ref.name), max);
  requireThat(sha(bytes) === ref.sha256, `Pinned ${label} bytes differ.`);
  return bytes;
}

function uniqueRow(rows, match, label) {
  requireThat(Array.isArray(rows) && rows.length <= 256, `Invalid ${label} list.`);
  const found = rows.filter(match);
  requireThat(found.length === 1, `Expected one exact ${label} record.`);
  return found[0];
}

function resultFor(root, outline, slide) {
  const work = json(pinned(root, outline.claimWorklist, 256 * KiB, 'claim worklist'));
  const receipt = json(pinned(root, outline.claimReceipt, 256 * KiB, 'claim receipt'));
  requireThat(work?.kind === 'claim-worklist' && work.schemaVersion === 1 && text(work.manuscriptRevision, 128) &&
    receipt?.schemaVersion === 1 && receipt.status === 'coverage-recorded' && receipt.inputSha256 === outline.claimWorklist.sha256 &&
    receipt.manuscriptRevision === work.manuscriptRevision, 'The claim receipt is stale or not ready.');
  const claim = uniqueRow(work.claims, row => row?.id === slide.claimId, 'claim');
  const evidence = uniqueRow(work.evidence, row => row?.id === slide.evidenceId, 'held evidence');
  const reviewed = uniqueRow(receipt.claims, row => row?.id === slide.claimId, 'reviewed claim');
  const reviewedEvidence = uniqueRow(receipt.evidenceDigests, row => row?.id === slide.evidenceId, 'reviewed evidence');
  requireThat(claim.kind === 'measured' && text(claim.text, 900) && claim.text === slide.statement && evidence.kind === 'measured-result' &&
    evidence.access === 'available' && text(evidence.sourceRevision, 128) && text(evidence.locator, 256) && hex(evidence.contentSha256),
  'A result must match its exact reviewed statement and held result evidence.');
  const claimSha = recordSha([claim.id, work.manuscriptRevision, claim.kind, claim.text]);
  const evidenceSha = recordSha([evidence.id, evidence.kind, evidence.sourceRevision, evidence.locator, evidence.access, evidence.contentSha256]);
  requireThat(reviewed.status === 'recorded-support' && reviewed.kind === claim.kind && reviewed.claimSha256 === claimSha &&
    reviewedEvidence.sha256 === evidenceSha, 'The result lacks current recorded support.');
  requireThat(Array.isArray(work.reviews) && work.reviews.length <= 256 && Array.isArray(reviewed.reviews) &&
    reviewed.reviews.length <= 256 && reviewed.reviews.some(item => item?.evidenceId === evidence.id && item.status === 'current' &&
      item.judgment === 'supports' && typeof item.reviewerId === 'string' && work.reviews.some(link => link?.claimId === claim.id &&
        link.evidenceId === evidence.id && link.reviewerId === item.reviewerId && link.judgment === 'supports' &&
        link.claimSha256 === claimSha && link.evidenceSha256 === evidenceSha)), 'The exact evidence link lacks recorded support.');
  const held = pinned(root, outline.heldEvidence, 1024 * KiB, 'held result', ['id']);
  requireThat(outline.heldEvidence.id === evidence.id && sha(held) === evidence.contentSha256, 'Held result digest or ID differs.');
  return { claimId: claim.id, claimSha256: claimSha, evidenceId: evidence.id, evidenceSha256: evidence.contentSha256,
    sourceRevision: evidence.sourceRevision, locator: evidence.locator };
}

function figureFor(root, figure, useRevision) {
  if (figure === null) return null;
  requireThat(shape(figure, ['id', 'name', 'sha256', 'width', 'height', 'caption', 'alt', 'rightsWorklist', 'rightsReceipt']) &&
    id(figure.id) && base(figure.name) && /\.png$/i.test(figure.name) && text(figure.caption, 400) && text(figure.alt, 240) &&
    [figure.width, figure.height].every(n => Number.isInteger(n) && n > 0 && n <= 4096), 'Invalid reviewed PNG reference.');
  const bytes = pinned(root, { name: figure.name, sha256: figure.sha256 }, 1024 * KiB, 'PNG');
  requireThat(bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && bytes.readUInt32BE(8) === 13 &&
    bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.readUInt32BE(16) === figure.width && bytes.readUInt32BE(20) === figure.height,
  'PNG header or recorded dimensions differ.');
  const work = json(pinned(root, figure.rightsWorklist, 128 * KiB, 'figure rights worklist'));
  const reviewed = json(pinned(root, figure.rightsReceipt, 128 * KiB, 'figure rights receipt'));
  requireThat(work?.kind === 'figure-rights-worklist' && work.schemaVersion === 1 && work.releaseRevision === useRevision &&
    reviewed?.schemaVersion === 1 && reviewed.status === 'rights-recorded' && reviewed.releaseRevision === useRevision &&
    reviewed.inputSha256 === figure.rightsWorklist.sha256, 'Figure review is stale or not cleared as recorded.');
  const row = uniqueRow(work.figures, item => item?.id === figure.id, 'figure rights');
  const checked = uniqueRow(reviewed.figures, item => item?.id === figure.id, 'reviewed figure rights');
  requireThat(row.figureSha256 === figure.sha256 && Array.isArray(row.components) && row.components.length > 0 && row.components.length <= 64 &&
    Array.isArray(checked.components) && checked.components.length === row.components.length, 'Figure review does not cover the exact export and components.');
  const credit = [];
  const seen = new Set();
  for (const component of row.components) {
    requireThat(id(component?.id) && !seen.has(component.id) && ['original', 'reused', 'adapted'].includes(component.origin) &&
      text(component.sourceRevision, 128) && hex(component.sourceSha256), 'Invalid figure component provenance.');
    seen.add(component.id);
    const proof = uniqueRow(checked.components, item => item?.id === component.id, 'component rights');
    const status = component.rights;
    requireThat(proof.origin === component.origin && proof.status === 'clearance-recorded' && status?.decision === 'cleared' &&
      status.figureSha256 === figure.sha256 && status.releaseRevision === useRevision && status.origin === component.origin &&
      status.sourceRevision === component.sourceRevision && status.sourceSha256 === component.sourceSha256 &&
      text(status.reviewerId, 128) && text(status.evidenceRef, 1024), 'Figure component review is missing or stale.');
    if (component.origin !== 'original') {
      requireThat(text(status.creditLine, 400), 'Non-original figure component requires recorded credit.');
      credit.push(status.creditLine);
    }
  }
  return { id: figure.id, sha256: figure.sha256, bytes, width: figure.width, height: figure.height, caption: figure.caption, alt: figure.alt, credit };
}

function render(title, slides, figure) {
  const navigation = slides.map(slide => `<li><a href="#s-${esc(slide.id)}">${esc(slide.title)}</a></li>`).join('');
  const sections = slides.map((slide, i) => {
    const image = figure && slide.kind === 'result' ? `<figure><img src="data:image/png;base64,${figure.bytes.toString('base64')}" width="${figure.width}" height="${figure.height}" alt="${esc(figure.alt)}"><figcaption>${esc(figure.caption)}${figure.credit.length ? `<br>${esc(figure.credit.join(' · '))}` : ''}</figcaption></figure>` : '';
    const evidence = slide.result ? `<p class="source">Evidence ${esc(slide.result.evidenceId)} · ${esc(slide.result.locator)}</p>` : '';
    return `<section id="s-${esc(slide.id)}" aria-labelledby="h-${esc(slide.id)}"><p class="number">${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}</p><h2 id="h-${esc(slide.id)}">${esc(slide.title)}</h2><p>${esc(slide.statement)}</p>${image}${evidence}</section>`;
  }).join('\n');
  return Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(title)}</title>
<style>
:root{color-scheme:light;--paper:#fff;--ink:#172633;--edge:#cad5dd;--background:#edf2f4;--accent:#13566b}
*{box-sizing:border-box}body{margin:0;background:var(--background);color:var(--ink);font:clamp(18px,2vw,25px)/1.4 system-ui,sans-serif}
header,main{max-width:960px;margin:0 auto;padding:16px}h1{font-size:clamp(25px,4vw,40px);margin:0 0 8px}ol{display:flex;flex-wrap:wrap;gap:6px 26px;margin:0;padding-left:22px;font-size:16px}a{color:var(--accent)}a:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
section{background:var(--paper);border:1px solid var(--edge);border-radius:10px;margin:0 0 20px;padding:clamp(22px,4vw,50px);min-height:320px;overflow-wrap:anywhere}h2{font-size:clamp(28px,5vw,54px);line-height:1.1;margin:0 0 16px}.number,.source,figcaption{font-size:0.7em}.number{color:var(--accent);font-weight:700;margin:0 0 12px}figure{margin:16px 0 0}img{display:block;max-width:100%;height:auto;max-height:200px;object-fit:contain;object-position:left}figcaption{margin-top:6px}.source{padding-top:8px;border-top:1px solid var(--edge)}
@page{size:A4 landscape;margin:12mm}@media print{body{background:white;font-size:17pt}header{display:none}main{max-width:none;padding:0}section{min-height:0;border:0;margin:0;padding:8mm;break-after:page;break-inside:avoid}section:last-child{break-after:auto}h2{font-size:30pt}img{max-height:65mm}}
</style></head><body><header><h1>${esc(title)}</h1><nav aria-label="Slides"><ol>${navigation}</ol></nav></header><main>${sections}</main></body></html>\n`, 'utf8');
}

function prepare(root, outlineName, notesName) {
  const outlineBytes = snapshot(join(root, outlineName), 128 * KiB);
  const notesBytes = snapshot(join(root, notesName), 128 * KiB);
  const outline = json(outlineBytes);
  const notesDoc = json(notesBytes);
  requireThat(shape(outline, ['schemaVersion', 'kind', 'title', 'useRevision', 'claimWorklist', 'claimReceipt', 'heldEvidence', 'figure', 'slides']) &&
    outline.schemaVersion === 1 && outline.kind === 'reviewed-research-deck' && text(outline.title, 160) && text(outline.useRevision, 128) &&
    Array.isArray(outline.slides) && outline.slides.length >= 2 && outline.slides.length <= 24, 'Invalid reviewed deck outline.');
  const ids = new Set();
  const slides = [];
  let results = 0;
  for (const slide of outline.slides) {
    const result = slide?.kind === 'result';
    requireThat(shape(slide, ['id', 'kind', 'title', 'statement', ...(result ? ['claimId', 'evidenceId'] : [])]) && id(slide.id) &&
      !ids.has(slide.id) && ['orientation', 'result', 'takeaway'].includes(slide.kind) && text(slide.title, 140) && text(slide.statement, 900) &&
      (!result || (id(slide.claimId) && id(slide.evidenceId))), 'Invalid or duplicate slide.');
    ids.add(slide.id);
    if (result) requireThat(++results === 1, 'This slice supports one reviewed result slide.');
    slides.push({ id: slide.id, kind: slide.kind, title: slide.title, statement: slide.statement,
      result: result ? resultFor(root, outline, slide) : null });
  }
  requireThat(results === 1, 'The deck needs one reviewed result slide.');
  const figure = figureFor(root, outline.figure, outline.useRevision);
  // This public renderer receives only the projection above; it never sees notesDoc.
  const html = render(outline.title, slides, figure);
  requireThat(shape(notesDoc, ['schemaVersion', 'kind', 'notes']) && notesDoc.schemaVersion === 1 && notesDoc.kind === 'research-deck-notes' &&
    Array.isArray(notesDoc.notes) && notesDoc.notes.length === ids.size, 'Expected one private note entry per slide.');
  const notes = new Map();
  for (const entry of notesDoc.notes) {
    requireThat(shape(entry, ['slideId', 'text']) && ids.has(entry.slideId) && !notes.has(entry.slideId) && text(entry.text, 2000, true),
      'Invalid or duplicate private note entry.');
    notes.set(entry.slideId, entry.text);
  }
  const privateNotes = encode({ schemaVersion: 1, kind: 'research-deck-notes', notes: slides.map(({ id }) => ({ slideId: id, text: notes.get(id) })) });
  const artifacts = [html, privateNotes];
  const receipt = { schemaVersion: 1, kind: 'research-deck-build-receipt', outlineSha256: sha(outlineBytes), notesInputSha256: sha(notesBytes),
    claimWorklistSha256: outline.claimWorklist.sha256, claimReceiptSha256: outline.claimReceipt.sha256, useRevision: outline.useRevision,
    slideOrder: slides.map(({ id }) => id), results: slides.filter(slide => slide.result).map(slide => ({ slideId: slide.id, ...slide.result })),
    figure: figure ? { id: figure.id, sha256: figure.sha256, rightsReceiptSha256: outline.figure.rightsReceipt.sha256 } : null,
    artifacts: artifacts.map((bytes, i) => ({ path: layout[i], sha256: sha(bytes), bytes: bytes.length })),
    limits: 'Local assembly and byte replay only. Does not verify scientific support, reviewer authority, render quality, or publication rights.' };
  return { artifacts: [...artifacts, encode(receipt)], receipt };
}

function exactDirectory(dir, expectedFiles, directories = false) {
  requireThat(lstatSync(dir).isDirectory(), 'Expected an ordinary output directory.');
  const entries = readdirSync(dir, { withFileTypes: true });
  requireThat(entries.length === expectedFiles.length && entries.every(entry => expectedFiles.includes(entry.name) &&
    (directories ? entry.isDirectory() : entry.isFile())), 'Output inventory differs from the completed deck kit.');
}

try {
  const [mode, workspace, outline, notes, output, ...extra] = process.argv.slice(2);
  requireThat(['build', 'verify'].includes(mode) && workspace && [outline, notes, output].every(base) && !extra.length,
    'Usage: deck.mjs build|verify WORKSPACE OUTLINE NOTES OUTPUT-DIRECTORY (use local basenames)');
  const root = realpathSync(workspace);
  requireThat(lstatSync(root).isDirectory(), 'Expected a local workspace directory.');
  const { artifacts, receipt } = prepare(root, outline, notes);
  const destination = join(root, output);
  if (mode === 'build') {
    mkdirSync(destination);
    for (const part of ['public', 'private']) mkdirSync(join(destination, part));
    for (const [i, name] of layout.entries()) writeFileSync(join(destination, name), artifacts[i], { flag: 'wx' });
  } else {
    exactDirectory(destination, ['public', 'private'], true);
    exactDirectory(join(destination, 'public'), ['deck.html']);
    exactDirectory(join(destination, 'private'), ['speaker-notes.json', 'build-receipt.json']);
    for (const [i, name] of layout.entries()) {
      requireThat(snapshot(join(destination, name), artifacts[i].length).equals(artifacts[i]), `Deck replay differs: ${name}.`);
    }
  }
  console.log(JSON.stringify({ schemaVersion: 1, status: mode === 'build' ? 'built-not-visually-reviewed' : 'bytes-reproduced',
    exportSha256: receipt.artifacts[0].sha256, slideOrder: receipt.slideOrder,
    limits: 'Only public/deck.html is the viewing file; keep the private directory local. No rendering, approval, or publication is inferred.' }, null, 2));
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'Output already exists; choose a new directory.' : error.code ? 'Could not read or write the local deck kit.' : error.message);
  process.exitCode = 1;
}

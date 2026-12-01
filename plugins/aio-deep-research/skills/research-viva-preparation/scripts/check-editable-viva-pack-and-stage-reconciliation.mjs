import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../assets/editable-viva-pack-and-stage-reconciliation.md', import.meta.url);
const sha = text => createHash('sha256').update(text).digest('hex');
const pin = value => sha(JSON.stringify(value));
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const boundedText = (s, max) => typeof s === 'string' && /^[ -~]+$/.test(s) && s === s.trim() && s.length <= max;
const seconds = s => Number.isSafeInteger(s) && s > 0 && s <= 1800;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

export function readExample() {
  const md = readFileSync(fixture, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...md.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 1, 'Expected one fictional packet');
  const { slides, budgetSeconds, figures, ...paper } = JSON.parse(blocks[0][1]);
  const assets = new Map(figures.map(({ id, assetText }) => [id, assetText]));
  const source = { ...paper, figures: figures.map(({ assetText, ...row }) => ({ ...row, sha256: sha(assetText) })) };
  return { source, assets, plan: { budgetSeconds, slides } };
}

function document(title, body) {
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>body{font:1.1rem/1.55 system-ui,sans-serif;max-width:58rem;margin:auto;padding:1rem;overflow-wrap:anywhere}section{border-block-start:1px solid;padding-block:1rem}figure{margin-inline:0}nav a{margin-inline-end:1rem}details{margin-block:.5rem}</style></head><body>\n<h1>${title}</h1>\n<p>Fictional example. Presentation readiness has not been verified.</p>\n${body}\n</body></html>\n`;
}

function slideHtml(row, handout) {
  const { id, title, claim, figure, stages } = row;
  const result = `${escape(claim.text)}${claim.interval === null ? '' : ` ${escape(claim.unit)}; interval: ${escape(claim.interval)} ${escape(claim.unit)}.`}`;
  const fig = !figure ? '' : `\n<figure><p>${escape(figure.assetText)}</p><figcaption>${escape(figure.caption.text)} (${figure.id}/${figure.revision}; p. ${figure.caption.page}, ${figure.caption.id})</figcaption></figure>`;
  const stage = s => `Stage ${s.number}: ${escape(s.text)}`;
  const staged = !stages.length ? '' : handout ? `\n<p>${stage(stages.at(-1))}</p>` : `\n${stages.map(s => `<details><summary>Stage ${s.number}</summary><p>${escape(s.text)}</p></details>`).join('\n')}`;
  return `<section id="${id}"><h3>${id} — ${escape(title)}</h3><p>${result}</p><p>Source: ${escape(row.sourceRevision)}, p. ${claim.page}, ${escape(claim.locator)}.</p>${fig}${staged}</section>`;
}

function output(rows, handout) {
  const route = track => rows.filter(row => row.track === track).map(row => slideHtml(row, handout)).join('\n');
  const nav = `<nav aria-label="Slide index">${rows.map(row => `<a href="#${row.id}">${row.id}</a>`).join(' ')}</nav>`;
  return document(handout ? 'Viva handout' : 'Viva slide deck', `${nav}\n<main>\n<h2>Main route</h2>\n${route('main')}\n<h2>Backup: Q and A only</h2>\n${route('backup')}\n</main>`);
}

// Fixture-only generator. Plan edits are in memory or in the checkout example, not CLI paths.
export function buildPack({ source, assets, plan }) {
  requireThat(seconds(plan.budgetSeconds) && Array.isArray(plan.slides) && plan.slides.length > 0 && plan.slides.length <= 12, 'Invalid slide budget or count');
  const findings = [], rows = [], ids = new Set(), usedFigures = new Set();
  const claims = new Map(source.claims.map(r => [r.id, r]));
  const figures = new Map(source.figures.map(r => [r.id, r]));
  const captions = new Map(source.captions.map(r => [r.id, r]));
  let plannedSeconds = 0;
  let backupStarted = false;
  for (const s of plan.slides) {
    requireThat(s && /^[SB]0[1-9]$/.test(s.id) && !ids.has(s.id) && boundedText(s.title, 72), 'Invalid or duplicate slide ID or title');
    requireThat((s.track === 'main' && s.id.startsWith('S') && !backupStarted && seconds(s.seconds)) ||
      (s.track === 'backup' && s.id.startsWith('B') && s.seconds === null), 'Invalid main/backup order or timing');
    ids.add(s.id);
    if (s.track === 'main') plannedSeconds += s.seconds;
    else backupStarted = true;
    const errors = [];
    const claim = claims.get(s.claim);
    if (claim?.status !== 'reviewed' || !source.pages.includes(claim.page)) errors.push('claim-not-in-reviewed-register');
    else {
      if ((s.interval ?? null) !== claim.interval) errors.push('result-interval-mismatch');
      if ((s.unit ?? null) !== claim.unit) errors.push('result-unit-mismatch');
    }
    let figure = null;
    if (s.figure) {
      const approved = figures.get(s.figure.id);
      const caption = approved && captions.get(approved.caption);
      const assetText = approved && assets.get(approved.id);
      if (!approved || !caption || caption.figure !== approved.id || !source.pages.includes(caption.page)) errors.push('orphan-figure');
      else if (approved.revision !== s.figure.revision) errors.push('figure-revision-mismatch');
      else if (typeof assetText !== 'string') errors.push('asset-missing');
      else if (sha(assetText) !== approved.sha256) errors.push('asset-bytes-mismatch');
      else figure = { ...approved, caption, assetText };
    }
    let stages = [];
    if (s.stages !== undefined) {
      if (!figure || !Array.isArray(s.stages) || s.stages.length !== 3 || !s.stages.every(stage => boundedText(stage, 100))) errors.push('invalid-stage-map');
      else stages = s.stages.map((text, i) => ({ number: i + 1, text, caption: figure.caption.id }));
    }
    if (errors.length) {
      findings.push(...errors.map(code => ({ slide: s.id, code })));
      continue; // Never emit a slide with invalid evidence or an unavailable asset.
    }
    if (figure) usedFigures.add(figure.id);
    rows.push({ id: s.id, track: s.track, seconds: s.seconds, title: s.title, claim, figure, stages, sourceRevision: source.revision });
  }
  requireThat(plan.slides.some(s => s.track === 'main') && backupStarted, 'Expected separate main and backup routes');
  if (plannedSeconds > plan.budgetSeconds) findings.push({ code: 'time-budget-exceeded' });
  const deck = output(rows, false), handout = output(rows, true);
  const noteRows = [];
  const slides = rows.map(row => {
    const { id, track, claim, figure, stages } = row;
    const sourceSha256 = pin({ revision: source.revision, claim, caption: figure?.caption ?? null, figureSha256: figure?.sha256 ?? null });
    const note = { id, sourceSha256, cue: claim.text, seconds: row.seconds };
    noteRows.push(note);
    return { id, track, page: claim.page, locator: claim.locator, sourceRevision: source.revision, sourceSha256,
      label: claim.text, interval: claim.interval, unit: claim.unit,
      figure: figure ? { id: figure.id, revision: figure.revision, sha256: figure.sha256, caption: figure.caption.id, page: figure.caption.page } : null,
      noteSha256: pin(note),
      slideSha256: pin(row), stages: stages.map(({ number, caption }) => ({ number, caption })), handoutStage: stages.at(-1)?.number ?? null };
  });
  const notes = `${JSON.stringify({ schemaVersion: 1, notes: noteRows }, null, 2)}\n`;
  return { deck, handout, notes, receipt: { schemaVersion: 1, preflight: findings.length ? 'blocked' : 'local-output-built', readiness: 'held',
    sourceSha256: pin(source), planSha256: pin(plan), deckSha256: sha(deck), handoutSha256: sha(handout), notesSha256: sha(notes),
    budgetSeconds: plan.budgetSeconds, plannedSeconds, slides, unusedFigures: [...figures.keys()].filter(id => !usedFigures.has(id)), findings,
    unobserved: ['preview-render', 'layout-clipping', 'keyboard-and-narrow-layout', 'pdf-and-pptx-round-trip', 'human-review-and-authorization'] } };
}

// Compare a prior/supplied receipt and candidate bytes to a fresh build; never clears visual review.
export function reconcile(current, previous, candidate) {
  const findings = [];
  const expect = current.receipt;
  if (previous.sourceSha256 !== expect.sourceSha256 || previous.planSha256 !== expect.planSha256) findings.push('stale-receipt');
  if (sha(candidate.deck) !== expect.deckSha256 || previous.deckSha256 !== expect.deckSha256) findings.push('deck-bytes-mismatch');
  if (sha(candidate.handout) !== expect.handoutSha256 || previous.handoutSha256 !== expect.handoutSha256) findings.push('handout-bytes-mismatch');
  if (sha(candidate.notes) !== expect.notesSha256 || previous.notesSha256 !== expect.notesSha256) findings.push('notes-bytes-mismatch');
  if (pin(previous.slides.map(s => s.id)) !== pin(expect.slides.map(s => s.id))) findings.push('slide-order-or-census-mismatch');
  for (const slide of expect.slides) {
    const old = previous.slides.find(row => row.id === slide.id);
    if (!old) continue;
    if (old.sourceRevision !== slide.sourceRevision || old.sourceSha256 !== slide.sourceSha256) findings.push(`${slide.id}:stale-source`);
    if (old.noteSha256 !== slide.noteSha256) findings.push(`${slide.id}:stale-notes`);
    if (old.label !== slide.label || old.interval !== slide.interval || old.unit !== slide.unit) findings.push(`${slide.id}:result-export-mismatch`);
    if (old.handoutStage !== slide.handoutStage || pin(old.stages ?? null) !== pin(slide.stages)) findings.push(`${slide.id}:stage-export-mismatch`);
    if (old.slideSha256 !== slide.slideSha256) findings.push(`${slide.id}:stale-slide`);
  }
  return { readiness: 'held', findings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const mode = process.argv[2] ?? 'receipt';
    requireThat(process.argv.length <= 3 && ['receipt', 'deck', 'handout', 'notes'].includes(mode), 'Use receipt, deck, handout, or notes for the fixed local example');
    const pack = buildPack(readExample());
    if (mode === 'receipt') process.stdout.write(`${JSON.stringify(pack.receipt, null, 2)}\n`);
    else if (pack.receipt.preflight !== 'blocked') process.stdout.write(pack[mode]);
    else process.stderr.write('Preflight blocked; inspect the local receipt.\n');
    if (pack.receipt.preflight === 'blocked') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

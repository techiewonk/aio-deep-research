import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const asset = new URL('../assets/native-viva-slide-rendering-and-missing-assets.md', import.meta.url);
export const fixtureSha256 = '40916b96bd142823c2439b04ff03f62cc5316ea8b78cd54994b37b286e737899';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const goodAsset = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
export const missingAsset = 'intentionally-absent.gif';

export function loadFixture() {
  const doc = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
  const bytes = /^```json\n([\s\S]*?)\n```$/m.exec(doc)?.[1];
  if (typeof bytes !== 'string' || sha256(bytes) !== fixtureSha256) throw new Error('Bundled toy paper and manifest do not match the exact fixture pin');
  return JSON.parse(bytes);
}

const sourcePolicy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: file:";
const htmlText = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function editableHtml(variant) {
  if (!['five', 'held', 'pack', 'missing'].includes(variant)) throw new Error('Unknown bundled HTML variant');
  const { paper, slides } = loadFixture();
  const route = variant === 'five' ? [slides[0], slides[1], slides[2], slides[2], slides[4]] : slides;
  const cards = route.map(({ id, title, locator, seconds, note }) => {
    const clip = id === 'S3' && (variant === 'held' || variant === 'five');
    const noteRevision = id === 'S3' && variant === 'held' ? 'paper-r1' : paper.revision;
    return `<section data-slide="${htmlText(id)}" data-revision="${htmlText(paper.revision)}" data-track="${seconds === null ? 'backup' : 'main'}">
<h2>${htmlText(id)}: ${htmlText(title)}</h2>
<p class="locator">${htmlText(locator)}</p>
<aside data-note-revision="${htmlText(noteRevision)}">${htmlText(note)}</aside>
${id === 'S3' ? `<p class="label${clip ? ' narrow' : ''}">Measured difference on the empty boxes</p>
<img width="12" height="12" alt="Toy evidence marker" src="${variant === 'missing' ? missingAsset : goodAsset}">` : `<p class="summary">${htmlText(paper.sections[id])}</p>`}
</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${sourcePolicy}">
<title>Local viva preview</title>
<style>
* { box-sizing: border-box; } body { margin: 0; color: #111; background: white; font: 16px Arial, sans-serif; }
main { display: grid; grid-template-columns: repeat(2, 430px); gap: 12px; padding: 12px; }
section { height: 190px; padding: 12px; border: 1px solid #444; }
.label { white-space: nowrap; overflow: hidden; width: 360px; } .narrow { width: 82px; }
</style></head><body><main>${cards}</main></body></html>\n`;
}

// Values are exclusively from the exact-pinned fixture, not from callers or the environment.
export function editableTex() {
  const { paper, slides } = loadFixture();
  const heldEffectRevision = 'figure-r1';
  const frames = slides.map(({ id, title, locator, seconds }) => [
    String.raw`{\Large Slide ${id}: ${title}\par}\medskip`,
    seconds === null ? String.raw`Backup only\par` : String.raw`Talk slot: ${seconds} seconds\par`,
    String.raw`Evidence: ${locator}\par`,
    String.raw`Paper rev: ${paper.revision}\par\bigskip`,
    ...(paper.sections[id] ? [String.raw`${paper.sections[id]}\par`] : []),
    ...(id === 'S3' ? [
      String.raw`\typeout{BEGIN EFFECT S3}`,
      String.raw`\fbox{\shortstack[l]{Figure rev: ${heldEffectRevision}\\\mbox{Paper guide: ${paper.effect}}\\\mbox{${paper.comparison}}}}\par\bigskip`,
      String.raw`\noindent\mbox{Caption: measured difference\quad\rule{340bp}{2bp}\quad CAPTIONTAIL}\par`,
      String.raw`\typeout{END EFFECT S3}`,
    ] : id === 'S2' ? [
      String.raw`Setup scale: ${paper.unit}\par\bigskip`,
      String.raw`\noindent\mbox{Caption: setup control\quad\rule{60bp}{2bp}\quad CAPTIONTAIL}\par`,
    ] : []),
  ].join('\n'));
  const notes = slides.filter(slide => slide.seconds !== null).map(({ id, note, locator, seconds }) => [
    String.raw`{\Large Notes ${id}\par}\medskip`,
    String.raw`Cue: ${note}\par`,
    String.raw`Talk slot: ${seconds} seconds\par`,
    String.raw`Evidence: ${id === 'S3' ? 'NONE' : locator}\par`,
  ].join('\n'));
  return String.raw`\documentclass{article}
\pdfpagewidth=400bp
\pdfpageheight=225bp
\setlength{\oddsidemargin}{-42bp}
\setlength{\topmargin}{-48bp}
\setlength{\headheight}{0pt}
\setlength{\headsep}{0pt}
\setlength{\textwidth}{340bp}
\setlength{\textheight}{179bp}
\setlength{\parindent}{0pt}
\pagestyle{empty}
\begin{document}
${[...frames, ...notes].join('\n\\newpage\n')}
\end{document}
`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const format = process.argv[2];
  if (process.argv.length === 3 && ['html', 'tex'].includes(format)) {
    process.stdout.write(format === 'html' ? editableHtml('pack') : editableTex());
  } else {
    process.stderr.write('Select html or tex to emit the bundled editable deck.\n');
    process.exitCode = 1;
  }
}

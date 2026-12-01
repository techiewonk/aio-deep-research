import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = new TextDecoder('utf-8', { fatal: true });

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

// This is the explicit classic-xref profile of the generated acceptance PDF,
// not a fallback parser for arbitrary PDFs or a way to infer an outline from headings.
function outlineItem(pdf) {
  requireThat(Buffer.isBuffer(pdf) && pdf.length <= 64 * 1024, 'Expected a bounded fixture PDF');
  const source = pdf.toString('latin1');
  const end = /\nstartxref\n(\d+)\n%%EOF\n$/u.exec(source);
  const offset = Number(end?.[1]);
  requireThat(source.startsWith('%PDF-1.4\n') && end && offset < end.index, 'Unsupported fixture PDF trailer');
  const table = /^xref\n0 (\d+)\n0000000000 65535 f \n((?:\d{10} 00000 n \n)+)trailer\n<< \/Size (\d+) \/Root (\d+) 0 R >>$/u
    .exec(source.slice(offset, end.index));
  requireThat(table, 'Unsupported fixture PDF xref');
  const slots = table[2].trimEnd().split('\n').map(row => Number(row.slice(0, 10)));
  requireThat(+table[1] === slots.length + 1 && table[1] === table[3] &&
    slots.every((start, i) => start >= 9 && start < (slots[i + 1] ?? offset)), 'Invalid fixture PDF xref offsets');
  function dictionary(id, pattern) {
    const begin = slots[id - 1];
    requireThat(begin !== undefined, 'Unresolved fixture PDF object');
    const prefix = `${id} 0 obj\n`;
    const body = source.slice(begin, slots[id] ?? offset);
    requireThat(body.startsWith(prefix) && body.endsWith('\nendobj\n'), 'Bad fixture PDF object');
    const match = pattern.exec(body.slice(prefix.length, -8));
    requireThat(match, 'Unsupported outline object in fixture PDF');
    return match;
  }
  const [, root] = dictionary(+table[4], /^<< \/Type \/Catalog \/Pages \d+ 0 R \/Outlines (\d+) 0 R \/Names \d+ 0 R >>$/u);
  const [, item] = dictionary(+root, /^<< \/Type \/Outlines \/First (\d+) 0 R \/Last \1 0 R \/Count 1 >>$/u);
  const [, title, parent, name] = dictionary(+item, /^<< \/Title \(([A-Za-z ]+)\) \/Parent (\d+) 0 R \/Dest \(([a-z-]+)\) >>$/u);
  requireThat(parent === root, 'Outline item has the wrong parent');
  return { title, name };
}

function destinationPage(stdout, name, pageCount) {
  const [header, ...lines] = utf8.decode(stdout).trim().split(/\r?\n/u);
  requireThat(/^Page\s+Destination\s+Name$/u.test(header), 'Expected the pdfinfo destination table');
  const matches = lines.map(line => /^\s*(\d+)\s+\[\s*Fit\b[^\]]*\]\s+"([a-z-]+)"\s*$/u.exec(line));
  requireThat(matches.every(Boolean), 'Unexpected fixture destination row');
  const rows = matches.filter(row => row[2] === name);
  const page = Number(rows[0]?.[1]);
  requireThat(rows.length === 1 && Number.isSafeInteger(page) && page >= 1 && page <= pageCount,
    'Outline destination did not resolve to one physical page');
  return page;
}

const number = '[0-9]+(?:\\.[0-9]+)?';
const pagePattern = new RegExp(`<page width="(${number})" height="(${number})">([\\s\\S]*?)</page>`, 'gu');
const wordPattern = new RegExp(`<word xMin="(${number})" yMin="(${number})" xMax="(${number})" yMax="(${number})">([^<]+)</word>`, 'gu');

function searchPage(stdout, phrase) {
  const pages = [...utf8.decode(stdout).matchAll(pagePattern)];
  requireThat(pages.length === 1, 'Expected one native bounding-box page');
  const [, w, h, body] = pages[0];
  const width = Number(w), height = Number(h);
  const hits = [];
  let wordCount = 0;
  for (const [, line] of body.matchAll(/<line\b[^>]*>([\s\S]*?)<\/line>/gu)) {
    const words = [...line.matchAll(wordPattern)].map(([, x0, y0, x1, y1, text]) => {
      const box = [x0, y0, x1, y1].map(Number);
      requireThat(box[0] < box[2] && box[1] < box[3] && box[2] <= width && box[3] <= height, 'Word outside the fixture page');
      return { text, box };
    });
    requireThat(words.length && words.length === (line.match(/<word\b/gu) ?? []).length, 'Unsupported native word geometry');
    wordCount += words.length;
    for (let i = 0; i + phrase.length <= words.length; i++) {
      const span = words.slice(i, i + phrase.length);
      if (!span.every(({ text }, j) => text === phrase[j])) continue;
      if (span.slice(1).some(({ box }, j) => box[0] - span[j].box[2] > 12)) continue;
      const xs = span.flatMap(({ box }) => [box[0], box[2]]);
      const ys = span.flatMap(({ box }) => [box[1], box[3]]);
      const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const region = bbox[2] < width / 2 ? 'left-column' : bbox[0] > width / 2 ? 'right-column' : 'cross-column';
      hits.push({ region, bbox });
    }
  }
  requireThat(wordCount === (body.match(/<word\b/gu) ?? []).length && wordCount > 0, 'Native text page lacked supported geometry');
  return hits.sort((a, b) => a.bbox[1] - b.bbox[1] || a.bbox[0] - b.bbox[0]);
}

export function checkPdfOutlineIndex({ pdf, inventory, destinations, layoutByPage, phrase, reviewPanel }) {
  const sourceSha256 = sha(pdf);
  const { pageCount, pages } = inventory;
  const terms = phrase.split(' ');
  requireThat(terms.every(term => /^[a-z]+$/u.test(term)), 'Expected a fixed lowercase ASCII query');
  requireThat(inventory.sourceSha256 === sourceSha256 && pageCount === pages.length, 'Inventory does not match the PDF');
  const { title, name } = outlineItem(pdf);
  const page = destinationPage(destinations, name, pageCount);
  const anchor = n => `#page=${n}`;
  const hits = [];
  const coverage = pages.map((row, i) => {
    requireThat(row.page === i + 1 && sha(row.text) === row.textSha256, 'Mismatched native page inventory');
    const page = row.page;
    const locator = { page, href: anchor(page) };
    if (row.status === 'no-text-extracted') {
      requireThat(!row.text.trim() && !layoutByPage.has(page), 'Conflicting page coverage');
      const review = reviewPanel.page === page ? reviewPanel : { page };
      return { ...locator, status: 'unsearched', count: null, reason: 'no native text extracted',
        review: { ...review, action: 'Review this region locally; no OCR or visual review was run.' } };
    }
    requireThat(row.status === 'native-text' && row.text.trim() && layoutByPage.has(page), 'Missing native page geometry');
    const found = searchPage(layoutByPage.get(page), terms);
    hits.push(...found.map(hit => ({ ...locator, ...hit })));
    return { ...locator, status: 'searched', count: found.length };
  });
  requireThat(coverage[reviewPanel.page - 1]?.status === 'unsearched', 'Fixture panel is not on an unsearched page');
  return { sourceSha256, outline: { title, destination: name, page, href: anchor(page) }, hits, searchableCount: hits.length, coverage };
}

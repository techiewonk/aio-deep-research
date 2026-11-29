import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const LIMIT = 1024 * 1024;
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const lines = text => text.split(/\r?\n/);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
const memberName = name => typeof name === 'string' && name.length <= 100 &&
  name.split('/').every(part => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part));
function need(condition, message) { if (!condition) throw new Error(message); }
function bounded(rows, max = 64) { need(Array.isArray(rows) && rows.length <= max, 'Too many or invalid records'); return rows; }
function unique(map, key, value) { need(!map.has(key), `Duplicate identity: ${key}`); map.set(key, value); }
function pinned(bytes, sha256) {
  need(Buffer.isBuffer(bytes) && bytes.length <= LIMIT && digest(bytes) === sha256, 'Invalid or mismatched snapshot');
}

// Read only the regular-file subset of uncompressed ustar, in memory; no member is unpacked to disk.
function tarMembers(bytes) {
  const members = new Map();
  const field = (block, start, length) => block.toString('latin1', start, start + length);
  const octal = value => {
    need(/^ *[0-7]+[\0 ]+$/.test(value), 'Invalid tar number');
    return Number.parseInt(value, 8);
  };
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const h = bytes.subarray(offset, offset + 512);
    if (h.every(byte => byte === 0)) {
      need(bytes.length - offset >= 1024 && bytes.length % 512 === 0 &&
        bytes.subarray(offset).every(byte => byte === 0), 'Invalid archive terminator');
      return members;
    }
    need(members.size < 64 && field(h, 257, 8) === 'ustar\0' + '00' &&
      (h[156] === 48 || h[156] === 0) && h.subarray(345, 500).every(byte => byte === 0), 'Unsupported tar member');
    const sum = h.reduce((acc, byte, index) => acc + (index >= 148 && index < 156 ? 32 : byte), 0);
    need(sum === octal(field(h, 148, 8)), 'Invalid tar checksum');
    const rawName = field(h, 0, 100);
    const name = rawName.replace(/\0+$/, '');
    need(memberName(name), 'Invalid archive member name');
    const size = octal(field(h, 124, 12));
    const start = offset + 512;
    const end = start + Math.ceil(size / 512) * 512;
    need(end <= bytes.length && bytes.subarray(start + size, end).every(byte => byte === 0), 'Invalid archive member length or padding');
    unique(members, name, bytes.subarray(start, start + size));
    offset = end;
  }
  throw new Error('Missing archive terminator');
}

export function inventoryTex({ bytes, sha256, version, root }) {
  need(id(version), 'Expected a version identifier');
  pinned(bytes, sha256);
  const members = tarMembers(bytes);
  const files = [...members].map(([member, content]) => ({ member, sha256: digest(content) }));
  const tex = new Map();
  for (const [member, content] of members) {
    if (!/\.(tex|bib)$/.test(member)) continue;
    tex.set(member, lines(decode(content)).map(line => line.split(/(?<!\\)%/, 1)[0]));
  }
  const roots = [...tex].filter(([name, body]) => name.endsWith('.tex') &&
    body.some(line => /^\s*\\documentclass(?:\[[^\]]*\])?\{[^{}]+\}/.test(line)) &&
    body.some(line => /^\s*\\begin\{document\}/.test(line))).map(([name]) => name);
  const base = { version, sha256, files, roots };
  if (root == null) return { ...base, status: roots.length > 1 ? 'ambiguous-root' : 'selection-required' };
  need(roots.includes(root), 'Selected root is not a candidate');
  const seen = new Set(), findings = [], missing = [];
  function visit(member) {
    if (seen.has(member)) return;
    seen.add(member);
    tex.get(member).forEach((content, i) => {
      const line = i + 1;
      const include = /^\s*\\(input|include|bibliography)\{([^{}]+)\}\s*$/.exec(content);
      if (include) {
        const extension = include[1] === 'bibliography' ? '.bib' : '.tex';
        const target = include[2].endsWith(extension) ? include[2] : include[2] + extension;
        if (memberName(target) && tex.has(target)) visit(target);
        else missing.push({ member, line, target });
      } else if (/^\s*\\(?:input|include|bibliography)\b/.test(content)) {
        missing.push({ member, line, target: null });
      }
      const caption = /^\s*\\caption\{([^{}]*)\}/.exec(content);
      const key = /^\s*@\w+\{([\w:.-]+),/.exec(content);
      const match = member.endsWith('.bib') ? (key && ['bibliography-key', key[1]])
        : /^\s*\\begin\{equation\*?\}/.test(content) ? ['equation', null] : caption && ['caption', caption[1]];
      if (match) findings.push({ kind: match[0], value: match[1], member, line });
    });
  }
  visit(root);
  return { ...base, root, status: missing.length ? 'incomplete' : 'inventory-only', findings, missing };
}

function heldText(source) {
  need(id(source?.sourceId) && id(source.version) && typeof source.text === 'string', 'Invalid held text');
  const bytes = Buffer.from(source.text);
  pinned(bytes, source.sha256);
  need(decode(bytes) === source.text, 'Held text must round-trip as UTF-8');
  return lines(source.text);
}
function exactLine(source, body, locator) {
  if (!Number.isSafeInteger(locator?.line) || locator.line < 1 || typeof locator.quote !== 'string' ||
      !locator.quote.trim() || body[locator.line - 1] !== locator.quote) return null;
  return { sourceId: source.sourceId, version: source.version, sha256: source.sha256,
    line: locator.line, quote: locator.quote };
}

export function readingLedger(papers) {
  const keys = new Set();
  return bounded(papers, 16).map(({ source, availability, fields }) => {
    const body = heldText(source);
    need(!keys.has(source.sourceId) && ['full-text', 'abstract-only'].includes(availability), 'Invalid or duplicate paper');
    keys.add(source.sourceId);
    return { sourceId: source.sourceId, version: source.version, sha256: source.sha256, availability,
      fields: Object.fromEntries(['theme', 'method', 'conclusion', 'assumptions'].map(field => {
        const locator = availability === 'abstract-only' && field === 'assumptions' ? null : exactLine(source, body, fields?.[field]);
        return [field, locator ? { status: 'located', locator } : { status: 'pending' }];
      })) };
  });
}

// This fixture handles a narrow explicit polarity check, not translation quality or approval.
export function bilingualHandoff(source, note) {
  const original = exactLine(source, heldText(source), note.locator);
  need(original && Number.isSafeInteger(note.physicalPage) && note.physicalPage > 0 && id(note.printedPage) &&
    typeof note.translation === 'string' && note.translation.length <= 4000, 'Invalid bilingual handoff');
  const flag = /\bne\b[^.!?]*\bpas\b/iu.test(original.quote) && !/\b(?:no|not|never)\b|n['’]t/iu.test(note.translation);
  return { original, physicalPage: note.physicalPage, printedPage: note.printedPage, translation: note.translation,
    flags: flag ? ['possible-negation-loss'] : [], translationReview: 'pending', transfer: 'unapproved' };
}

export function patentChart(source, { dependentClaim, elements }) {
  const body = heldText(source);
  const claims = new Map(), exhibits = new Map();
  for (const [i, line] of body.entries()) {
    const claim = /^Claim ([1-9]\d*)(?: from ([1-9]\d*))?: (.+)$/.exec(line);
    const figure = /^Fig ([A-Za-z0-9]+): (.+)$/.exec(line);
    if (claim) unique(claims, claim[1], { from: claim[2], text: claim[3], line: i + 1, quote: line });
    if (figure) unique(exhibits, figure[1], { line: i + 1, quote: line });
  }
  const dependent = claims.get(dependentClaim);
  need(dependent?.from && dependent.from !== dependentClaim, 'Expected a declared dependent claim');
  const parent = claims.get(dependent.from);
  const find = loc => loc ? exactLine(source, body, loc) : null;
  const seen = new Set();
  const rows = bounded(elements, 16).map(element => {
    need(typeof element === 'string' && element.length <= 100 && /^[a-z]+(?: [a-z]+)*$/.test(element) &&
      !seen.has(element), 'Invalid or duplicate element phrase');
    seen.add(element);
    const phrase = new RegExp(`(?:^|[^a-z0-9])(${element})(?=$|[^a-z0-9])`, 'dgi');
    const span = claim => {
      if (!claim) return null;
      const matches = [...claim.text.matchAll(phrase)];
      if (matches.length !== 1) return null;
      const prefix = claim.quote.length - claim.text.length;
      const [start, end] = matches[0].indices[1].map(index => index + prefix);
      return { ...find(claim), start, end };
    };
    const locator = span(parent), dependentLocator = span(dependent);
    return { element, status: locator && dependentLocator ? 'located' : 'unresolved', locator, dependentLocator };
  });
  const figureIds = new Set([...dependent.quote.matchAll(/\[Fig ([A-Za-z0-9]+)\]/g)].map(match => match[1]));
  return { dependentClaim, dependency: find(dependent), parentClaim: dependent.from, parent: find(parent), elements: rows,
    exhibits: [...figureIds].map(figure => ({ figure, locator: find(exhibits.get(figure)) })), legalAssessment: 'not-performed' };
}

// Pinned TSV fixture: node <id> <type> <label>; edge <from-id> <type> <to-id>.
export function snapshotEdges(source, { label, nodeType, allowedEdgeTypes }) {
  const body = heldText(source);
  need(typeof label === 'string' && id(nodeType) && bounded(allowedEdgeTypes, 16).every(id), 'Invalid graph query');
  const allowed = new Set(allowedEdgeTypes);
  const nodes = new Map(), edges = [];
  for (const [i, quote] of bounded(body, 128).entries()) {
    if (i === body.length - 1 && !quote) continue;
    const [kind, first, type, last, ...rest] = quote.split('\t');
    need(!rest.length && id(first) && id(type) && typeof last === 'string' && last.trim(), 'Invalid graph record');
    if (kind === 'node') unique(nodes, first, { id: first, type, label: last });
    else if (kind === 'edge' && id(last)) edges.push({ from: first, type, to: last, line: i + 1, quote });
    else throw new Error('Invalid graph row kind or endpoint');
  }
  need(edges.every(edge => nodes.has(edge.from) && nodes.has(edge.to)), 'Unknown edge endpoint');
  const candidates = [...nodes.values()].filter(node => node.label === label && node.type === nodeType);
  need(candidates.length === 1, 'Expected exactly one typed graph identity');
  const [node] = candidates;
  return { node, edges: edges.filter(edge => edge.from === node.id && allowed.has(edge.type))
    .map(({ from, type, to, ...locator }) => ({ from, type, to, locator: exactLine(source, body, locator) })) };
}

// Markdown-only intake. This interface deliberately makes no claim about PDF pages.
export function markdownIntake(source) {
  heldText(source);
  const { sourceId, version, sha256, text } = source;
  return { schemaVersion: 1, format: 'markdown', source: { sourceId, version, sha256 }, text };
}

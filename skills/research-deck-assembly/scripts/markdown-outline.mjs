import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const limit = 128 * 1024;
const id = value => typeof value === 'string' && value === value.trim() && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value);
const deckText = (value, max) => typeof value === 'string' && value.length <= max && value.isWellFormed() &&
  Boolean(value.trim()) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const basename = value => typeof value === 'string' && value === value.trim() &&
  /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/u.test(value) && !value.endsWith('.') &&
  !/^(?:con|aux|prn|nul|com[0-9]|lpt[0-9])(?:\.|$)/iu.test(value);
const shape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };

function readLocal(path) {
  const before = lstatSync(path);
  requireThat(before.isFile() && before.size > 0 && before.size <= limit, 'Expected a bounded regular input file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const start = fstatSync(fd);
    requireThat(start.isFile() && start.dev === before.dev && start.ino === before.ino && start.size === before.size,
      'Input changed before reading.');
    const buffer = Buffer.alloc(start.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = readSync(fd, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    const end = fstatSync(fd);
    requireThat(length === start.size && end.size === start.size && end.mtimeMs === start.mtimeMs && end.ctimeMs === start.ctimeMs,
      'Input changed while reading.');
    return buffer.subarray(0, length);
  } finally { closeSync(fd); }
}

function utf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error('Expected strict UTF-8 input.'); }
}

function readBaseline(bytes) {
  const source = utf8(bytes);
  let outline;
  try {
    outline = JSON.parse(source, (key, value, context) => {
      // Do not canonicalize a dimension token the downstream builder would reject.
      if ((key === 'width' || key === 'height') && typeof value === 'number' && !/^[1-9]\d*$/u.test(context.source)) {
        throw new Error();
      }
      return value;
    });
  } catch { throw new Error('Invalid reviewed outline JSON.'); }
  // Syntax is already checked. A colon outside strings always follows an object key.
  const scopes = [];
  let previous;
  for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gsu)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '[') scopes.push(null);
    else if (token === '}' || token === ']') scopes.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const scope = scopes.at(-1);
      requireThat(!scope.has(key), 'Duplicate reviewed outline JSON key.');
      scope.add(key);
    }
    requireThat(scopes.length <= 20, 'Reviewed outline JSON nesting exceeds the deck limit.');
    previous = token;
  }
  requireThat(shape(outline, ['schemaVersion', 'kind', 'title', 'useRevision', 'claimWorklist', 'claimReceipt', 'heldEvidence', 'figure', 'slides']) &&
    outline.schemaVersion === 1 && outline.kind === 'reviewed-research-deck' && deckText(outline.title, 160) && deckText(outline.useRevision, 128) &&
    Array.isArray(outline.slides) && outline.slides.length >= 2 && outline.slides.length <= 24,
  'Invalid reviewed outline envelope.');
  return outline;
}

function plain(value, max) {
  return value.length > 0 && value.length <= max && value === value.trim() &&
    /[\p{L}\p{N}]/u.test(value) && !/[^\p{L}\p{M}\p{N} .,;:!?'"’‘“”()–—%+−=-]/u.test(value);
}

function adapt(outline, markdown) {
  const remaining = new Map();
  let results = 0;
  for (const slide of outline.slides) {
    const result = slide?.kind === 'result';
    requireThat(shape(slide, ['id', 'kind', 'title', 'statement', ...(result ? ['claimId', 'evidenceId'] : [])]) &&
      id(slide.id) && !remaining.has(slide.id) && ['orientation', 'result', 'takeaway'].includes(slide.kind) &&
      deckText(slide.title, 140) && deckText(slide.statement, 900) && (!result || (id(slide.claimId) && id(slide.evidenceId))),
    'Invalid or duplicate reviewed slide.');
    if (result) results++;
    remaining.set(slide.id, slide);
  }
  requireThat(results === 1, 'Expected one reviewed result slide.');

  const sections = markdown.replaceAll('\r\n', '\n').replace(/\n$/u, '').split('\n---\n');
  requireThat(sections.length === remaining.size, 'Expected one Markdown section per reviewed slide.');
  const slides = sections.map((section, index) => {
    const lines = section.split('\n');
    const [heading, key, body] = lines;
    requireThat(lines.length === 3 && heading.startsWith('## ') && key.startsWith('ID: ') && body.startsWith('Statement: '),
      `Invalid Markdown slide section ${index + 1}.`);
    const slideId = key.slice(4);
    const original = remaining.get(slideId);
    requireThat(original, `Unknown or duplicate slide ID in section ${index + 1}.`);
    remaining.delete(slideId);
    const title = heading.slice(3);
    const statement = body.slice(11);
    requireThat(plain(title, 140) && plain(statement, 900), `Expected plain title and statement in section ${index + 1}.`);
    requireThat(original.kind !== 'result' || original.statement === statement, 'The reviewed result statement cannot change.');
    return { ...original, title, statement };
  });
  return { ...outline, slides };
}

try {
  const [workspace, baselineName, expectedSha, markdownName, ...extra] = process.argv.slice(2);
  requireThat(workspace && basename(baselineName) && basename(markdownName) && !extra.length &&
    expectedSha?.length === 64 && /^[a-f0-9]+$/u.test(expectedSha),
  'Usage: markdown-outline.mjs WORKSPACE REVIEWED-OUTLINE SHA256 MARKDOWN (use local basenames)');
  const root = realpathSync(workspace);
  requireThat(lstatSync(root).isDirectory(), 'Expected a local workspace directory.');
  const baseline = readLocal(join(root, baselineName));
  requireThat(createHash('sha256').update(baseline).digest('hex') === expectedSha, 'Pinned reviewed outline bytes differ.');
  const candidate = adapt(readBaseline(baseline), utf8(readLocal(join(root, markdownName))));
  const output = `${JSON.stringify(candidate, null, 2)}\n`;
  requireThat(Buffer.byteLength(output) <= limit, 'Candidate outline exceeds the deck limit.');
  process.stdout.write(output);
} catch (error) {
  console.error(error.code ? 'Could not read the local outline inputs.' : error.message);
  process.exitCode = 1;
}

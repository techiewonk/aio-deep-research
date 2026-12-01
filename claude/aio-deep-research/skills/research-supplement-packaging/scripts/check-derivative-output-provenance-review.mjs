import {
  sha, inspectFixturePdf, makeFixturePdf, reconcileReplication, auditToyWorkbook, openToyWorkbook,
} from './supplement-fixture-helpers.mjs';

// Bounded offline fixture formats only. No file discovery, viewers, publication, or external actions.
export { sha };
const pin = (bytes, expected) => {
  if (!(typeof bytes === 'string' || Buffer.isBuffer(bytes)) || Buffer.byteLength(bytes) > 65536 || sha(bytes) !== expected) {
    throw new Error('Mismatched or oversized fixture bytes');
  }
  return bytes;
};
const location = (source, anchor) => `${source}#${anchor}`;

export function deriveImages(inputs, existing = new Map()) {
  const outputs = new Map(existing);
  const receipts = [];
  for (const { id, name, bytes, sha256, width, height } of inputs) {
    if (!/^[a-z0-9_-]+\.ppm$/i.test(name)) throw new Error('Expected a fixture output basename');
    const source = pin(bytes, sha256);
    if ([...outputs.keys()].some(key => key.toLowerCase() === name.toLowerCase())) {
      receipts.push({ id, name, sourceSha256: sha256, status: 'collision' });
      continue;
    }
    const end = source.indexOf('ENDHDR\n') + 7;
    const header = /^P7\nWIDTH ([1-9][0-9]?)\nHEIGHT ([1-9][0-9]?)\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n$/.exec(source.subarray(0, end).toString('ascii'));
    if (!header) throw new Error('Expected a bounded RGBA PAM fixture');
    const [sw, sh] = header.slice(1).map(Number);
    if (source.length !== end + sw * sh * 4 || ![width, height].every(n => Number.isInteger(n) && n >= 1 && n <= 99)) throw new Error('Invalid raster size');
    const rgb = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const offset = end + (Math.floor(y * sh / height) * sw + Math.floor(x * sw / width)) * 4;
      source.copy(rgb, (y * width + x) * 3, offset, offset + 3);
    }
    const derivative = Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), rgb]);
    outputs.set(name, derivative);
    receipts.push({ id, name, status: 'derived', sourceSha256: sha256, outputSha256: sha(derivative),
      inputSize: [sw, sh], outputSize: [width, height], droppedProperties: ['alpha'] });
  }
  return { outputs, receipts };
}

export function compareSnapshots(prior, next, scope) {
  const safe = name => typeof name === 'string' && /^(?:[a-z0-9_~-][a-z0-9._~-]*\/)*[a-z0-9_~-][a-z0-9._~-]*$/i.test(name) &&
    !name.split('/').some(part => part.endsWith('.'));
  if (!safe(scope)) throw new Error('Invalid fixture scope');
  const index = rows => {
    const result = new Map();
    for (const row of rows) {
      if (!safe(row.path) || result.has(row.path.toLowerCase())) throw new Error('Invalid or duplicate snapshot path');
      pin(row.bytes, row.sha256);
      result.set(row.path.toLowerCase(), row);
    }
    return result;
  };
  const before = index(prior), after = index(next);
  const routes = [], excluded = [];
  for (const [key, { path, sha256 }] of after) {
    const format = key.split('.').at(-1);
    const prev = before.get(key);
    const reason = !key.startsWith(`${scope.toLowerCase()}/`) ? 'out-of-scope'
      : key.split('/').some(part => part === 'scratch' || part.startsWith('~')) || /\.(tmp|bak)$/.test(key) ? 'temporary'
      : !['pdf', 'docx', 'xlsx', 'pptx', 'epub'].includes(format) ? 'unsupported-format'
      : prev?.sha256 === sha256 ? 'unchanged' : null;
    if (reason) excluded.push({ path, reason });
    else routes.push({ path, format, change: prev ? 'changed' : 'new', priorSha256: prev?.sha256 ?? null, sha256 });
  }
  for (const [key, { path }] of before) if (!after.has(key)) excluded.push({ path, reason: 'absent-from-current' });
  return { routes, excluded };
}

export function reviewDissemination({ source, draft }) {
  const read = item => JSON.parse(pin(item.text, item.sha256));
  const evidence = read(source), copy = read(draft);
  const findings = [];
  const sentences = copy.text.split('\n');
  const matches = field => evidence.passages.filter(row => row.field === field);
  for (const [field, code] of [['population', 'changed-population'], ['interval', 'missing-or-changed-interval'],
    ['strength', 'changed-claim-strength'], ['limitation', 'missing-or-changed-limitation']]) {
    for (const row of matches(field)) {
      if (!row.locator || !row.passage || !row.value || row.value.includes('\n')) throw new Error('Incomplete source passage binding');
      const entry = copy.claims[field];
      if (entry?.locator !== row.locator || entry?.value !== row.value || sentences[entry.line - 1] !== row.value) {
        findings.push({ code, source: row.locator, passage: row.passage, draft: location(copy.id, field) });
      }
    }
  }
  for (const [i, sentence] of sentences.entries()) {
    if (sentence && !evidence.passages.some(row => row.value === sentence && copy.claims[row.field]?.line === i + 1)) {
      findings.push({ code: 'unreviewed-line', draft: location(copy.id, `line-${i + 1}`) });
    }
  }
  return { status: 'held', sourceSha256: source.sha256, draftSha256: draft.sha256, findings };
}

const span = (item, duration) => Number.isInteger(item.start) && Number.isInteger(item.end) && item.start >= 0 && item.start < item.end && item.end <= duration;
const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export function proposeCut({ recording, duration, cut, cues }) {
  pin(recording.bytes, recording.sha256);
  if (!span(cut, duration) || cues.some(cue => !span(cue, duration))) throw new Error('Invalid cut or cue');
  const removed = cut.end - cut.start;
  const captions = [], findings = [];
  for (const cue of cues) {
    const { start, end, id, text } = cue;
    if (overlaps(cue, cut)) {
      // A single cue is indivisible without finer transcript evidence; do not guess which words survived.
      findings.push({ id, start, end, reason: cue.qualifier ? 'qualifier-intersects-cut' : 'transcript-realignment-open' });
    } else captions.push({ id, text, source: [start, end], edited: start >= cut.end ? [start - removed, end - removed] : [start, end] });
  }
  return { status: 'held', sourceSha256: recording.sha256, duration: duration - removed, captions, findings };
}

export function reviewTimedPlan({ duration, narration, cues, evidence, player = {} }) {
  if ([...narration, ...cues].some(row => !span(row, duration))) throw new Error('Invalid timed range');
  const ordered = [...cues].sort((a, b) => a.start - b.start);
  const overlapIds = new Set();
  for (let i = 0; i < ordered.length; i++) for (let j = i + 1; j < ordered.length && ordered[j].start < ordered[i].end; j++) {
    overlapIds.add(ordered[i].id); overlapIds.add(ordered[j].id);
  }
  const findings = [];
  for (const row of narration) {
    const source = evidence.get(row.source);
    if (!source || source.text !== row.text || source.shot !== row.shot) findings.push({ id: row.id, start: row.start, end: row.end, status: 'source-link-open' });
    let covered = row.start;
    for (const cue of ordered.filter(cue => cue.narration === row.id && overlaps(cue, row))) {
      if (cue.start > covered) findings.push({ id: row.id, start: covered, end: cue.start, status: 'missing-caption' });
      covered = Math.max(covered, Math.min(cue.end, row.end));
    }
    if (covered < row.end) findings.push({ id: row.id, start: covered, end: row.end, status: 'missing-caption' });
  }
  return { status: 'held', cues: ordered.map(({ id, start, end }) => ({ id, start, end,
    status: overlapIds.has(id) ? 'overlapping-cue' : 'no-overlap-in-plan' })), findings,
  player: { keyboard: 'not-run', reportedKeyboardIssue: player.reportedKeyboardIssue ?? null, audioDescription: 'not-run' } };
}

function ledgerRows(records) {
  if (new Set(records.map(row => row.id)).size !== records.length) throw new Error('Duplicate ledger ID');
  return records.flatMap(({ id, section, score, state, note }) => {
    const head = `${id} ${section}`;
    if (!/^[A-Z][A-Z0-9-]{0,5}$/.test(id) || !/^[A-Za-z]{1,9}$/.test(section) ||
        !['Open', 'Closed'].includes(state) || !(score === null || (Number.isInteger(score) && Math.abs(score) <= 9999)) ||
        !/^[A-Za-z0-9 .,:;-]{0,1024}$/.test(note)) throw new Error('Unsupported fixture ledger row');
    return [{ id, section, text: `${head} Score: ${score === null ? 'Missing' : score}` },
      { id, section, text: `${head} State: ${state}` },
      ...(note.match(/.{1,14}/g) ?? []).map((line, i) => ({ id, section, text: `${head} N${i + 1} ${line}` }))];
  });
}

export function renderLedger(records) {
  const rows = ledgerRows(records);
  const pages = [];
  for (let i = 0; i < rows.length; i += 10) pages.push(rows.slice(i, i + 10).map(row => row.text));
  return makeFixturePdf(pages);
}

export function reviewRender(records, pdf, expectedSha256) {
  const { draw } = inspectFixturePdf(pin(pdf, expectedSha256));
  const lines = draw.flatMap((page, i) => page.map(row => ({ text: row.text, page: i + 1 })));
  const expected = ledgerRows(records);
  const findings = [], spans = new Map();
  let cursor = 0;
  for (const row of expected) {
    const at = lines.findIndex((line, i) => i >= cursor && line.text === row.text);
    if (at < 0) findings.push({ id: row.id, section: row.section, missing: row.text });
    else {
      const page = lines[at].page;
      spans.set(row.id, [spans.get(row.id)?.[0] ?? page, page]);
      cursor = at + 1;
    }
  }
  // Check section presence separately from ordered row matching: an incomplete
  // or reordered section can still be present in the PDF's text operators.
  const emittedSections = new Set(lines.map(({ text }) =>
    /^[A-Z][A-Z0-9-]{0,5} ([A-Za-z]{1,9}) (?:Score: |State: |N[1-9][0-9]* )/.exec(text)?.[1]));
  for (const { id, section } of records) {
    if (!emittedSections.has(section)) findings.push({ code: 'missing-section', id, section });
  }
  return { pdfSha256: expectedSha256, findings, spans: [...spans].map(([id, pages]) => ({ id, pages,
    status: findings.some(row => row.id === id) ? 'incomplete' : 'complete' })) };
}

export function fillWorkbook({ original, expectedSha256, value }) {
  pin(original, expectedSha256);
  const before = openToyWorkbook(original);
  const target = before.sheets.get('Stock')?.[0]?.[0];
  if (!target || target.formula || target.style || !Number.isSafeInteger(target.number) || !Number.isSafeInteger(value)) throw new Error('Unsupported template input');
  const prefix = '<Worksheet ss:Name="Stock"><Table>\n<Row><Cell><Data ss:Type="Number">';
  const needle = `${prefix}${target.number}</Data>`;
  if (original.indexOf(needle) === -1 || original.indexOf(needle) !== original.lastIndexOf(needle)) throw new Error('Expected one exact stock cell');
  const copy = original.replace(needle, `${prefix}${value}</Data>`);
  return { copy, originalSha256: expectedSha256, copySha256: sha(copy), recalculation: 'unverified', audit: auditToyWorkbook(copy) };
}

export function replicationPreflight(args) {
  const { profile, readme, manifest } = args;
  const terms = JSON.parse(pin(profile.text, profile.sha256));
  const exceptions = JSON.parse(pin(readme.text, readme.sha256));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(terms.date) || exceptions.manifestSha256 !== manifest.sha256) throw new Error('Missing dated profile or current README binding');
  const base = reconcileReplication(args);
  const findings = [...base.findings], access = [];
  for (const [i, row] of exceptions.restricted.entries()) {
    const locator = `readme#/restricted/${i}`;
    if (typeof row.path !== 'string' || !/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/.test(row.path)) {
      findings.push({ code: 'nonrelocatable-restricted-input', locations: [locator] });
    } else if (!row.path.startsWith('inputs/') || Object.hasOwn(args.files, row.path) ||
      typeof row.reason !== 'string' || !row.reason.trim() || typeof row.requestRoute !== 'string' || !row.requestRoute.trim()) {
      findings.push({ code: 'invalid-access-exception', locations: [locator] });
    } else access.push({ locator, path: row.path, status: 'documented-restricted-input' });
  }
  return { ...base, status: findings.length ? 'blocked' : 'held', findings, access, profileDate: terms.date,
    profileSha256: profile.sha256, readmeSha256: readme.sha256 };
}

const catalog = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R';
const language = ' /Lang (en-US)';
function moveCatalogOffsets(pdf, from, to) {
  if (!pdf.includes(from)) throw new Error('Missing expected fixture catalog');
  const delta = to.length - from.length;
  const xref = /\nxref\n0 (\d+)\n0000000000 65535 f \n((?:\d{10} 00000 n \n)+)trailer\n([\s\S]*?)\nstartxref\n(\d+)\n%%EOF\n$/.exec(pdf);
  if (!xref) throw new Error('Missing fixture xref');
  const offsets = xref[2].replace(/^(\d{10})(?= 00000 n $)/gm, (value, _, index) =>
    index ? String(Number(value) + delta).padStart(10, '0') : value);
  return `${pdf.slice(0, xref.index).replace(from, to)}\nxref\n0 ${xref[1]}\n0000000000 65535 f \n${offsets}trailer\n${xref[3]}\nstartxref\n${Number(xref[4]) + delta}\n%%EOF\n`;
}

export function reviewFixtureDocument({ name, bytes, expectedSha256, plannedOrder }) {
  const suffix = typeof name === 'string' && /^[a-z0-9_-]{1,80}\.([a-z0-9]{1,12})$/i.exec(name)?.[1];
  if (!suffix) throw new Error('Expected a fixture document basename with a suffix');
  const original = pin(bytes, expectedSha256);
  if (!original.length) throw new Error('Expected nonempty fixture bytes');
  const extension = suffix.toLowerCase();
  if (extension !== 'pdf') {
    return { format: 'unsupported', extension, originalSha256: expectedSha256, observations: 'not-run' };
  }
  const pdf = typeof original === 'string' ? original : original.toString('utf8');
  return { format: 'pdf', ...repairFixtureLanguage({ pdf, expectedSha256, plannedOrder }) };
}

export function repairFixtureLanguage({ pdf, expectedSha256, plannedOrder }) {
  const original = pin(pdf, expectedSha256);
  const drawn = inspectFixturePdf(original).draw.flat().map(row => row.text);
  if (!drawn.length || [...drawn].sort().join('\n') !== [...plannedOrder].sort().join('\n')) throw new Error('Reading-order plan does not cover fixture content');
  const copy = moveCatalogOffsets(original, `${catalog} >>`, `${catalog}${language} >>`);
  const restored = moveCatalogOffsets(copy, `${catalog}${language} >>`, `${catalog} >>`);
  if (restored !== original || !copy.includes(`${catalog}${language} >>`)) throw new Error('Language-only repair did not round-trip');
  inspectFixturePdf(restored);
  return { copy, originalSha256: expectedSha256, copySha256: sha(copy), findings: [
    { criterion: 'pdf-language', locator: 'catalog object 1 0 R', status: 'repaired-in-copy' },
    { criterion: 'pdf-reading-order', locator: 'untagged page content', status: 'manual-open',
      contentSequenceMismatch: drawn.some((value, i) => value !== plannedOrder[i]) },
  ] };
}

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareRanks, locateCodePointQuote, pinnedLookup } from '../../skills/research-paper-retrieval/scripts/check-held-literature-receipt-replay.mjs';
import { compareRanks as producerRanks, readFixtureText, replayLookup } from '../../skills/research-evidence-extraction/scripts/check-permitted-corpus-exact-lookup.mjs';
import { mapBioCSpan } from '../../skills/research-evidence-extraction/scripts/check-bioc-byte-spans.mjs';

const fromRoot = path => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const embeddingRevision = 'toy-label-only';
function producerLookup(options) {
  const literal = replayLookup(options);
  return { ...literal, embeddingRevision, literalIndexRevision: literal.indexRevision,
    indexRevision: sha(JSON.stringify([literal.indexRevision, embeddingRevision])) };
}

const document = { id: 'synthetic-kite-catalogue', offsetUnit: 'unicode-code-point', passages: [
  { offset: 30, infons: { section_type: 'notes' }, text: '🪁 café é' },
  { offset: 3, infons: { section_type: 'notes' }, text: 'Unrelated' },
] };
const quote = { pmid: document.id, section: 'notes', offsetUnit: document.offsetUnit,
  start: 32, end: 39, expectedQuote: 'café é' };
function producerQuote() {
  const [passage] = document.passages;
  const points = Array.from(passage.text);
  const byteAt = index => Buffer.byteLength(points.slice(0, index - passage.offset).join(''));
  const virtual = { id: document.id, passages: [{ ...passage, offset: 0 }] };
  const mapped = mapBioCSpan(virtual, { pmid: quote.pmid, section: quote.section,
    startByte: byteAt(quote.start), endByte: byteAt(quote.end) });
  assert.equal(mapped.state, 'located');
  assert.equal(mapped.excerpt, quote.expectedQuote);
  assert.notEqual(mapped.locator.sourceSha256, sha(JSON.stringify(document)));
  return { state: 'located', excerpt: mapped.excerpt, locator: { sourceId: document.id,
    sourceSha256: sha(JSON.stringify(document)), section: quote.section, offsetUnit: quote.offsetUnit,
    start: quote.start, end: quote.end } };
}

test('literal lookup preserves exact producer receipts, permission order and failure behavior', () => {
  const baseline = pinnedLookup({ embeddingRevision });
  for (const variant of ['baseline', 'changed']) {
    for (const query of ['paper lanterns', 'The', 'lanterns.', 'LANTERNS', 'x'.repeat(64)]) {
      const reads = [];
      const options = { variant, query };
      const expected = producerLookup(options);
      const current = pinnedLookup({ embeddingRevision, ...options, readText(kind, request) {
        reads.push(request);
        return readFixtureText(kind, request);
      } });
      assert.deepEqual(current, expected);
      assert.deepEqual(compareRanks(baseline, current), producerRanks(producerLookup(), expected));
      assert.deepEqual(reads, [
        { documentId: 'LANTERN-MAP', locator: { page: 2 } },
        { documentId: 'LANTERN-MAP', locator: { page: 3 } },
        { documentId: 'LANTERN-NOTES', locator: { heading: 'Route' } },
      ]);
    }
  }
  for (const options of [{ variant: 'other' }, { query: ' ' }, { query: 'x'.repeat(65) }]) {
    assert.throws(() => pinnedLookup({ embeddingRevision, ...options, readText: () => assert.fail('unexpected read') }),
      /Unknown fixture variant|Query must have/);
  }
  for (const through of [replayLookup, options => pinnedLookup({ embeddingRevision, ...options })]) {
    assert.throws(() => through({ readText: () => 'wrong revision' }), /fixture text pin mismatch/);
    assert.throws(() => through({ readText(variant, req) {
      if (req.locator.page === 3) return 'unrecorded text';
      return readFixtureText(variant, req);
    } }), /fixture text pin mismatch/);
    const failure = Object.assign(new Error('unexpected error'), { code: 'UNEXPECTED' });
    assert.throws(() => through({ readText(variant, req) {
      if (req.locator.page === 3) throw failure;
      return readFixtureText(variant, req);
    } }), error => error === failure);
  }
});

test('virtual UTF-8 adapter agrees with the producer without leaking virtual coordinates or pins', () => {
  assert.deepEqual(locateCodePointQuote(document, quote), producerQuote());
  const changed = { ...document, passages: [document.passages[0], { ...document.passages[1], text: 'Edited' }] };
  assert.equal(locateCodePointQuote(changed, quote).locator.sourceSha256, sha(JSON.stringify(changed)));
  const overlapping = { ...document, passages: [document.passages[0], { ...document.passages[1], offset: 31 }] };
  for (const [doc, req, reason] of [
    [document, { ...quote, offsetUnit: 'bytes' }, 'undeclared-or-unsupported-offset-unit'],
    [document, { ...quote, pmid: 'different' }, 'invalid-request'],
    [document, { ...quote, start: 4 }, 'span-outside-section'],
    [document, { ...quote, expectedQuote: 'café é' }, 'quote-disagrees'],
    [overlapping, quote, 'overlapping-passages'],
  ]) assert.deepEqual(locateCodePointQuote(doc, req), { state: 'unresolved', reason, locator: null });
});

// Tripwires for ordinary Node network entry points and unexpected PDF access;
// report even attempts caught by the script under test.
function guards(allowedPdfs = []) {
  const source = `
    import { syncBuiltinESMExports } from 'node:module';
    import fs from 'node:fs';
    import http from 'node:http';
    import https from 'node:https';
    import http2 from 'node:http2';
    import net from 'node:net';
    import tls from 'node:tls';
    import dgram from 'node:dgram';
    import dns from 'node:dns';
    const blocked = what => (...args) => {
      process.stderr.write('Unexpected ' + what + '\\n');
      throw new Error('Blocked by offline replay');
    };
    globalThis.fetch = blocked('network');
    for (const [module, fields] of [[http, ['get', 'request']], [https, ['get', 'request']],
        [http2, ['connect']], [net, ['connect', 'createConnection']], [net.Socket.prototype, ['connect']],
        [tls, ['connect']], [dgram, ['createSocket']], [dns, ['lookup', 'resolve']], [dns.promises, ['lookup', 'resolve']]]) {
      for (const field of fields) module[field] = blocked('network');
    }
    const allowed = ${JSON.stringify(allowedPdfs)};
    for (const field of ['lstatSync', 'openSync', 'readFileSync']) {
      const original = fs[field];
      fs[field] = (path, ...args) => {
        if (typeof path === 'string' && /\\.pdf$/i.test(path) && !allowed.includes(path)) blocked('PDF access')();
        return original(path, ...args);
      };
    }
    syncBuiltinESMExports();
  `;
  return `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
}

const run = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 30000 });
function json(result, status = 0) {
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('the actual offline starter install replays both retrieval routes without sibling skills', t => {
  const parent = process.env.AIO_TEST_TMPDIR || tmpdir();
  const workspace = mkdtempSync(join(parent, 'aio-starter-retrieval-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const project = realpathSync(workspace);
  const install = run(project, '--import', guards(), fromRoot('bin/aio-deep-research.mjs'), 'install', '--pack', 'starter', '--project', project);
  assert.ifError(install.error);
  assert.equal(install.status, 0, install.stderr);
  assert.equal(install.stderr, '');
  const skills = join(project, '.agents', 'skills');
  assert.deepEqual(readdirSync(skills).sort(), ['research-figure-planning', 'research-paper-retrieval', 'research-statistical-analysis']);
  const script = name => join(skills, 'research-paper-retrieval', 'scripts', name);
  const isolated = (allowed, ...args) => run(project, '--permission', `--allow-fs-read=${project}`, '--import', guards(allowed), ...args);
  const replay = json(isolated([], '--input-type=module', '--eval', `
    import { pinnedLookup, compareRanks, locateCodePointQuote } from ${JSON.stringify(pathToFileURL(script('check-held-literature-receipt-replay.mjs')).href)};
    const baseline = pinnedLookup({ embeddingRevision: '${embeddingRevision}' });
    const changed = pinnedLookup({ embeddingRevision: '${embeddingRevision}', variant: 'changed' });
    const located = locateCodePointQuote(${JSON.stringify(document)}, ${JSON.stringify(quote)});
    console.log(JSON.stringify({ baseline, changed, ranks: compareRanks(baseline, changed), located }));
  `));
  const baseline = producerLookup();
  const changed = producerLookup({ variant: 'changed' });
  assert.deepEqual(replay, { baseline, changed, ranks: producerRanks(baseline, changed), located: producerQuote() });

  const first = { id: 'kite', doi: '10.99999/synthetic-kite', title: 'Synthetic Kite Catalogue', year: 2025, version: 'v1', pmid: '42' };
  const second = { ...first, id: 'string', doi: '10.99999/synthetic-string', pmid: null };
  const bibliography = join(project, 'bibliography.json');
  const manifest = join(project, 'decisions.json');
  const pdf = join(project, 'held.pdf');
  const pdfBytes = '%PDF-1.4\nSynthetic header check only\n';
  writeFileSync(pdf, pdfBytes);
  const candidate = { id: 'held', file: 'held.pdf', sha256: sha(pdfBytes), doi: first.doi, title: first.title,
    version: first.version, source: 'Synthetic fixture', accessBasis: 'Fixture created for this test', identityLocator: 'Cover' };
  const otherEdition = { ...candidate, id: 'old', file: 'unread.pdf', version: 'v0', sha256: sha('different bytes') };
  const prepare = (records, candidates = [otherEdition, candidate]) => {
    const bytes = JSON.stringify({ schemaVersion: 1, records });
    writeFileSync(bibliography, bytes);
    const decisions = { schemaVersion: 1, kind: 'held-paper-handoff', bibliographySha256: sha(bytes), entries: [
      { recordId: first.id, status: 'held', candidates },
      ...records.slice(1).map(row => ({ recordId: row.id, status: 'inaccessible', reason: 'Not held', nextAccessOption: 'Library' })),
    ] };
    writeFileSync(manifest, JSON.stringify(decisions));
    return decisions;
  };
  const handoff = script('check-held-handoff.mjs');
  const check = (...allowed) => isolated(allowed, handoff, bibliography, manifest);
  const reconcile = () => run(project, '--import', guards(),
    fromRoot('skills/research-bibliography-management/scripts/reconcile-identities.mjs'), bibliography);
  const decisions = prepare([first, second]);
  const producer = json(reconcile());
  assert.equal(producer.inputSha256, decisions.bibliographySha256);
  assert.deepEqual(producer.titleYearCandidates, [[first.id, second.id]]);
  assert.deepEqual([producer.merged, producer.unresolved], [[], []]);
  const receipt = json(check(pdf));
  assert.equal(receipt.status, 'decisions-checked');
  assert.equal(receipt.bibliographySha256, decisions.bibliographySha256);
  assert.equal(receipt.decisionsSha256, sha(JSON.stringify(decisions)));
  assert.deepEqual(receipt.entries[0].pdf, { path: pdf, sha256: candidate.sha256, source: candidate.source,
    accessBasis: candidate.accessBasis, identityLocator: candidate.identityLocator });
  assert.deepEqual(receipt.entries[0].attempts.map(row => row.status), ['identity-mismatch', 'checked']);
  assert.equal(receipt.entries[1].status, 'inaccessible');
  assert.equal(Object.hasOwn(receipt.entries[1], 'pdf'), false);

  for (const [candidates, statuses] of [
    [[candidate, { ...candidate, id: 'also-exact', file: 'unread.pdf' }], ['ambiguous', 'ambiguous']],
    [[candidate, { ...otherEdition, sha256: candidate.sha256 }], ['conflicting-identity-for-digest', 'identity-mismatch']],
    [[{ ...candidate, title: 'Different title' }], ['identity-mismatch']],
  ]) {
    prepare([first, second], candidates);
    const held = json(check(), 1).entries[0];
    assert.equal(held.status, 'not-ready');
    assert.deepEqual(held.attempts.map(row => row.status), statuses);
    assert.equal(Object.hasOwn(held, 'pdf'), false);
  }

  const reject = (result, reason) => {
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trim(), reason);
  };
  for (const [records, expected] of [
    [[first, { ...second, doi: first.doi }], 'merged'],
    [[first, { ...second, doi: first.doi, version: 'v2' }], 'unresolved'],
    [[first, { ...second, pmid: first.pmid }], 'unresolved'],
    [[first, { ...second, doi: first.doi, pmid: '43' }, { ...second, id: 'third', pmid: '43' }], 'unresolved'],
    [[first, { ...second, id: first.id }], 'invalid'],
    [[first, { ...second, year: '2025' }], 'invalid'],
    [[first, { ...second, pmid: '042' }], 'invalid'],
  ]) {
    prepare(records);
    const produced = reconcile();
    if (expected === 'invalid') {
      assert.ifError(produced.error);
      assert.equal(produced.status, 1);
      reject(check(), 'Local bibliography reconciliation failed.');
    } else {
      assert.equal(json(produced)[expected].length, 1);
      reject(check(), 'Use a reconciled bibliography revision without duplicate or unresolved records.');
    }
  }
  const pinned = prepare([first, second]);
  writeFileSync(pdf, '%PDF-1.4\nSubstituted bytes\n');
  assert.equal(json(check(pdf), 1).entries[0].attempts[1].status, 'checksum-mismatch');
  const bytes = JSON.stringify({ schemaVersion: 1, records: [first, second] });
  writeFileSync(bibliography, bytes + '\n');
  reject(check(), 'Bibliography revision does not match the decision digest.');
  const duplicateYear = bytes.replace('"year":2025', '"year":2024,"yea\\u0072":2025');
  writeFileSync(bibliography, duplicateYear);
  writeFileSync(manifest, JSON.stringify({ ...pinned, bibliographySha256: sha(duplicateYear) }));
  reject(check(), 'Duplicate JSON object key.');
});

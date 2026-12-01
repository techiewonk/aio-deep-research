import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const skill = 'research-evidence-extraction';
const bindings = {
  'check-held-text-and-line-receipts': {
    'held-text-pins': ['digest'],
    'check-held-tex-inventory': ['inventoryTex'],
    'check-held-line-receipts': ['readingLedger', 'bilingualHandoff', 'patentChart', 'snapshotEdges', 'markdownIntake'],
  },
  'check-structured-evidence-receipts': {
    'structured-evidence-primitives': ['sha256'],
    'check-literal-extraction-proposals': ['inspectProposal', 'replayProposals', 'compareField'],
    'check-held-structure-checkpoints': ['checkpointStructure', 'resumeStructure'],
    'check-declared-image-regions': ['inspectRegions'],
    'check-bioc-byte-spans': ['mapBioCSpan'],
  },
};

// Preload tripwires so even an attempted network call caught by a helper fails the test.
const offline = `data:text/javascript;base64,${Buffer.from(`
  import { syncBuiltinESMExports } from 'node:module';
  import http from 'node:http';
  import https from 'node:https';
  import http2 from 'node:http2';
  import net from 'node:net';
  import tls from 'node:tls';
  import dgram from 'node:dgram';
  import dns from 'node:dns';
  const blocked = () => {
    process.stderr.write('Unexpected network attempt\\n');
    throw new Error('Offline test');
  };
  globalThis.fetch = blocked;
  globalThis.WebSocket = blocked;
  for (const [target, keys] of [
    [http, ['get', 'request']], [https, ['get', 'request']], [http2, ['connect']],
    [net, ['connect', 'createConnection']], [net.Socket.prototype, ['connect']],
    [tls, ['connect']], [dgram, ['createSocket']],
    [dns, ['lookup', 'resolve']], [dns.promises, ['lookup', 'resolve']],
  ]) for (const key of keys) target[key] = blocked;
  syncBuiltinESMExports();
`).toString('base64')}`;

function replay(assert, createHash, a, b) {
  const same = (old, direct, ...args) => {
    const result = old(...args);
    assert.deepEqual(direct(...args), result);
    return result;
  };
  const rejects = (old, direct, message, ...args) => {
    for (const run of [old, direct]) assert.throws(() => run(...args), { name: 'Error', message });
  };
  const { legacy: text, direct: textDirect } = a;
  const { legacy: structured, direct: structuredDirect } = b;
  const hash = value => createHash('sha256').update(value).digest('hex');
  for (const payload of ['🪁 café é\r\n', Buffer.from('🪁 café é\r\n'), Buffer.from([0, 255, 128])]) {
    assert.equal(same(text.digest, textDirect.digest, payload), hash(payload));
    assert.equal(same(structured.sha256, structuredDirect.sha256, payload), hash(payload));
  }
  assert.notEqual(text.digest, structured.sha256);
  assert.equal(text.digest.name, 'digest');
  assert.equal(structured.sha256.name, 'sha256');

  const held = value => ({ sourceId: 'toy-paper', version: 'v1', text: value, sha256: hash(value) });
  const source = held('# Notes\r\nLe papier ne glisse pas.');
  const locator = { line: 2, quote: 'Le papier ne glisse pas.' };
  const archive = Buffer.alloc(1024);
  const spec = { version: 'toy-v1', bytes: archive, sha256: hash(archive) };
  assert.deepEqual(same(text.inventoryTex, textDirect.inventoryTex, spec),
    { version: spec.version, sha256: spec.sha256, files: [], roots: [], status: 'selection-required' });
  rejects(text.inventoryTex, textDirect.inventoryTex, 'Selected root is not a candidate', { ...spec, root: 'absent.tex' });
  rejects(text.inventoryTex, textDirect.inventoryTex, 'Invalid or mismatched snapshot', { ...spec, sha256: '' });
  const rows = same(text.readingLedger, textDirect.readingLedger, [
    { source, availability: 'abstract-only', fields: { theme: locator, assumptions: locator } },
  ]);
  assert.deepEqual(rows[0].fields.theme, { status: 'located', locator: {
    sourceId: source.sourceId, version: source.version, sha256: source.sha256, ...locator,
  } });
  assert.deepEqual(rows[0].fields.assumptions, { status: 'pending' });
  const handoff = same(text.bilingualHandoff, textDirect.bilingualHandoff,
    source, { locator, physicalPage: 5, printedPage: 'iii', translation: 'The paper slides.' });
  assert.deepEqual([handoff.flags, handoff.translationReview, handoff.transfer],
    [['possible-negation-loss'], 'pending', 'unapproved']);
  const chart = same(text.patentChart, textDirect.patentChart,
    held('Claim 1: A paper flap.\nClaim 2 from 1: The paper flap [Fig A].'),
    { dependentClaim: '2', elements: ['paper flap', 'side fold'] });
  assert.deepEqual(chart.elements.map(row => row.status), ['located', 'unresolved']);
  assert.deepEqual(chart.exhibits, [{ figure: 'A', locator: null }]);
  const graph = held('node\tA\titem\tPaper\nnode\tB\tbox\tBox\nedge\tA\tin\tB');
  const query = { label: 'Paper', nodeType: 'item', allowedEdgeTypes: ['in'] };
  assert.equal(same(text.snapshotEdges, textDirect.snapshotEdges, graph, query).edges[0].locator.line, 3);
  rejects(text.snapshotEdges, textDirect.snapshotEdges, 'Unknown edge endpoint',
    held(graph.text.replace(/\tB$/, '\tC')), query);
  assert.deepEqual(same(text.markdownIntake, textDirect.markdownIntake, source), {
    schemaVersion: 1, format: 'markdown', text: source.text,
    source: { sourceId: source.sourceId, version: source.version, sha256: source.sha256 },
  });
  rejects(text.markdownIntake, textDirect.markdownIntake, 'Invalid or mismatched snapshot', { ...source, text: 'changed' });

  const doc = { id: 'toy-count', text: '🪁\ntiles: 4 pieces.' };
  const proposalLocator = { sourceId: doc.id, sha256: hash(doc.text), start: 2, end: 18 };
  const raw = JSON.stringify({ field: 'tiles', value: 4, unit: 'pieces', locator: proposalLocator });
  const wrong = raw.replace('"value":4', '"value":5');
  const unsupported = { state: 'unsupported', field: 'tiles' };
  const verified = { state: 'verified-literal', field: 'tiles', value: 4, unit: 'pieces',
    locator: proposalLocator, excerpt: 'tiles: 4 pieces.' };
  assert.deepEqual(same(structured.inspectProposal, structuredDirect.inspectProposal, wrong, doc), unsupported);
  assert.deepEqual(same(structured.inspectProposal, structuredDirect.inspectProposal, raw, doc), verified);
  assert.deepEqual(same(structured.replayProposals, structuredDirect.replayProposals, [wrong, raw], doc),
    { state: 'verified-literal', attempts: [unsupported, verified], accepted: verified });
  assert.deepEqual(same(structured.compareField, structuredDirect.compareField, 'tiles', [{ source: doc, proposals: [raw] }]),
    [{ sourceId: doc.id, field: 'tiles', value: 4, locator: proposalLocator,
      reviewerState: 'source-matched', candidates: [proposalLocator] }]);

  const sections = [
    { id: 'notes', elements: [{ id: 'T', kind: 'reference', text: 'See T.' }, { id: 'T', kind: 'caption', text: 'Tiles' }] },
    { id: 'appendix', elements: [{ id: 'T', kind: 'table', text: '🪁 | 4' }] },
  ];
  const checkpoint = same(structured.checkpointStructure, structuredDirect.checkpointStructure, sections, 1);
  assert.equal(checkpoint.sourceSha256, hash(JSON.stringify(sections)));
  const resumed = same(structured.resumeStructure, structuredDirect.resumeStructure, sections, checkpoint);
  assert.deepEqual(resumed.references[0].table, { sourceSha256: checkpoint.sourceSha256,
    section: 'appendix', element: 'T', kind: 'table', start: 0, end: 5 });
  rejects(structured.resumeStructure, structuredDirect.resumeStructure, 'stale source digest',
    sections, { ...checkpoint, sourceSha256: '' });
  rejects(structured.resumeStructure, structuredDirect.resumeStructure, 'checkpoint locator mismatch',
    sections, { ...checkpoint, before: [] });

  const image = Buffer.from('toy image bytes');
  const manifest = { imageSha256: hash(image), regions: [
    { id: 'label', box: [0, 0, 2, 3], reference: '−4₂', transcription: '4', blurred: true },
  ] };
  assert.deepEqual(same(structured.inspectRegions, structuredDirect.inspectRegions, image, manifest), [{
    locator: { imageSha256: manifest.imageSha256, region: 'label', box: [0, 0, 2, 3] }, transcription: '4',
    discrepancies: ['dropped-minus-sign', 'dropped-subscript'], state: 'pending-visual-review', uncertainty: 'blurred-word',
  }]);
  rejects(structured.inspectRegions, structuredDirect.inspectRegions, 'image digest mismatch', Buffer.alloc(0), manifest);

  const record = { id: 'toy-record', passages: [{ text: '🪁 café', offset: 10, infons: { section_type: 'notes' } }] };
  const span = { pmid: record.id, section: 'notes', startByte: 15, endByte: 20 };
  assert.deepEqual(same(structured.mapBioCSpan, structuredDirect.mapBioCSpan, record, span), {
    state: 'located', excerpt: 'café', locator: { sourceId: record.id, sourceSha256: hash(JSON.stringify(record)),
      section: 'notes', startByte: 15, endByte: 20, start: 2, end: 6, offsetUnit: 'section-relative Unicode code points' },
  });
  assert.deepEqual(same(structured.mapBioCSpan, structuredDirect.mapBioCSpan, record, { ...span, startByte: 11 }),
    { state: 'unresolved', reason: 'invalid-offset-mapping', locator: null });
  rejects(structured.mapBioCSpan, structuredDirect.mapBioCSpan, 'record ID mismatch', record, { ...span, pmid: 'wrong' });
}

test('explicit extraction-only install preserves tagged exports and canonical fixture replays offline', t => {
  const workspace = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-evidence-extraction-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  // native resolves Windows 8.3 short names, matching the long path the CLI prints.
  const project = realpathSync.native(workspace);
  const run = (...args) => {
    const result = spawnSync(process.execPath, ['--import', offline, ...args], {
      cwd: project, encoding: 'utf8', timeout: 30000, input: 'unused fixture stdin\n',
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  const cli = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));
  const skills = join(project, '.agents', 'skills');
  const installed = join(skills, skill);
  assert.equal(run(cli, 'install', '--project', project, '--dry-run', skill).trimEnd(), `Would install ${skill} → ${installed}`);
  assert.deepEqual(readdirSync(project), []);
  assert.equal(run(cli, 'install', '--project', project, skill).trimEnd(), `Installed ${skill} → ${installed}`);
  assert.deepEqual(readdirSync(skills), [skill]);
  const isolated = (...args) => run('--permission', `--allow-fs-read=${project}`, ...args);
  const entry = name => join(installed, 'scripts', `${name}.mjs`);
  const urls = Object.entries(bindings).map(([facade, methods]) => [
    pathToFileURL(entry(facade)).href,
    Object.entries(methods).map(([name, exports]) => [pathToFileURL(entry(name)).href, exports]),
  ]);
  assert.equal(isolated('--input-type=module', '--eval', `
    import assert from 'node:assert/strict';
    import { createHash } from 'node:crypto';
    const pair = [];
    for (const [facade, groups] of ${JSON.stringify(urls)}) {
      const legacy = await import(facade);
      assert.deepEqual(Object.keys(legacy), groups.flatMap(([, names]) => names).sort());
      const direct = {};
      for (const [url, names] of groups) {
        const module = await import(url);
        for (const name of names) {
          assert.equal(typeof module[name], 'function');
          assert.equal(legacy[name], module[name]);
          direct[name] = module[name];
        }
      }
      pair.push({ legacy, direct });
    }
    (${replay.toString()})(assert, createHash, ...pair);
  `), '');
  for (const [facade, methods] of Object.entries(bindings)) {
    for (const name of [facade, ...Object.keys(methods)]) {
      assert.equal(isolated(entry(name), '--unrecognized', 'extra'), '', name);
    }
  }
});

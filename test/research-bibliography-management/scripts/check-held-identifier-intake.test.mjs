import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-identifier-intake.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixture = records => JSON.stringify({ schemaVersion: 1, records });
const metadata = { key: 'Toy2028', title: 'Optique {Σ}', year: 2028, version: 'published', type: 'article',
  authors: [{ family: 'Pétale', given: 'Irène' }], journal: 'Toy optics' };
const row = (id, kind, value, reply = {}) => ({ id, request: { kind, value }, reply: { ...metadata, [kind]: value, ...reply } });

const temp = prefix => mkdtempSync(join(realpathSync(tmpdir()), prefix));

function harness(t) {
  const base = temp('held-identifier-intake-');
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const json = join(base, 'fixture with spaces.json');
  const bib = join(base, 'candidate.bib');
  return (data, expected, candidate, pin = sha(data), bibPin = candidate === undefined ? null : sha(candidate)) => {
    writeFileSync(json, data);
    if (candidate !== undefined) writeFileSync(bib, candidate);
    const result = spawnSync(process.execPath, [script, json, pin, ...(candidate === undefined ? [] : [bib, bibPin])],
      { encoding: 'utf8', timeout: 15000 });
    if (result.error) throw result.error;
    assert.equal(result.status, expected, result.stderr || result.stdout);
    assert.deepEqual(readFileSync(json), Buffer.from(data));
    if (candidate !== undefined) assert.deepEqual(readFileSync(bib), Buffer.from(candidate));
    if (expected === 2) { assert.equal(result.stdout, ''); return result.stderr; }
    assert.equal(result.stderr, '');
    return { report: JSON.parse(result.stdout), stdout: result.stdout };
  };
}

test('matched mock DOI/PMID aliases and exact versioned arXiv retain source field pointers', t => {
  const run = harness(t);
  const data = fixture([
    row('doi', 'doi', ' https://doi.org/10.99999/TOY ', { doi: '10.99999/toy', pmid: '8405' }),
    row('pmid', 'pmid', 'PMID: 8405', { pmid: '8405', authors: [{ given: 'Irène', family: 'Pétale' }] }),
    row('arxiv', 'arxiv', 'arXiv:2401.00001v2', { arxiv: 'https://arxiv.org/abs/2401.00001v2', key: 'Preprint2028', version: 'preprint' }),
  ]);
  const { report, stdout } = run(data, 0);
  assert.equal(run(data, 0).stdout, stdout);
  assert.equal(report.status, 'passed');
  assert.equal(report.citationSupport, 'not-assessed');
  assert.deepEqual(report.aliases, [{ keptId: 'doi', aliasIds: ['pmid'] }]);
  assert.deepEqual(report.stableKeys.map(row => row.key), ['Toy2028', 'Preprint2028']);
  assert.equal(report.records[2].identifiers.arxiv.canonical, '2401.00001v2');
  assert.equal(report.records[0].request.raw, ' https://doi.org/10.99999/TOY ');
  assert.equal(report.records[0].fields.title.value, 'Optique {Σ}');
  assert.deepEqual(report.records[0].fields.title.source, { sha256: sha(data), pointer: '/records/0/reply/title' });
  assert.deepEqual(report.records[1].identifiers.pmid.source, { sha256: sha(data), pointer: '/records/1/reply/pmid' });
});

test('separates version conflicts, key collisions, missing metadata and unmatched replies', t => {
  const run = harness(t);
  const data = fixture([
    row('v1', 'arxiv', '2401.00001v1', { key: 'Pre1', version: 'preprint' }),
    row('v2', 'arxiv', '2401.00001v2', { key: 'Pre2', version: 'preprint' }),
    row('v0', 'arxiv', '2402.00002', { key: 'Unbound' }),
    row('a', 'doi', '10.99999/one', { key: 'Clash' }),
    row('b', 'pmid', '123', { key: 'clash' }),
    row('missing-metadata', 'doi', '10.99999/missing', { title: undefined, key: 'Missing' }),
    row('unmatched', 'pmid', '321', { pmid: '324', key: 'Clash' }),
    { id: 'empty', request: { kind: 'pmid', value: '881' }, reply: null },
    row('independent', 'doi', '10.99999/independent', { key: 'Independent' }),
  ]);
  const { report } = run(data, 1);
  assert.deepEqual(report.aliases, []);
  assert.deepEqual(report.unresolvedIdentities.map(row => row.reasons), [['conflicting-arxiv'], ['unversioned-arxiv']]);
  assert.deepEqual(report.findings.map(row => row.code), ['missing-bibtex-metadata', 'reply-identifier-mismatch', 'reply-missing', 'citation-key-collision']);
  assert.deepEqual(report.findings.at(-1).keys.map(row => row.recordId), ['a', 'b']);
  assert.deepEqual(report.stableKeys.map(row => row.key), ['Independent']);
});

test('holds a transitive cross-version bridge and keeps alias key disagreements separate', t => {
  const run = harness(t);
  const data = fixture([
    row('preprint', 'arxiv', '2403.12345v1', { key: 'Pre', version: 'preprint' }),
    row('bridge', 'doi', '10.99999/bridge', { arxiv: '2403.12345v1', pmid: '991', key: 'Bridge' }),
    row('correction', 'pmid', '991', { key: 'Correction', version: 'correction' }),
    row('alias-a', 'doi', '10.99999/alias', { key: 'AliasOne' }),
    row('alias-b', 'doi', 'DOI: 10.99999/ALIAS', { key: 'AliasTwo' }),
  ]);
  const { report } = run(data, 1);
  assert.deepEqual(report.aliases, [{ keptId: 'alias-a', aliasIds: ['alias-b'] }]);
  assert.deepEqual(report.unresolvedIdentities, [{ recordIds: ['preprint', 'bridge', 'correction'], reasons: ['different-or-unverified-version'] }]);
  assert.deepEqual(report.findings.map(row => row.code), ['alias-key-disagreement']);
  assert.deepEqual(report.stableKeys, []);
});

test('uses the pinned local BibTeX diagnostic and maps an unambiguous finding to the exact held field', t => {
  const run = harness(t);
  const data = fixture([row('a', 'doi', '10.99999/toy')]);
  const bib = '@article{Toy2028,\n  title = {{Unclosed},\n}\n';
  const { report } = run(data, 1, bib);
  assert.equal(report.bibtexRepair.bibtexSha256, sha(bib));
  assert.equal(report.bibtexRepair.findings[0].code, 'malformed-braces');
  assert.deepEqual(report.bibtexRepair.findings[0].source, { sha256: sha(data), pointer: '/records/0/reply/title' });
  const { report: ambiguous } = run(data, 1, bib + bib);
  assert.ok(ambiguous.bibtexRepair.findings.some(row => row.code === 'duplicate-literal-key'));
  assert.ok(ambiguous.bibtexRepair.findings.every(row => !row.source));
  assert.match(run(data, 2, bib + '\n', sha(data), sha(bib)), /SHA-256/);
});

test('fails closed for byte-level pin drift, invalid UTF-8, duplicate keys and limits', t => {
  const run = harness(t);
  const data = fixture([row('a', 'doi', '10.99999/toy')]);
  assert.match(run(data + '\n', 2, undefined, sha(data)), /SHA-256/);
  assert.match(run(Buffer.from([0xff]), 2), /UTF-8/);
  assert.match(run(data.replace('"title":', '"titl\\u0065":"duplicate","title":'), 2), /duplicate JSON/);
  assert.match(run(fixture(Array(129).fill({})), 2), /1–128/);
  assert.match(run('['.repeat(9) + '0' + ']'.repeat(9), 2), /nesting/);
  assert.match(run(Buffer.alloc(1024 * 1024 + 1), 2), /1 MiB/);
});

test('rejects Unicode lookalikes instead of folding them into ASCII identifiers', t => {
  const { report } = harness(t)(fixture([
    row('doi', 'doi', '10.99999/Kit', { doi: '10.99999/kit' }),
    row('arxiv', 'arxiv', 'math.GT/0301010v2', { arxiv: 'math.KT/0301010v2' }),
  ]), 1);
  assert.deepEqual(report.findings.map(row => row.code), ['invalid-request-identifier', 'invalid-reply-identifier']);
  assert.deepEqual(report.stableKeys, []);
});

test('rejects a fixture beneath a linked directory', t => {
  const target = temp('held-identifier-target-');
  const parent = temp('held-identifier-parent-');
  t.after(() => { rmSync(parent, { recursive: true, force: true }); rmSync(target, { recursive: true, force: true }); });
  const data = fixture([row('doi', 'doi', '10.99999/local')]);
  writeFileSync(join(target, 'held.json'), data);
  const link = join(parent, 'linked');
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  const result = spawnSync(process.execPath, [script, join(link, 'held.json'), sha(data)], { encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /without symlinks or junctions/);
  assert.equal(readFileSync(join(target, 'held.json'), 'utf8'), data);
});

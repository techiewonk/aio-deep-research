import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const hash = text => createHash('sha256').update(text).digest('hex');
const lf = (...lines) => `${lines.join('\n')}\n`;
const style = (name, fields) => lf(
  '<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text" default-locale="en-US">',
  `  <info><title>Synthetic ${name} fixture</title><id>urn:aio:fixture:${name}:1</id><updated>2026-01-01T00:00:00+00:00</updated></info>`,
  ...fields, '</style>',
);
const authorYear = style('author-year', [
  '  <macro name="author"><names variable="author"><name form="short"/></names></macro>',
  '  <macro name="year"><date variable="issued"><date-part name="year"/></date></macro>',
  '  <citation disambiguate-add-year-suffix="true"><layout prefix="(" suffix=")"><group delimiter=" "><text macro="author"/><text macro="year"/></group></layout></citation>',
  '  <bibliography><sort><key macro="author"/><key macro="year"/><key variable="title"/></sort><layout suffix="."><group delimiter=". "><text macro="author"/><text macro="year"/><text variable="title"/></group></layout></bibliography>',
]);
const dated = style('dated', [
  '  <citation><layout prefix="(" suffix=")" delimiter="; "><text variable="title"/></layout></citation>',
  '  <bibliography><sort><key variable="title"/></sort><layout suffix="."><group delimiter=". "><text variable="title"/><group><text variable="volume"/><text variable="issue" prefix="(" suffix=")"/></group><date variable="issued"><date-part name="year"/></date></group></layout></bibliography>',
]);
const numeric = style('numeric', [
  '  <citation><layout prefix="[" suffix="]" delimiter=", "><text variable="citation-number"/></layout></citation>',
  '  <bibliography><layout suffix="."><text variable="citation-number" prefix="[" suffix="] "/><text variable="title"/></layout></bibliography>',
]);
const pin = {
  authorYear: '957f0400c53cf5678c58745fd174d66a74fb41f54e515fefbee2de992a6017ca',
  dated: '8e9fdf36362e627b27d33a4664c24f84362cb5a2a89856bc074eb9ef04ab4ab3',
  numeric: '02b15b09e052136e43cc7ca7a2e0f7b3d83cb4a4bf347bdb09b4513b5f2d54b0',
};
const verifyStyle = (bytes, expected) => assert.equal(hash(bytes), expected, 'style revision SHA-256 mismatch');
const records = [
  { id: 'card', type: 'article-journal', title: 'Amber card', author: [{ family: 'Quill', given: 'Ari' }], issued: { 'date-parts': [[2024]] }, volume: '7' },
  { id: 'tile', type: 'article-journal', title: 'Blue tile', author: [{ family: 'Quill', given: 'Ari' }], issued: { 'date-parts': [[2024]] }, volume: '8', issue: '2' },
  { id: 'ruler', type: 'article-journal', title: 'Copper ruler', author: [{ family: 'Reed', given: 'Bo' }], volume: '9', issue: '3' },
];
const manuscript = lf('Tile note [@tile].', '', 'Card note [@card].', '', 'Unknown note [@missing-key].');
const absoluteLocal = p => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(p) : isAbsolute(p) && !p.startsWith('//');
const exePath = process.env.AIO_CITATION_PANDOC;
const scratch = process.env.AIO_CITATION_SCRATCH;
const opts = { skip: !exePath || !scratch ? 'Set AIO_CITATION_PANDOC and AIO_CITATION_SCRATCH to opt in to local native replay' : false };

let pinnedExe;
function selectedExecutable() {
  if (pinnedExe) return pinnedExe;
  assert.ok(absoluteLocal(exePath));
  const exe = realpathSync(exePath);
  const stat = lstatSync(exe);
  assert.ok(absoluteLocal(exe) && stat.isFile() && stat.size === 111305216, 'expected the pinned Windows Pandoc build');
  // Pandoc 2.12 --version consults the Windows user-data location; verify this build by bytes instead.
  assert.equal(hash(readFileSync(exe)), '5af6ac833cfd90bd7e810827cb96a41ee1071408180b08d5671ad5221d57deb5');
  return pinnedExe = exe;
}

function fixture(t, selectedRecords) {
  assert.ok(absoluteLocal(scratch));
  const exe = selectedExecutable(), base = realpathSync(scratch);
  assert.ok(absoluteLocal(base) && lstatSync(base).isDirectory());
  const cwd = mkdtempSync(join(base, 'citation-style-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const data = join(cwd, 'data');
  mkdirSync(data);
  const env = {
    PATH: dirname(exe), HOME: cwd, USERPROFILE: cwd, APPDATA: cwd, LOCALAPPDATA: cwd, XDG_DATA_HOME: cwd,
    TMP: cwd, TEMP: cwd, TMPDIR: cwd, LANG: 'C', LC_ALL: 'C',
    ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
  };
  const run = (...args) => {
    const result = spawnSync(exe, args, { cwd, env, shell: false, windowsHide: true, encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 });
    assert.ifError(result.error);
    return result;
  };
  writeFileSync(join(cwd, 'records.json'), JSON.stringify(selectedRecords));
  return (bytes, text, expected) => {
    if (expected !== undefined) verifyStyle(bytes, expected);
    writeFileSync(join(cwd, 'style.csl'), bytes);
    writeFileSync(join(cwd, 'manuscript.md'), text);
    return run('--data-dir', data, '-f', 'markdown', '-t', 'plain', '--wrap=none', '--citeproc', '--bibliography=records.json', '--csl=style.csl', 'manuscript.md');
  };
}
const body = result => {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.replace(/\r\n/g, '\n');
};

test('pin the exact bytes of each dated synthetic CSL revision', () => {
  assert.deepEqual({ authorYear: hash(authorYear), dated: hash(dated), numeric: hash(numeric) }, pin);
});

test('native CSL disambiguates both Quill works in text and references and leaves the unknown key unresolved', opts, t => {
  const render = fixture(t, records.slice(0, 2));
  const result = render(authorYear, manuscript, pin.authorYear);
  assert.equal(body(result), lf(
    'Tile note (Quill 2024b).', '', 'Card note (Quill 2024a).', '', 'Unknown note (missing-key?).', '',
    'Quill. 2024a. Amber card.', '', 'Quill. 2024b. Blue tile.',
  ));
  assert.match(result.stderr, /\[WARNING\] Citeproc: citation missing-key not found/);
});

test('native parser rejects truncated CSL and the replay gate rejects a renderable wrong edition', opts, t => {
  const render = fixture(t, records.slice(0, 2));
  const text = lf('Card note [@card].');
  // Bypass the byte pin for these negative controls only to isolate the actual parser check.
  const malformed = render(authorYear.replace('</style>', '</sty'), text);
  assert.notEqual(malformed.status, 0);
  assert.match(malformed.stderr, /^CiteprocXMLError: ParseError /);
  assert.equal(malformed.stdout, '');
  const otherEdition = authorYear.replace('author-year:1', 'author-year:2').replace('2026-01-01', '2026-02-01');
  assert.equal(body(render(otherEdition, text)), body(render(authorYear, text, pin.authorYear)));
  assert.throws(() => render(otherEdition, text, pin.authorYear), /style revision SHA-256 mismatch/);
});

test('native dated-style output matches the approved three-record reference and preflight warns only on missing issued', opts, t => {
  // For this fixture an issued year is required, but issue is optional. Keep missing values absent.
  const warnings = records.filter(record => !Number.isInteger(record.issued?.['date-parts']?.[0]?.[0]))
    .map(record => ({ key: record.id, warning: 'required-issued-year-missing' }));
  assert.deepEqual(warnings, [{ key: 'ruler', warning: 'required-issued-year-missing' }]);
  for (const { key, warning } of warnings) t.diagnostic(`Fixture preflight: ${key}: ${warning}`);
  assert.ok(!Object.hasOwn(records[0], 'issue') && !Object.hasOwn(records[2], 'issued'));
  const render = fixture(t, records);
  const result = render(dated, lf('Bench inventory [@card; @tile; @ruler].'), pin.dated);
  assert.equal(result.stderr, '');
  assert.equal(body(result), lf(
    'Bench inventory (Amber card; Blue tile; Copper ruler).', '',
    'Amber card. 7. 2024.', '', 'Blue tile. 8(2). 2024.', '', 'Copper ruler. 9(3).',
  ));
});

function reviewNumeric(held, fresh) {
  // Read only the exact plain-text shapes emitted by this tiny fixture.
  const uses = text => new Map([...text.matchAll(/^(Card|Tile) note \[(\d+)\]\.$/gm)].map(m => [m[1], Number(m[2])]));
  const references = text => new Set([...text.matchAll(/^\[\d+\] (Amber card|Blue tile)\.$/gm)].map(m => m[1]));
  const oldUses = uses(held), newUses = uses(fresh), heldRefs = references(held);
  assert.equal(oldUses.size, 2);
  assert.equal(newUses.size, 2);
  const findings = [];
  for (const [section, expected] of newUses) {
    const observed = oldUses.get(section);
    if (observed !== expected) findings.push({ kind: 'stale-first-use-number', section, observed, expected });
  }
  for (const title of references(fresh)) if (!heldRefs.has(title)) findings.push({ kind: 'missing-reference', title });
  return findings;
}

test('native numbered render after paragraph reordering detects stale first-use labels and an omitted reference', opts, t => {
  const render = fixture(t, records.slice(0, 2));
  const card = 'Card note [@card].', tile = 'Tile note [@tile].';
  const before = render(numeric, lf(card, '', tile), pin.numeric);
  const after = render(numeric, lf(tile, '', card), pin.numeric);
  assert.equal(before.stderr + after.stderr, '');
  const original = body(before), fresh = body(after);
  assert.equal(original, lf('Card note [1].', '', 'Tile note [2].', '', '[1] Amber card.', '', '[2] Blue tile.'));
  assert.equal(fresh, lf('Tile note [1].', '', 'Card note [2].', '', '[1] Blue tile.', '', '[2] Amber card.'));
  const [cardLine, tileLine, ...oldRefs] = original.trimEnd().split('\n\n');
  const staleCopy = lf(tileLine, '', cardLine, '', oldRefs[0]); // paragraph move with old labels and an omitted bibliography line
  assert.deepEqual(reviewNumeric(staleCopy, fresh), [
    { kind: 'stale-first-use-number', section: 'Tile', observed: 2, expected: 1 },
    { kind: 'stale-first-use-number', section: 'Card', observed: 1, expected: 2 },
    { kind: 'missing-reference', title: 'Blue tile' },
  ]);
  assert.deepEqual(reviewNumeric(fresh, fresh), []);
});

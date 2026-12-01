import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readingLedger } from '../../../skills/research-evidence-extraction/scripts/check-held-line-receipts.mjs';
import { closeReading } from '../../../skills/research-evidence-synthesis/scripts/check-held-evidence-review.mjs';

const owner = 'research-evidence-synthesis';
const script = 'check-held-evidence-review.mjs';
const installer = fileURLToPath(new URL('../../../bin/aio-deep-research.mjs', import.meta.url));
const held = (sourceId, text, version = 'r1') => ({
  sourceId, version, text, sha256: createHash('sha256').update(text).digest('hex'),
});
const charter = held('charter:annex', '﻿Café seats are open.\r\n Keep one seat in reserve. \n');
const handbook = held('handbook', 'The reserve seats are now open.');
const input = {
  readings: [
    { id: 'open', year: 1924, inference: 'Seats are open to readers.',
      passage: { source: charter, line: 1, quote: '﻿Café seats are open.' } },
    { id: 'reserve', year: 1924, inference: 'At least one seat remains reserved.',
      passage: { source: charter, line: 2, quote: ' Keep one seat in reserve. ' } },
  ],
  laterContext: { year: 1990, proposedInference: 'All seats were open in 1924.',
    passage: { source: handbook, line: 1, quote: handbook.text } },
};

const limit = 1024 * 1024;
const atLimit = 'é'.repeat(limit / 2);
const unicode = 'Replacement: �';
const cases = [
  ['BOM preserved', {}, null],
  ['CRLF and exact whitespace', input.readings[1].passage, null],
  ['non-ASCII identifier', { source: { ...charter, sourceId: 'café' } }, 'Invalid held text'],
  ['overlong version', { source: { ...charter, version: 'a'.repeat(129) } }, 'Invalid held text'],
  ['non-string text', { source: { ...charter, text: null } }, 'Invalid held text'],
  ['stale pin takes precedence over quote failure',
    { source: { ...charter, text: `${charter.text}\nChanged.` }, quote: 'wrong' }, 'Invalid or mismatched snapshot'],
  ['uppercase pin', { source: { ...charter, sha256: charter.sha256.toUpperCase() } }, 'Invalid or mismatched snapshot'],
  ['inclusive byte limit and no extra quote limit', { source: held('limit', atLimit), quote: atLimit }, null],
  ['over byte limit', { source: held('limit', `${atLimit}a`) }, 'Invalid or mismatched snapshot'],
  ['lone surrogate does not round-trip', { source: held('invalid', '\uD800'), quote: '\uD800' }, 'Held text must round-trip as UTF-8'],
  ['literal replacement character round-trips', { source: held('literal', unicode), quote: unicode }, null],
  ['BOM dropped', { quote: 'Café seats are open.' }, 'Expected exact held passage'],
  ['whitespace trimmed', { line: 2, quote: 'Keep one seat in reserve.' }, 'Expected exact held passage'],
  ['empty trailing line', { line: 3, quote: '' }, 'Expected exact held passage'],
  ['whitespace-only line', { source: held('blank', '  '), quote: '  ' }, 'Expected exact held passage'],
  ['non-string quote', { quote: null }, 'Expected exact held passage'],
  ['non-numeric line', { line: '1' }, 'Expected exact held passage'],
  ['zero line', { line: 0 }, 'Expected exact held passage'],
  ['fractional line', { line: 1.5 }, 'Expected exact held passage'],
  ['out-of-range line', { line: 4 }, 'Expected exact held passage'],
];

function witness({ source, line, quote }) {
  const [row] = readingLedger([{ source, availability: 'full-text', fields: { theme: { line, quote } } }]);
  if (!row.fields.theme.locator) throw new Error('Expected exact held passage');
  return row.fields.theme.locator;
}

function withPassage(passage) {
  // Use a distinct second source so successful line-2 cases do not collide.
  const other = held('other-charter', input.readings[1].passage.quote);
  return { ...input, readings: [
    { ...input.readings[0], passage },
    { ...input.readings[1], passage: { source: other, line: 1, quote: other.text } },
  ] };
}

test('synthesis exact locator matches extraction on held bytes and rejection errors', () => {
  for (const [label, overrides, error] of cases) {
    const passage = { ...input.readings[0].passage, ...overrides };
    const replay = () => closeReading(withPassage(passage)).interpretations[0].text;
    if (error) {
      const expected = { name: 'Error', message: error };
      assert.throws(() => witness(passage), expected, label);
      assert.throws(replay, expected, label);
    } else {
      assert.deepEqual(replay(), witness(passage), label);
    }
  }
});

const installedReplay = `
  import assert from 'node:assert/strict';
  import { readFileSync } from 'node:fs';
  import { pathToFileURL } from 'node:url';
  const installed = await import(pathToFileURL(process.argv[1]).href);
  assert.deepEqual(Object.keys(installed), [
    'capabilityBrief', 'closeReading', 'confidenceLedger', 'detailCoverage', 'policyBrief', 'publishedComparison',
  ]);
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const locator = ({ source: { sourceId, version, sha256 }, line, quote }) => ({ sourceId, version, sha256, line, quote });
  assert.deepEqual(installed.closeReading(input), {
    interpretations: input.readings.map(({ id, year, passage, inference }) => ({ id, primaryYear: year, text: locator(passage), inference })),
    context: { text: locator(input.laterContext.passage), year: 1990, role: 'later-context-only' },
    rejectedInference: { inference: input.laterContext.proposedInference, reason: 'later-context-does-not-establish-earlier-meaning' },
  });
  const passage = input.laterContext.passage;
  const check = (overrides, message) => assert.throws(() => installed.closeReading({
    ...input, laterContext: { ...input.laterContext, passage: { ...passage, ...overrides } },
  }), { name: 'Error', message });
  check({ quote: 'A different sentence.' }, 'Expected exact held passage');
  check({ source: { ...passage.source, text: passage.source.text + ' ' } }, 'Invalid or mismatched snapshot');
`;

test('selected synthesis install runs anchored readings and rejects bad quotes and pins', async t => {
  const project = await mkdtemp(join(tmpdir(), 'aio-synthesis-standalone-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  const run = (args, options) => {
    const result = spawnSync(process.execPath, args, { cwd: project, encoding: 'utf8', timeout: 30_000, ...options });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };
  run([installer, 'install', '--project', project, owner]);
  const skills = join(project, '.agents', 'skills');
  assert.deepEqual(await readdir(skills), [owner]);
  assert((await lstat(join(skills, owner))).isDirectory());
  const installed = join(skills, owner, 'scripts', script);
  assert((await lstat(installed)).isFile());
  assert.equal(run([installed]), '');
  assert.equal(run(['--input-type=module', '--eval', installedReplay, '--', installed], { input: JSON.stringify(input) }), '');
});

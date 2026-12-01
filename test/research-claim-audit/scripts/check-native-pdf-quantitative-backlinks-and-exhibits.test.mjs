import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join } from 'node:path';
import test from 'node:test';
import { auditFixture, fixtureRecords, makePdf, sha } from '../../../skills/research-claim-audit/scripts/check-native-pdf-quantitative-backlinks-and-exhibits.mjs';

const converter = process.env.AIO_TEST_PDFTOTEXT;
const pairedFixture = new URL('../../../skills/research-experiment-execution/assets/paired-fixture.json', import.meta.url);

test('native manuscript PDF: quantitative backlinks and exhibit discovery', {
  skip: !converter && 'Native observations open: select AIO_TEST_PDFTOTEXT',
}, async t => {
  assert.ok(isAbsolute(converter) && /^pdftotext(?:\.exe)?$/i.test(basename(converter)) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(converter)),
  'Select a trusted installed pdftotext using its local absolute executable path');
  assert.ok(statSync(converter).isFile(), 'Expected installed pdftotext executable');
  const cwd = mkdtempSync(join(tmpdir(), 'aio-claim-backlinks-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  const { pairs } = JSON.parse(readFileSync(pairedFixture, 'utf8'));
  // Repeat the last first-party pair so the mean visibly differs when rounded.
  const records = fixtureRecords([...pairs, pairs.at(-1)]);
  const pdf = makePdf(records);
  const native = spawnSync(converter, ['-layout', '-enc', 'UTF-8', '-eol', 'unix', '-', '-'], {
    cwd, shell: false, windowsHide: true, input: pdf, encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024,
  });
  assert.ifError(native.error);
  assert.equal(native.status, 0, native.stderr);
  const pageText = native.stdout.split('\f');
  assert.equal(pageText.pop()?.trim(), '');
  assert.equal(pageText.length, 2);
  const pages = pageText.map((body, i) => ({ page: i + 1, text: body.split('\n').map(s => s.trim()).join('\n').trim() }));
  const audit = auditFixture(pdf, pages, records);
  assert.equal(audit.pdfSha256, sha(pdf));
  const locator = (page, pattern) => {
    const match = pattern.exec(pages[page - 1].text);
    assert.ok(match, `Expected ${pattern} on physical page ${page}`);
    return { page, offset: match.index, excerpt: match[0] };
  };

  await t.test('e303f9680c4f: same pinned result, physical backlinks, missing formula, and separate gaps', () => {
    const { inputBytes, source, result, rerun } = records;
    const inputRevision = sha(inputBytes), codeRevision = sha(source);
    assert.deepEqual(result, { id: 'R1', inputRevision, codeRevision, differences: [2, -1, 2, 2],
      totalDifference: 5, pairCount: 4, meanDifference: 1.25, minDifference: -1, maxDifference: 2 });
    const { codeRevision: rerunRevision, ...rerunValues } = rerun;
    const { codeRevision: pinnedRevision, ...resultValues } = result;
    assert.notEqual(rerunRevision, pinnedRevision);
    assert.deepEqual(rerunValues, resultValues);
    const citedLines = [
      { line: 2, text: 'const differences = pairs.map(({ candidate, baseline }) => candidate - baseline);' },
      { line: 3, text: 'const totalDifference = differences.reduce((sum, difference) => sum + difference, 0);' },
      { line: 4, text: 'const pairCount = differences.length;' },
      { line: 5, text: 'const meanDifference = totalDifference / pairCount;' },
    ];
    const provenance = { resultId: 'R1', resultSha256: sha(JSON.stringify(result)), inputRevision, inputPointer: '/pairs', codeRevision };
    const validLink = { page: 1, destination: 'result-R1', targetPage: 2 };
    const brokenLink = { occurrenceId: 'F1', page: 1, object: 10, destination: 'result-absent', targetPage: null };
    const formula = locator(1, /^Formula F1: spread = maxDifference - minDifference$/m);
    assert.deepEqual(audit.rows, [
      { id: 'C1', locator: locator(1, /^C1 rounded mean: 1\.3 fixture units$/m), value: '1.3',
        link: { occurrenceId: 'C1', object: 8, ...validLink }, ...provenance,
        sourceLines: citedLines, resultPointer: '/meanDifference', lineage: 'rounded-1dp' },
      { id: 'T1', locator: locator(1, /^T1 mean difference +1\.25$/m), value: '1.25',
        link: { occurrenceId: 'T1', object: 9, ...validLink }, ...provenance,
        sourceLines: citedLines, resultPointer: '/meanDifference', lineage: 'exact' },
      { id: 'F1', locator: formula, value: 'spread = maxDifference - minDifference', link: brokenLink, ...provenance,
        sourceLines: [citedLines[0], { line: 6, text: 'const minDifference = Math.min(...differences);' },
          { line: 7, text: 'const maxDifference = Math.max(...differences);' }],
        operandPointers: ['/maxDifference', '/minDifference'], lineage: 'operands-only' },
    ]);
    assert.deepEqual(audit.findings, [
      { code: 'broken-pdf-backlink', id: 'F1', locator: formula, link: brokenLink },
      { code: 'formula-absent-from-pinned-code', id: 'F1', locator: formula, expression: 'maxDifference - minDifference' },
      { code: 'unmapped-primary-output', id: 'U1', locator: locator(2, /^U1 primary result: 73%$/m) },
      { code: 'stale-rerun', id: 'R1', inputRevision, recorded: rerunRevision, expected: pinnedRevision },
    ]);
  });

  await t.test('b2022e2be920: undeclared percentage and stale plot, without truth verdict', () => {
    const pct = locator(2, /73%/);
    const plot = locator(2, /\[Plot:P1\]/);
    assert.notEqual(records.plot.generatorRevision, records.currentGeneratorRevision);
    assert.deepEqual(audit.sweep, [
      { id: `p2:${pct.offset}`, page: 2, offset: pct.offset, code: 'undeclared-percentage', value: '73%' },
      { id: `p2:${plot.offset}`, page: 2, offset: plot.offset, code: 'stale-generator', plotId: 'P1',
        recorded: records.plot.generatorRevision, currentGeneratorRevision: records.currentGeneratorRevision },
    ]);
  });
});

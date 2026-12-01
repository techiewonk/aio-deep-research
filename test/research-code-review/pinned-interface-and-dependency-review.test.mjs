import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadFixture, compareInterfaces, threadHistory, compareDocumentation, compareDependencies,
  debtRegister, reviewScripts } from '../../skills/research-code-review/scripts/check-pinned-interface-and-dependency-review.mjs';
import { loadFixture as loadChange, replay } from '../../skills/research-code-review/scripts/check-performance-architecture-and-change-triage.mjs';

const fixture = loadFixture();

test('required-field and unit breaks are separate from a tolerant optional extension', () => {
  const { findings, unknown, rates } = compareInterfaces(fixture);
  const [removed, unit, added] = findings;
  assert.deepEqual(findings.map(row => [row.key, row.change, row.impact]), [
    ['shelf', 'removed-required', 'breaking'], ['duration', 'unit-changed', 'breaking'],
    ['label', 'added-optional', 'nonbreaking-for-tolerant-readers'],
  ]);
  for (const { locations } of findings) {
    assert.deepEqual(locations.map(x => x.revision), ['shelf-A', 'shelf-B']);
    locations.forEach(x => assert.match(x.sha256, /^[a-f0-9]{64}$/));
    assert.notEqual(locations[0].sha256, locations[1].sha256);
  }
  assert.ok(removed.locations[0].pointer.endsWith('/required/0'));
  assert.ok(added.locations[1].pointer.endsWith('/properties/label'));
  assert.ok(unit.locations.every(x => x.pointer.endsWith('/properties/duration/x-unit')));
  assert.deepEqual(unit.units, ['seconds', 'milliseconds']);
  assert.deepEqual(unit.affected, ['shelf-A#inventory.ipynb:cell-4']);
  assert.deepEqual(unknown, ['archive-reader']);
  assert.deepEqual(rates.map(x => [x.beforeValue, x.afterValue, x.disposition, x.consumer]), [
    [null, 0, 'invalid-input-masked-as-zero', 'shelf-B#inventory.ipynb:cell-6'],
    [0, 0, 'legitimate-zero', 'shelf-B#inventory.ipynb:cell-6'],
  ]);
  const retest = structuredClone(fixture);
  retest.rates[0].afterValue = null;
  assert.equal(compareInterfaces(retest).rates[0].disposition, 'not-classified');
});

test('a fresh follow-up is linked without erasing the stale anchor or granting readiness', () => {
  const specimen = loadChange();
  const { change } = replay(specimen);
  const [thread] = specimen.change.threads;
  const fresh = { thread: thread.id, head: change.head, anchor: 'estimate.mjs:7', pin: 'demo-follow-up#1', status: 'follow-up-open' };
  assert.deepEqual(threadHistory(thread, change.head, fresh), {
    id: 'thread-1', originalHead: 'demo-A', originalAnchor: 'estimate.mjs:5', proposedHead: 'demo-B',
    anchorStatus: 'stale', disposition: fresh, resolution: 'open',
  });
  for (const bad of [{ head: 'demo-A' }, { thread: 'other' }, { anchor: '' }, { pin: '' }]) {
    assert.equal(threadHistory(thread, change.head, { ...fresh, ...bad }).disposition, null);
  }
  assert.equal(change.required[0].status, 'stale');
  assert.equal(change.status, 'not-ready');
  assert.match(change.actions, /local draft only/);
});

// This intentionally faulty toy command is run in-process, not taken from the reviewed guide.
function toySummary(directory, { dryRun = false, format = 'compact' } = {}) {
  if (dryRun) writeFileSync(join(directory, 'preview.txt'), 'fictional shelf preview\n');
  return { format, entries: 3 };
}

test('documentation drift separates static references, observed toy behavior and unchecked scope', () => {
  // Isolate and remove only the directory allocated to this test.
  const directory = mkdtempSync(join(tmpdir(), 'shelf-doc-review-'));
  let observed;
  try {
    const before = readdirSync(directory);
    const output = toySummary(directory, { dryRun: true });
    observed = { revision: 'shelf-B', site: 'test/research-code-review/pinned-interface-and-dependency-review.test.mjs#toySummary',
      before, after: readdirSync(directory), format: output.format };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const report = compareDocumentation(fixture.docs, observed);
  assert.deepEqual(report.rows.map(r => [r.kind, r.guide, r.source, r.value]), [
    ['broken-anchor', 'shelf-B#guide.md:3', 'shelf-B#guide.md#heading-index', 'setup'],
    ['known-good-anchor', 'shelf-B#guide.md:4', 'shelf-B#guide.md:2', 'reading-counts'],
    ['obsolete-option', 'shelf-B#guide.md:5', 'shelf-B#cli.mjs:3', '--wide'],
    ['removed-output-key', 'shelf-B#guide.md:6', 'shelf-B#cli.mjs:8', 'count'],
  ]);
  assert.deepEqual(report.dryRun, { guide: 'shelf-B#guide.md:8', created: ['preview.txt'],
    observation: observed.site, status: 'contradicted' });
  assert.deepEqual(report.defaults, { documented: 'wide', guide: 'shelf-B#guide.md:7',
    help: ['compact', 'shelf-B#help.txt:4'], source: ['compact', 'shelf-B#cli.mjs:5'],
    observed: ['compact', observed.site], scope: 'isolated-no-override', status: 'documented-default-mismatch' });
  assert.equal(report.exampleExecution, 'not-run');
  assert.deepEqual(report.otherCommand, { id: 'summary --version', status: 'not-run' });
  assert.deepEqual(report.configuration, { path: 'shelf.conf', status: 'not-inspected' });
  assert.equal(compareDocumentation(fixture.docs, { ...observed, revision: 'shelf-A' }).dryRun.status, 'unassessed');
  assert.equal(compareDocumentation({ ...fixture.docs, helpDefault: 'wide' }, observed).defaults.status, 'unresolved');
});

test('direct caller impact and removed test edges stay separate from untested inferred relationships', () => {
  const result = compareDependencies(fixture.dependencies);
  assert.deepEqual(result.unchanged.map(x => [x.kind, x.from, x.to, x.sites]), [
    ['call', 'summary', 'estimate', ['shelf-A#summary.R:8', 'shelf-B#summary.R:8']],
    ['test', 'summary-test', 'estimate', ['shelf-A#summary-test.R:5', 'shelf-B#summary-test.R:5']],
  ]);
  assert.deepEqual(result.confirmedNewCallers.map(x => [x.from, x.to, x.location]),
    [['notebook', 'estimate', 'shelf-B#inventory.ipynb:cell-2']]);
  assert.deepEqual(result.removedTests.map(x => [x.from, x.location]), [['old-test', 'shelf-A#old-test.R:5']]);
  assert.deepEqual(result.uncertain.map(x => [x.from, x.to, x.disposition, x.coverage]), [
    ['callback', 'estimate', 'inferred', 'untested'], ['dynamic-entry', undefined, 'unknown', 'untested'],
  ]);
});

test('rebuild mismatch outranks cosmetic work; output parity does not close transition debt', () => {
  const rows = debtRegister(fixture.debt);
  assert.deepEqual(rows.map(x => [x.id, x.rank, x.status]), [
    ['lock', 1, 'open'], ['converter', 2, 'open'], ['cosmetic', 3, 'open'],
  ]);
  assert.deepEqual(rows[0].rebuild, { status: 'failed', reason: 'version-mismatch', required: '2', selected: '1' });
  assert.match(rows[0].closureCheck, /Pinned clean replay/);
  assert.equal(rows[1].recommendation, 'keep-with-follow-up');
  const corrected = structuredClone(fixture.debt);
  corrected.lock.locked = corrected.lock.required;
  assert.equal(debtRegister(corrected)[0].status, 'open');
  for (const replay of [{ head: 'shelf-A', clean: true }, { head: 'shelf-B', clean: false }]) {
    assert.equal(debtRegister({ ...corrected, replay: { ...replay, pin: corrected.lock.pin, result: 'passed' } })[0].status, 'open');
  }
  corrected.converter.after = [5];
  assert.equal(debtRegister(corrected)[1].recommendation, 'revert-pending-investigation');
});

test('script rollup counts only cited inspections, not runtime checks or uninspected helpers', () => {
  const { receipts: [estimate, format, helper], inspected, severity } = reviewScripts(fixture.scripts);
  assert.deepEqual(estimate.findings.map(x => [x.id, x.location]), [['hidden-global-state', 'shelf-B#estimate.R:3']]);
  assert.deepEqual([format.status, format.location, format.runtime], ['checked-clean', 'shelf-B#format.R:2', 'not-run']);
  assert.deepEqual(helper, { path: 'helper.R', status: 'uninspected', runtime: 'not-run' });
  assert.equal(inspected, 2);
  assert.deepEqual(severity, { blocking: 1, advisory: 0 });
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { fixtureBytes, replay } from '../../../skills/research-code-testing/scripts/check-mobile-empty-state-and-caution.mjs';

const checker = fileURLToPath(new URL('../../../skills/research-code-testing/scripts/check-mobile-empty-state-and-caution.mjs', import.meta.url));
const originalPin = 'f0c42f9a0d9f9e52e9eea332e837742f8b139322d53a8bf8d57f66fb2121b09e';
const retestPin = 'f858c31617a32474a0fe5423620bd3367b8151e70d46fc80375f7fdadd6ba72f';
const caution = 'Estimates have high uncertainty.';
const run = (...args) => spawnSync(process.execPath, [checker, ...args], {
  encoding: 'utf8', timeout: 10_000, maxBuffer: 16_384, windowsHide: true,
});

function expectZeroMatches(result) {
  assert.equal(result.initialFocus, '#filter');
  assert.equal(result.filterInput, 'no-such-creek');
  assert.deepEqual(result.initialRows, ['Creek A']);
  assert.deepEqual(result.filteredRows, []);
}

function expectKeyboardChart(result) {
  assert.deepEqual(result.chart, {
    locator: '#chart-data > summary', status: 'pass', steps: [
      { key: 'Tab', focus: '#chart-data > summary', chartOpen: false, filter: 'no-such-creek' },
      { key: 'Enter', focus: '#chart-data > summary', chartOpen: true, filter: 'no-such-creek' },
      { key: 'Enter', focus: '#chart-data > summary', chartOpen: false, filter: 'no-such-creek' },
    ],
  });
}

test('original acceptance: filtered empty state and narrow caution fail independently of chart keyboard pass', () => {
  const { fixtureSha256, narrow, wide } = replay('original');
  assert.equal(fixtureSha256, originalPin);
  assert.equal(narrow.width, 390);
  assert.equal(wide.width, 1024);
  expectZeroMatches(narrow);
  assert.deepEqual(narrow.explanation, { locator: '#empty-status', text: null, status: 'fail' });
  expectKeyboardChart(narrow);
  assert.deepEqual(wide.caution, { locator: '#uncertainty-note', declaredText: caution, shownText: caution, status: 'pass' });
  assert.deepEqual(narrow.caution, { locator: '#uncertainty-note', declaredText: caution, shownText: null, status: 'fail' });
});

test('active retest: correct empty-state explanation does not fix narrow caution', () => {
  const child = run('retest');
  assert.ifError(child.error);
  assert.equal(child.status, 0);
  assert.equal(child.stderr, '');
  const { build, fixtureSha256, evidence, browser, narrow } = JSON.parse(child.stdout);
  assert.equal(build, 'retest');
  assert.equal(fixtureSha256, retestPin);
  assert.equal(evidence, 'synthetic-component-model');
  assert.equal(browser, 'not-run');
  expectZeroMatches(narrow);
  assert.deepEqual(narrow.explanation, { locator: '#empty-status',
    text: 'No matching readings. Clear the filter to show all readings.', status: 'pass' });
  expectKeyboardChart(narrow);
  assert.deepEqual(narrow.caution, { locator: '#uncertainty-note', declaredText: caution, shownText: null, status: 'fail' });
});

test('consolidated acceptance: the narrow uncertainty note is hidden and Tab skips Clear filter', () => {
  const { fixtureSha256, narrow, wide } = replay('retest');
  assert.equal(fixtureSha256, retestPin);
  assert.equal(narrow.width, 390);
  assert.equal(wide.width, 1024);
  assert.equal(wide.caution.shownText, caution);
  assert.equal(narrow.caution.declaredText, caution);
  assert.equal(narrow.caution.shownText, null);
  expectKeyboardChart(narrow);
  assert.deepEqual(narrow.recovery, {
    locator: '#clear-filter', status: 'fail', rowsAfterEnter: [], steps: [
      { key: 'Tab', focus: '#after-results', chartOpen: false, filter: 'no-such-creek' },
      { key: 'Enter', focus: '#after-results', chartOpen: false, filter: 'no-such-creek' },
    ],
  });
  const reachable = {
    locator: '#clear-filter', status: 'pass', rowsAfterEnter: ['Creek A'], steps: [
      { key: 'Tab', focus: '#clear-filter', chartOpen: false, filter: 'no-such-creek' },
      { key: 'Enter', focus: '#clear-filter', chartOpen: false, filter: '' },
    ],
  };
  assert.deepEqual(wide.recovery, reachable);
  assert.deepEqual(replay('original').narrow.recovery, reachable);
});

test('only exact synthetic fixture bytes and named builds can produce evidence', () => {
  for (const [name, other] of [['original', 'retest'], ['retest', 'original']]) {
    assert.throws(() => replay(name, fixtureBytes(other)), /Synthetic fixture digest mismatch/);
    assert.throws(() => replay(name, `${fixtureBytes(name)} `), /Synthetic fixture digest mismatch/);
  }
  for (const args of [['../result.json'], ['constructor'], ['retest', 'extra']]) {
    const child = run(...args);
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /synthetic build/);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkNativeKeyboardFigure, keyboardFixtureHashes, optIn,
} from '../../../skills/research-figure-audit/scripts/check-native-observed-keyboard-figure.mjs';

const pinned = {
  ledger: 'c9096eb3c162e0f7b59bf6a9cc996b9c496e9e00e44f39280ac87a095c394db7',
  staticView: 'b1295de3d509c7a42019b67abd03834640b0c0f6c59a7ae3834b4a4b0a981e31',
  builds: {
    control: 'ee06e90763c94d1a17289129024826f0968c370b1f58711b05c0074760298aee',
    tooltip: '63eeba892daec7e1caa081cc5b4b2663e067f11e4695fecfc172e884a98c8720',
    stale: 'd11379a20b611ee6c1a03927609b91b58622ecfeef6704603ec3f0e97624af0b',
    start: 'ea623ff6b4ee82868edbb9d2989178389ff3abc27e647cb799f09b29efbbe35d',
  },
};
const paths = optIn.map(key => process.env[key]);
const startRows = ['P01 4 mm', 'P02 7 mm'];
const targetRows = ['P03 12 mm', 'P04 15 mm'];
const keyReplay = ['Tab', 'Tab', 'Enter', 'Tab'];

test('offline Chromium observes keyboard figure parity and rejects mismatched and stale replays', {
  skip: !paths.every(Boolean) && `Opt in with ${optIn.join(' and ')}`,
  timeout: 55000,
}, async t => {
  assert.deepEqual(keyboardFixtureHashes(), pinned, 'Frozen fixture bytes changed');
  const receipt = await checkNativeKeyboardFigure(...paths);
  t.diagnostic(JSON.stringify(receipt));
  assert.ok(receipt.product);
  assert.equal(receipt.ledgerSha256, pinned.ledger);
  assert.equal(receipt.staticViewSha256, pinned.staticView);
  assert.deepEqual(receipt.results.map(result => result.name), [
    'narrow-keyboard', 'narrow-hover', 'group-change', 'changed-tooltip', 'stale-alternate', 'wrong-start',
  ]);
  const [narrow, hover, wider, changedTip, stale, wrongStart] = receipt.results;
  assert.deepEqual(receipt.results.map(result => result.buildSha256), [
    pinned.builds.control, pinned.builds.control, pinned.builds.control,
    pinned.builds.tooltip, pinned.builds.stale, pinned.builds.start,
  ]);

  // 8c997d3eee6f / 5ca979db7366 / 7fd872123bad / 2aedbd3713a8
  for (const [run, width] of [[narrow, 320], [hover, 320], [wider, 360]]) {
    assert.equal(run.status, 'passed');
    assert.deepEqual(run.issues, []);
    assert.deepEqual(run.keys, run === hover ? keyReplay.slice(0, 3) : keyReplay);
    assert.deepEqual(run.focusPath, ['P01', 'P03']);
    assert.deepEqual(run.before.active, ['P01']);
    assert.deepEqual(run.before.fallback, startRows);
    assert.equal(run.before.caption, 'Lengths (mm) — P01');
    assert.deepEqual(run.after.active, ['P03']);
    assert.deepEqual(run.after.clicks, [{ id: 'P03', trusted: true, detail: 0 }]);
    assert.equal(run.after.focus, run === hover ? 'P03' : 'point');
    assert.equal(run.after.width, width);
    assert.equal(run.after.contentWidth, width);
    assert.equal(run.after.online, false);
    assert.equal(run.after.resources, 0);
    for (const panel of [run.after.a, run.after.b]) {
      assert.deepEqual(panel.map(point => [point.text, point.value, point.visible]), [
        ['P03 12 mm', 12, true], ['P04 15 mm', 15, true],
      ]);
    }
    assert.equal(run.after.caption, 'Lengths (mm) — P03');
    assert.equal(run.after.values, targetRows.join('; '));
    assert.equal(run.after.tooltip, targetRows[0]);
    assert.deepEqual(run.after.fallback, targetRows);
    assert.equal(run.after.staticVisible, true);
    assert.deepEqual(run.after.staticRows, targetRows);
  }
  assert.equal(changedTip.status, 'failed');
  assert.deepEqual(changedTip.issues, [{ id: 'tooltip-mismatch', actual: 'P03 99 mm', expected: 'P03 12 mm' }]);

  // 14550147daa2: actual stale values fail despite successful render and trusted selection.
  assert.equal(stale.status, 'failed');
  assert.deepEqual(stale.keys, keyReplay);
  assert.deepEqual(stale.after.a, narrow.after.a);
  assert.deepEqual(stale.after.b, narrow.after.b);
  assert.deepEqual(stale.after.clicks, narrow.after.clicks);
  assert.deepEqual(stale.issues, [{ id: 'alternate-view-values', actual: startRows, expected: targetRows }]);
  assert.equal(wrongStart.status, 'rejected');
  assert.deepEqual(wrongStart.keys, []);
  assert.deepEqual(wrongStart.before.clicks, []);
  assert.equal(wrongStart.after, undefined);
  assert.deepEqual(wrongStart.issues, [{ id: 'start-filter-mismatch', actual: ['P03'], expected: ['P01'] }]);
});

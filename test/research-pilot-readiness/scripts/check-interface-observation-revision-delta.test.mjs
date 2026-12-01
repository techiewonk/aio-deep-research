import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-pilot-readiness/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-interface-observation-revision-delta.mjs', bundle));
const guide = readFileSync(new URL('assets/interface-observation-revision-delta.md', bundle), 'utf8');
const examples = [...guide.matchAll(/^```json\r?\n([\s\S]*?)^```\s*$/gm)];
assert.equal(examples.length, 1);
const fixture = JSON.parse(examples[0][1]);
const scanner = { scannerId: 'simulated-interface-scanner', scannerRevision: 'scanner-r1', scopeId: 'en-fr-consent-flow-r1' };
const baselinePin = {
  buildId: 'consent-ui-r1', reportId: 'simulated-run-01', ...scanner,
  sha256: 'c3b06a7371f5226f273efe9a9166ef8e293f9b330096e415b0fea0d3a686c087',
};
const currentPin = {
  buildId: 'consent-ui-r2', reportId: 'simulated-run-02', ...scanner,
  sha256: 'afef4a692778d3f15f369c8524bd545ce46e7d792cb7785e75f19597c5a05064',
};
const name = {
  id: 'consent-continue-name', kind: 'accessible-name-mismatch', locale: 'en',
  locator: 'consent/continue-button', expected: 'Continue to questions', observed: 'Continue',
};
const clipped = {
  id: 'consent-decline-clipped', kind: 'clipped-consent', locale: 'fr',
  locator: 'consent/decline-choice (320px viewport)', expected: 'Refuser et quitter', observed: 'Refuser et qu…',
};
const status = {
  id: 'consent-saved-status', kind: 'unannounced-status', locale: 'en',
  locator: 'consent/confirmation-status', expected: 'Consent saved is announced',
  observed: 'Consent saved is visible but not announced by the simulated observer',
};

const run = input => spawnSync(process.execPath, [checker], {
  input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', timeout: 5_000,
});
const sha256 = text => createHash('sha256').update(text).digest('hex');
const row = (status, baseline, current) => ({ status, baseline, current });
const summarize = (pin, state = 'held') => ({ state, pin });
const receipt = (comparison, baseline, current, observations) => ({
  kind: 'synthetic-interface-observation-revision-delta', schemaVersion: 1,
  comparison, baseline, current, observations,
});
function ok(input) {
  const result = run(input);
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}
function rejected(input, error) {
  const result = run(input);
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), error);
}
function repin(side, changes = {}) {
  const { observations, ...identity } = { ...JSON.parse(side.reportJson), ...changes };
  const reportJson = JSON.stringify({ ...identity, observations });
  return { pin: { ...identity, sha256: sha256(reportJson) }, reportJson };
}

test('held reports preserve exact build, scanner, report and observation evidence', () => {
  assert.equal(sha256(fixture.baseline.reportJson), baselinePin.sha256);
  assert.equal(sha256(fixture.current.reportJson), currentPin.sha256);
  assert.deepEqual(ok(examples[0][1]), receipt('compared', summarize(baselinePin), summarize(currentPin), [
    row('persistent', name, name),
    row('no-longer-observed', clipped, null),
    row('newly-observed', null, status),
  ]));
});

test('unavailable reports leave deltas unknown in either direction or on both sides', () => {
  const missingBaseline = { ...fixture.baseline, reportJson: null };
  const missingCurrent = { ...fixture.current, reportJson: null };
  assert.deepEqual(ok({ ...fixture, current: missingCurrent }),
    receipt('unknown', summarize(baselinePin), summarize(currentPin, 'unknown'), [
      row('unknown', name, null), row('unknown', clipped, null),
    ]));
  assert.deepEqual(ok({ ...fixture, baseline: missingBaseline }),
    receipt('unknown', summarize(baselinePin, 'unknown'), summarize(currentPin), [
      row('unknown', null, name), row('unknown', null, status),
    ]));
  assert.deepEqual(ok({ ...fixture, baseline: missingBaseline, current: missingCurrent }),
    receipt('unknown', summarize(baselinePin, 'unknown'), summarize(currentPin, 'unknown'), []));
});

test('a held empty report means no longer observed, not unknown or verified fixed', () => {
  const current = repin(fixture.current, { observations: [] });
  assert.deepEqual(ok({ ...fixture, current }), receipt('compared', summarize(baselinePin), summarize(current.pin), [
    row('no-longer-observed', name, null), row('no-longer-observed', clipped, null),
  ]));
});

test('the same observation ID in a different locale is not a persistent match', () => {
  const frenchName = { ...name, locale: 'fr', expected: 'Continuer vers les questions', observed: 'Continuer' };
  const current = repin(fixture.current, { observations: [frenchName] });
  assert.deepEqual(ok({ ...fixture, current }), receipt('compared', summarize(baselinePin), summarize(current.pin), [
    row('no-longer-observed', name, null), row('newly-observed', null, frenchName),
    row('no-longer-observed', clipped, null),
  ]));
});

test('altered report bytes and misbound identities are refused instead of treated as absent', () => {
  rejected({ ...fixture, current: { ...fixture.current, reportJson: fixture.current.reportJson + ' ' } },
    'current: report bytes do not match the pin or exceed 64 KiB.');
  rejected({ ...fixture, current: { ...fixture.current, pin: { ...currentPin, buildId: 'consent-ui-r3' } } },
    'current: expected a canonical synthetic report matching the pinned identity.');
});

test('different scopes and scanner revisions are not evidence of a build delta', () => {
  const error = 'Use distinct builds and report IDs with the same scanner revision and observation scope.';
  for (const changes of [{ scopeId: 'english-only' }, { scannerRevision: 'scanner-r2' },
    { scannerId: 'different-scanner' }, { buildId: baselinePin.buildId }, { reportId: baselinePin.reportId }]) {
    rejected({ ...fixture, current: repin(fixture.current, changes) }, error);
  }
});

test('ambiguous and oversized synthetic reports are refused', () => {
  const wrongKind = { ...name, kind: 'unannounced-status' };
  rejected({ ...fixture, current: repin(fixture.current, { observations: [name, name] }) },
    'current: duplicate observation ID and locale.');
  rejected({ ...fixture, current: repin(fixture.current, { observations: [wrongKind] }) },
    'Observation kind changed for the same ID and locale.');
  rejected({ ...fixture, current: repin(fixture.current, {
    observations: Array.from({ length: 65 }, (_, index) => ({ ...name, id: `observation-${index}` })),
  }) }, 'current: expected a canonical synthetic report matching the pinned identity.');
  rejected(JSON.stringify(fixture).replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1'),
    'Comparison input contains a duplicate JSON key.');
});

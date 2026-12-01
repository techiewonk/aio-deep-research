import assert from 'node:assert/strict';
import test from 'node:test';
import { consumersOf, coverage, digest, inventory, invariantBlockers, reviewSlice, snapshot } from '../../../skills/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.mjs';

// Inert mixed-language snapshots of a fictional classroom report. No imports below execute.
const base = {
  'catalog.json': '{"entry":"classroom.mjs","external":["old-lesson.ipynb"]}',
  'classroom.mjs': 'import { mean, legacyMean } from "./totals.mjs";',
  'totals.mjs': 'export function mean(scores) { return total(scores) / scores.length; }\nexport const legacyMean = mean;\nexport const scoreMean = mean;',
  'labels.txt': 'Draft',
  'csv.mjs': 'import { scoreMean } from "./totals.mjs";',
  'table.mjs': 'import "./csv.mjs";',
  'weighted-table.mjs': 'import { scoreMean } from "./totals.mjs";',
  'plot-a.mjs': 'import "./table.mjs";',
  'plot-b.mjs': 'import "./table.mjs";',
  'field.mjs': 'export const scoreField = "score";',
  'unrelated.mjs': 'export const heading = "Classroom";',
  'cycle-a.py': 'import cycle_b\nimport math\nif __name__ == "__main__": pass',
  'cycle-b.py': 'import cycle_a\nimportlib.import_module(module_name)',
  'lesson.ipynb': JSON.stringify({ cells: [{ source: 'import "./classroom.mjs";' }] }),
  'old-lesson.ipynb': JSON.stringify({ cells: [{ source: 'import { legacyMean } from "./totals.mjs";' }] }),
  'draft-lesson.ipynb': 'declared consumer; notebook source and run inputs unavailable',
};
const head = {
  ...base,
  'classroom.mjs': 'import { scoreMean } from "./totals.mjs";',
  'totals.mjs': 'import { scoreField } from "./field.mjs";\nexport function scoreMean(scores) { return total(scores) / scores.filter(isRecorded).length; }\nexport const legacyMean = scoreMean;',
  'field.mjs': 'export const scoreField = "recordedScore";',
  'labels.txt': 'Final',
};
const at = (path, line = 1) => ({ path, line, text: head[path].split('\n')[line - 1] });
const edge = (from, to, line) => ({ kind: 'internal', at: at(from, line), to });
const entries = [
  { kind: 'declared', path: 'classroom.mjs', language: 'JavaScript', at: at('catalog.json') },
  { kind: 'inferred', path: 'cycle-a.py', language: 'Python', at: at('cycle-a.py', 3) },
];
const edges = [
  edge('classroom.mjs', 'totals.mjs'), edge('totals.mjs', 'field.mjs'), edge('csv.mjs', 'totals.mjs'),
  edge('table.mjs', 'csv.mjs'), edge('weighted-table.mjs', 'totals.mjs'), edge('plot-a.mjs', 'table.mjs'),
  edge('plot-b.mjs', 'table.mjs'), edge('lesson.ipynb', 'classroom.mjs'), edge('old-lesson.ipynb', 'totals.mjs'),
  edge('cycle-a.py', 'cycle-b.py'), edge('cycle-b.py', 'cycle-a.py'),
  { kind: 'external', at: at('cycle-a.py', 2), reference: 'math' },
  { kind: 'unresolved', at: at('cycle-b.py', 2) },
];

test('mixed-language inventory pins locations and does not guess a dynamic target', () => {
  const topology = inventory(head, entries, edges);
  assert.equal(topology.revision, snapshot(head));
  assert.equal(JSON.parse(head['catalog.json']).entry, entries[0].path);
  assert.deepEqual(topology.entries.map(({ kind, language }) => [kind, language]), [['declared', 'JavaScript'], ['inferred', 'Python']]);
  assert.match(entries[1].at.text, /__main__/);
  assert.deepEqual(topology.cycles, [['cycle-a.py', 'cycle-b.py', 'cycle-a.py']]);
  assert.deepEqual(topology.unresolved, [{ kind: 'unresolved', at: at('cycle-b.py', 2) }]);
  assert.equal(topology.edges.find((item) => item.kind === 'external').reference, 'math');
  assert.throws(() => inventory({ ...head, 'cycle-b.py': '' }, entries, edges), /stale location/);
});

const fixture = Object.freeze([2, null, 4]);
const fixtureSha = digest(JSON.stringify(fixture));
const sum = (values) => values.reduce((acc, score) => acc + (score ?? 0), 0);
const baseMean = (values) => sum(values) / values.length;
const headMean = (values) => sum(values) / values.filter((value) => value !== null).length;
const command = 'node --test test/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.test.mjs';
function meanReceipt(revision, evaluate, consumer) {
  const actual = evaluate(fixture);
  try {
    assert.equal(actual, 3); // the two recorded scores sum to 6
    return { revision, consumer, fixture: fixtureSha, outcome: 'pass', assertion: 'mean = 3', command, actual };
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
    return { revision, consumer, fixture: fixtureSha, outcome: 'assertion-fail', assertion: 'mean = 3', command, actual };
  }
}

test('base failure, head pass and suite pass do not cover unexercised consumers', () => {
  const topology = inventory(head, entries, edges);
  assert.match(base['totals.mjs'], /function mean\(/);
  assert.match(head['totals.mjs'], /function scoreMean\(/);
  const rename = consumersOf(topology, { path: 'totals.mjs', precision: 'symbol', before: 'mean', after: 'scoreMean' });
  assert.equal(rename.status, 'mapped-path-candidates');
  for (const id of ['classroom.mjs', 'csv.mjs', 'weighted-table.mjs']) {
    assert.ok(rename.candidates.some(({ consumer, kind }) => consumer === id && kind === 'direct'));
  }
  const transitive = consumersOf(topology, { path: 'field.mjs', precision: 'symbol', before: 'score', after: 'recordedScore' }).candidates;
  assert.ok(transitive.some((row) => row.consumer === 'totals.mjs' && row.kind === 'direct'));
  for (const id of ['table.mjs', 'plot-a.mjs', 'plot-b.mjs', 'lesson.ipynb']) {
    assert.ok(transitive.some(({ consumer, kind }) => consumer === id && kind === 'transitive'));
  }
  assert.deepEqual(consumersOf(topology, { path: 'labels.txt', precision: 'file-only' }), { status: 'unknown', manualDispositionRequired: true });
  assert.equal(base['lesson.ipynb'], head['lesson.ipynb']);

  const revision = topology.revision;
  // Exercise the entry and table calculations in-process, not a native CLI or export run.
  const commandResult = (scores) => headMean(scores);
  const tableResult = (scores) => ({ mean: headMean(scores) }).mean;
  const before = meanReceipt(snapshot(base), baseMean, 'classroom.mjs');
  const after = meanReceipt(revision, commandResult, 'classroom.mjs');
  assert.deepEqual([before.outcome, before.actual, after.outcome, after.actual], ['assertion-fail', 2, 'pass', 3]);
  assert.notEqual(before.revision, after.revision);
  assert.equal(before.fixture, after.fixture);
  assert.equal(before.assertion, after.assertion);
  const suite = [after.outcome === 'pass', tableResult(fixture) === 3, headMean([0, 2]) === 1, headMean([4, 4]) === 4];
  assert.ok(suite.every(Boolean), 'the scoped in-process suite passes');

  const internalLegacyUsers = Object.entries(head).filter(([path, text]) => path.endsWith('.mjs') && path !== 'totals.mjs' && text.includes('legacyMean'));
  assert.equal(internalLegacyUsers.length, 0);
  assert.match(head['old-lesson.ipynb'], /legacyMean/);
  const candidates = [
    { id: 'classroom.mjs', required: true },
    { id: 'csv.mjs', required: true, check: 'missing-value export compatibility' },
    { id: 'table.mjs', required: true, reviewDepth: 'independent table check' },
    { id: 'weighted-table.mjs', required: true, reviewDepth: 'independent table check', reason: 'no fixture' },
    { id: 'plot-a.mjs', required: true },
    { id: 'plot-b.mjs', required: true, rollback: 'incompatible inputs' },
    { id: 'lesson.ipynb', required: true, check: 'notebook regression' },
    { id: 'draft-lesson.ipynb', required: true, status: 'inaccessible', reason: 'candidate run inputs unavailable' },
    { id: 'old-lesson.ipynb', required: true, check: 'compatibility and migration', removal: 'deferred' },
    { id: 'uninspected-lesson.ipynb', required: true, status: 'hypothesis' },
    { id: 'unrelated.mjs', required: true, status: 'excluded', evidenceRevision: revision, evidence: at('unrelated.mjs').text },
  ];
  const delivery = coverage(revision, candidates, [before, after, meanReceipt(revision, tableResult, 'table.mjs')]);
  const row = (id) => delivery.rows.find((item) => item.id === id);
  assert.equal(row('classroom.mjs').disposition, 'verified');
  assert.equal(row('table.mjs').disposition, 'verified');
  assert.equal(row('csv.mjs').disposition, 'unrun');
  assert.equal(row('weighted-table.mjs').disposition, 'unrun');
  assert.equal(row('plot-a.mjs').disposition, 'unrun');
  assert.equal(row('plot-b.mjs').rollback, 'incompatible inputs');
  assert.equal(row('lesson.ipynb').disposition, 'unrun');
  assert.equal(row('draft-lesson.ipynb').disposition, 'inaccessible');
  assert.equal(row('old-lesson.ipynb').removal, 'deferred');
  assert.equal(row('uninspected-lesson.ipynb').disposition, 'hypothesis');
  assert.equal(row('unrelated.mjs').disposition, 'excluded');
  assert.deepEqual(delivery.blockers, ['csv.mjs', 'weighted-table.mjs', 'plot-a.mjs', 'plot-b.mjs', 'lesson.ipynb', 'draft-lesson.ipynb', 'old-lesson.ipynb', 'uninspected-lesson.ipynb']);
  assert.deepEqual(coverage(snapshot(base), candidates, [after]).blockers, candidates.map(({ id }) => id));
});

test('a skipped sole exclusion assertion and a missing return-type assertion both block', () => {
  const binding = [{ id: 'exclude-unsubmitted', assertion: 'excluded row absent' }, { id: 'return-contract', assertion: 'returns number' }];
  const checks = [
    { rule: 'exclude-unsubmitted', assertion: 'excluded row absent', status: 'skipped' },
    { rule: 'return-contract', assertion: 'value coerces to 3', status: 'passed' },
    { rule: 'other', assertion: 'suite smoke', status: 'passed' },
  ];
  assert.deepEqual(invariantBlockers(binding, checks), ['exclude-unsubmitted', 'return-contract']);
  assert.deepEqual(invariantBlockers(binding, [...checks, ...binding.map(({ id, assertion }) => ({ rule: id, assertion, status: 'passed' }))]), []);
});

test('B clears against A and flags the replayed A edit against the original base', () => {
  const afterA = { ...base, 'labels.txt': 'Interim' };
  const afterB = { ...afterA, 'unrelated.mjs': 'export const heading = "Classroom summary";' };
  const good = reviewSlice(afterA, afterA, afterB, ['unrelated.mjs'], ['labels.txt']);
  const stale = reviewSlice(afterA, base, afterB, ['unrelated.mjs'], ['labels.txt']);
  assert.deepEqual(good, { base: snapshot(afterA), head: snapshot(afterB), changed: ['unrelated.mjs'], unexpected: [], missing: [], replayed: [], wrongBase: false, clear: true });
  assert.equal(stale.clear, false);
  assert.equal(stale.wrongBase, true);
  assert.deepEqual(stale.replayed, ['labels.txt']);
});

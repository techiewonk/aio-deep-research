import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const coverage = new URL('../../../skills/research-manuscript-drafting/scripts/check-frozen-section-citation-coverage.mjs', import.meta.url);
const preflight = new URL('../../../skills/research-bibliography-management/scripts/citation-key-preflight.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => `${JSON.stringify(value, null, 2)}\n`;
const version = (kind, fields) => ({ schemaVersion: 1, kind, ...fields });
const cite = (key, locator, judgment = 'direct') => ({ key, locator, judgment });
const h3 = (h3Id, chapterId, hook, intendedClaim, allowedKeys, citations, suggestedKeys = []) =>
  ({ h3Id, chapterId, hook, intendedClaim, allowedKeys, citations, suggestedKeys });

function fixture(t, keys, sections) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-frozen-citations-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const corpus = encode(version('frozen-citation-corpus', { citationKeys: keys }));
  const corpusPin = sha(corpus);
  const plan = value => encode(version('frozen-section-citation-plan', { corpusSha256: corpusPin, sections: value }));
  const original = plan(sections);
  const review = (approvedPlan, decision = 'accepted', reviewedCorpus = corpusPin) => encode(version('frozen-section-citation-review', {
    corpusSha256: reviewedCorpus, planSha256: sha(approvedPlan), reviewerId: 'local-reviewer', decision,
  }));
  const approval = review(original);
  function run(script, leadingArgs, rows) {
    const inputs = rows.map(([name, bytes, pin]) => {
      const path = join(dir, name);
      writeFileSync(path, bytes);
      return { path, bytes, pin: pin ?? sha(bytes) };
    });
    const result = spawnSync(process.execPath, [fileURLToPath(script), ...leadingArgs,
      ...inputs.flatMap(({ path, pin }) => [path, pin])], { encoding: 'utf8', timeout: 10000 });
    if (result.error) throw result.error;
    for (const { path, bytes } of inputs) assert.deepEqual(readFileSync(path), Buffer.from(bytes));
    return result;
  }
  return { corpus, corpusPin, plan, original, review, approval,
    check(planBytes = original, reviewBytes = approval, options = {}) {
      return run(coverage, [], [['corpus.json', options.corpus ?? corpus, options.corpusPin ?? corpusPin],
        ['plan.json', planBytes, options.planPin], ['review.json', reviewBytes, options.reviewPin]]);
    },
    preflight(used) {
      const usage = encode({ schemaVersion: 1, citationKeys: used });
      const receipt = encode({ schemaVersion: 1, inputSha256: corpusPin, bibtexSha256: sha('synthetic export'),
        status: 'round-trip-preserved', keyMap: keys.map((citationKey, i) => {
          const keptId = `paper-${i}`;
          return { citationKey, keptId, sourceIds: [keptId] };
        }), findings: [], limits: 'Synthetic key-map fixture only.' });
      return run(preflight, ['manifest'], [['usage.json', usage], ['bibliography.json', receipt]]);
    },
  };
}

function report(result, code) {
  assert.equal(result.status, code, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function refuse(result, diagnostic) {
  assert.equal(result.status, 2, result.stdout || result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

const count = () => h3('blue-count', 'inventory', 'Read the blue shelf', 'There are four blue blocks.',
  ['BlueLog'], [cite('BlueLog', 'folio 2')]);
const compare = () => h3('compare-counts', 'inventory', 'Compare the shelves', 'The amber shelf has fewer blocks than the blue shelf.',
  ['BlueLog'], [cite('BlueLog', 'folio 2', 'indirect')]);
const missing = () => h3('amber-count', 'inventory', 'Count the amber blocks', 'There are two amber blocks.', [], []);
const find = (result, section) => result.sections.find(row => row.h3Id === section.h3Id);

// Original acceptance cases: each asserts its own observable, independently of scope revocation.
test('exact H3 approval stales on a hook-only edit, a scope-only edit, or a combined revision', t => {
  const a = count();
  const f = fixture(t, ['BlueLog', 'AmberLog'], [a]);
  const base = report(f.check(), 0);
  assert.equal(base.sections[0].draftClearance, true);
  for (const delta of [{ hook: 'Return to the blue shelf' }, { allowedKeys: ['BlueLog', 'AmberLog'] }]) {
    const revision = f.plan([{ ...a, ...delta }]);
    const row = report(f.check(revision), 1).sections[0];
    assert.deepEqual(row.blockers, ['stale-review']);
    assert.equal(row.draftClearance, false);
    assert.equal(report(f.check(revision, f.review(revision)), 0).sections[0].draftClearance, true);
  }
  const combined = f.plan([{ ...a, hook: 'Count both shelves', citations: [...a.citations, cite('AmberLog', 'folio 6')] }]);
  const row = report(f.check(combined), 1).sections[0];
  assert.deepEqual(row.blockers, ['stale-review', 'citation-scope-violation']);
  assert.deepEqual(row.scopeViolations, [{ key: 'AmberLog', locator: 'folio 6', code: 'out-of-scope-key' }]);
});

test('mixed scope preserves valid partial evidence and the unsupported intended comparison', t => {
  const comparison = compare();
  comparison.citations.push(cite('AmberLog', 'folio 6'));
  const f = fixture(t, ['BlueLog', 'AmberLog'], [comparison]);
  const row = report(f.check(), 1).sections[0];
  assert.deepEqual(row.indirect, [{ key: 'BlueLog', locator: 'folio 2' }]);
  assert.deepEqual(row.direct, []);
  assert.equal(row.intendedClaim, 'The amber shelf has fewer blocks than the blue shelf.');
  assert.equal(row.evidence, 'indirect');
  assert.equal(row.route, 'verify-or-narrow');
  assert.equal(row.draftClearance, false);
  assert.deepEqual(row.scopeViolations, [{ key: 'AmberLog', locator: 'folio 6', code: 'out-of-scope-key' }]);
});

test('pre-prose routing separates adequate, indirect, and absent evidence', t => {
  const f = fixture(t, ['BlueLog'], [count(), compare(), missing()]);
  const result = report(f.check(), 1);
  assert.equal(result.reviewCurrent, true);
  assert.deepEqual(result.sections.map(({ evidence, route, draftClearance, blockers }) => [evidence, route, draftClearance, blockers]), [
    ['direct', 'bind', true, []], ['indirect', 'verify-or-narrow', false, ['direct-support-required']],
    ['absent', 'block', false, ['direct-support-required']],
  ]);
});

test('two modules: unused, misaligned, and under-supported are separate; global preflight does not assess alignment', t => {
  const a = count();
  const timing = h3('measure-delay', 'timing-module', 'Time the bell', 'The bell rings after ten seconds.',
    ['PaintCard'], [cite('PaintCard', 'swatch 4', 'misaligned')]);
  const f = fixture(t, ['BlueLog', 'PaintCard', 'SpareNote'], [a, timing]);
  const global = report(f.preflight(['BlueLog', 'PaintCard']), 0);
  assert.equal(global.claimSupport, 'not-assessed');
  const result = report(f.check(), 1);
  assert.deepEqual(result.unusedKeys, ['SpareNote']);
  assert.deepEqual(global.unused.map(row => row.citationKey), result.unusedKeys);
  assert.equal(find(result, a).draftClearance, true);
  const row = find(result, timing);
  assert.deepEqual(row.misaligned, [{ key: 'PaintCard', locator: 'swatch 4' }]);
  assert.deepEqual(row.scopeViolations, []);
  assert.deepEqual(row.blockers, ['misaligned-citation', 'direct-support-required']);
  assert.equal(row.evidence, 'absent');
  assert.equal(row.draftClearance, false);
});

const chapterKeys = ['BlueLog', 'ShelfCard', 'BellLog', 'DialCard', 'ClockNote'];
function chapterSections() {
  return [count(), h3('inventory-total', 'inventory', 'Read the ledger', 'There are six blocks on the two shelves.',
    ['BlueLog', 'ShelfCard'], [cite('BlueLog', 'folio 4'), cite('ShelfCard', 'row 8')]),
  h3('bell-order', 'chronology', 'Order the rings', 'The bell rang first.', ['BellLog', 'DialCard', 'ClockNote'],
    [cite('BellLog', 'row 2', 'indirect'), cite('DialCard', 'fig. A', 'indirect'), cite('ClockNote', 'line 1', 'indirect')])];
}

test('five held papers: count unique direct and indirect sources by chapter and preserve the exact corpus revision', t => {
  const f = fixture(t, chapterKeys, chapterSections());
  const result = report(f.check(), 1);
  assert.deepEqual(result.chapters, [
    { chapterId: 'inventory', directKeys: ['BlueLog', 'ShelfCard'], indirectKeys: [], indirectOnly: false },
    { chapterId: 'chronology', directKeys: [], indirectKeys: ['BellLog', 'DialCard', 'ClockNote'], indirectOnly: true },
  ]);
  assert.deepEqual(result.pins, { corpus: f.corpusPin, plan: sha(f.original), review: sha(f.approval) });
  assert.deepEqual(result.unusedKeys, []);
  const changedCorpus = f.corpus.trim();
  refuse(f.check(undefined, undefined, { corpus: changedCorpus }), /Corpus: SHA-256 pin mismatch/);
  refuse(f.check(undefined, undefined, { corpus: changedCorpus, corpusPin: sha(changedCorpus) }), /pinned corpus revision/);
});

function reuseSections() {
  return [count(), ...[3, 7].map(n => h3(`ledger-${n}`, 'inventory', `Read folio ${n}`, `Folio ${n} records one empty box.`,
    ['BlueLog'], [cite('BlueLog', `folio ${n}`)])), { ...missing(), suggestedKeys: ['AmberLog'] }];
}

test('one reused source retains all three H3 locators; an uncovered H3 has a read-only suggestion', t => {
  const f = fixture(t, ['BlueLog', 'AmberLog'], reuseSections());
  const result = report(f.check(), 1);
  assert.deepEqual(result.repeatedSources, [{ key: 'BlueLog', locations: [
    ['blue-count', 'folio 2'], ['ledger-3', 'folio 3'], ['ledger-7', 'folio 7'],
  ].map(([h3Id, locator]) => ({ chapterId: 'inventory', h3Id, locator, judgment: 'direct', inScope: true })) }]);
  const uncovered = find(result, missing());
  assert.deepEqual(uncovered.suggestedKeys, ['AmberLog']);
  assert.deepEqual(uncovered.direct, []);
  assert.equal(uncovered.evidence, 'absent');
  assert.equal(uncovered.draftClearance, false);
  assert.deepEqual(result.unusedKeys, ['AmberLog']);
  assert.deepEqual(report(f.check(), 1), result);
});

// Consolidated acceptance: exercise the same invariant separately on each original fixture shape.
for (const [name, makeRows, keys, target, added, locator] of [
  ['hook', () => [count()], ['BlueLog', 'AmberLog'], 0, 'AmberLog', 'folio 6'],
  ['binding', () => [compare()], ['BlueLog', 'AmberLog'], 0, 'AmberLog', 'folio 6'],
  ['routing', () => [count(), compare(), missing()], ['BlueLog', 'AmberLog'], 0, 'AmberLog', 'folio 6'],
  ['module', () => [count(), h3('measure-delay', 'timing-module', 'Time the bell', 'The bell rings after ten seconds.',
    [], [])], ['BlueLog', 'PaintCard', 'SpareNote'], 1, 'PaintCard', 'swatch 4'],
  ['chapter', chapterSections, chapterKeys, 0, 'BellLog', 'row 2'],
  ['reuse/allocation', reuseSections, ['BlueLog', 'AmberLog'], 3, 'AmberLog', 'folio 6'],
]) {
  test(`consolidated (${name}): stale and fresh exact reviews cannot clear a held out-of-scope citation`, t => {
    const rows = makeRows();
    const f = fixture(t, keys, rows);
    const row = rows[target];
    row.hook += ' — revised';
    row.citations.push(cite(added, locator, name === 'module' ? 'misaligned' : 'direct'));
    row.suggestedKeys = row.suggestedKeys.filter(key => key !== added);
    const revised = f.plan(rows);
    const stale = report(f.check(revised), 1);
    const fresh = report(f.check(revised, f.review(revised)), 1);
    assert.equal(stale.reviewCurrent, false);
    assert.equal(fresh.reviewCurrent, true);
    assert.equal(fresh.reviewDecision, 'accepted');
    assert.ok(find(stale, row).blockers.includes('stale-review'));
    assert.ok(!find(fresh, row).blockers.includes('stale-review'));
    for (const result of [stale, fresh]) {
      const rejected = find(result, row);
      assert.equal(rejected.draftClearance, false);
      assert.ok(rejected.blockers.includes('citation-scope-violation'));
      assert.deepEqual(rejected.scopeViolations, [{ key: added, locator, code: 'out-of-scope-key' }]);
      assert.ok(!rejected.direct.some(occurrence => occurrence.key === added));
    }
  });
}

test('newly allocated support clears only after a scoped, direct declaration and current acceptance', t => {
  const a = { ...missing(), suggestedKeys: ['AmberLog'] };
  const f = fixture(t, ['AmberLog'], [a]);
  const allocated = { ...a, allowedKeys: ['AmberLog'], suggestedKeys: [] };
  const scopedOnly = f.plan([allocated]);
  assert.equal(report(f.check(scopedOnly, f.review(scopedOnly)), 1).sections[0].evidence, 'absent');
  const bound = f.plan([{ ...allocated, citations: [cite('AmberLog', 'folio 6')] }]);
  assert.equal(report(f.check(bound), 1).sections[0].draftClearance, false);
  for (const decision of ['pending', 'declined']) {
    assert.deepEqual(report(f.check(bound, f.review(bound, decision)), 1).sections[0].blockers, ['accepted-review-required']);
  }
  assert.equal(report(f.check(bound, f.review(bound)), 0).sections[0].draftClearance, true);
});

test('strict local parsing and independent byte pins fail closed', t => {
  const a = count();
  const f = fixture(t, ['BlueLog'], [a]);
  refuse(f.check(f.original.trim(), f.approval, { planPin: sha(f.original) }), /Plan: SHA-256 pin mismatch/);
  refuse(f.check(f.original, f.approval.trim(), { reviewPin: sha(f.approval) }), /Review: SHA-256 pin mismatch/);
  assert.deepEqual(report(f.check(f.original, f.review(f.original, 'accepted', 'a'.repeat(64))), 1).sections[0].blockers, ['stale-review']);
  refuse(f.check(f.original.replace('"hook":', '"h\\u006fok": "replacement", "hook":')), /duplicate JSON member/);
  refuse(f.check(f.plan([{ ...a, approved: true }])), /Invalid H3 fields/);
  refuse(f.check(f.plan([a, a])), /duplicate H3/);
  refuse(f.check(f.plan([{ ...a, citations: [...a.citations, ...a.citations] }])), /duplicate key and locator/);
  refuse(f.check(f.plan([{ ...a, citations: [cite('BlueLog', 'folio 2', 'maybe')] }])), /Invalid citation occurrence/);
  refuse(f.check(f.plan([{ ...a, citations: [cite('BlueLog', '\ud800')] }])), /Invalid citation occurrence/);
  refuse(f.check(f.plan([{ ...a, allowedKeys: ['Unknown'] }])), /distinct held keys/);
  refuse(f.check(f.plan([{ ...a, suggestedKeys: ['BlueLog'] }])), /not already cited/);
  const unheld = f.plan([{ ...a, citations: [cite('blueLog', 'folio 2')] }]);
  const row = report(f.check(unheld, f.review(unheld)), 1).sections[0];
  assert.deepEqual(row.scopeViolations, [{ code: 'unheld-key', key: 'blueLog', locator: 'folio 2' }]);
  assert.deepEqual(row.direct, []);
  refuse(f.check(Buffer.from([0xff])), /invalid UTF-8/);
  refuse(f.check(`﻿${f.original}`), /Invalid JSON/);
  refuse(f.check(`${'['.repeat(9)}0${']'.repeat(9)}`), /JSON nesting exceeds/);
  refuse(f.check(' '.repeat(64 * 1024 + 1)), /at most 64 KiB/);
});

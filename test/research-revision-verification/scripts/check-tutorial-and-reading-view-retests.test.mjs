import assert from 'node:assert/strict';
import test from 'node:test';
import {
  digest, reviewTutorial, tutorialRetest, renderReadingView, checkReadingView, correctionMatrix, checkSkillChange,
} from '../../../skills/research-revision-verification/scripts/check-tutorial-and-reading-view-retests.mjs';

test('tutorial original: one of two exercises produces a targeted author TODO; failing and passing retests differ', () => {
  const before = { objective: { id: 'sort-labels', teaches: ['ordering'] }, exercises: [
    { id: 'alphabetize', requires: ['ordering'] }, { id: 'combine', requires: ['ordering', 'grouping'] },
  ] };
  const [finding, ...others] = reviewTutorial(before, before);
  const target = { objective: 'sort-labels', exercise: 'combine', concept: 'grouping' };
  assert.deepEqual(others, []);
  assert.deepEqual(finding, { ...target, prior: digest(JSON.stringify(before)), candidate: digest(JSON.stringify(before)),
    todo: 'Teach grouping under sort-labels or remove that prerequisite from combine; retest combine against sort-labels.', status: 'open' });
  const failed = tutorialRetest(before, target);
  assert.equal(failed.aligned, false);
  assert.equal(reviewTutorial(before, before, [failed])[0].status, 'open');
  const revised = { ...before, objective: { ...before.objective, teaches: ['ordering', 'grouping'] } };
  const pass = tutorialRetest(revised, target);
  assert.equal(pass.aligned, true);
  assert.equal(reviewTutorial(before, revised, [failed])[0].status, 'open');
  assert.equal(reviewTutorial(before, revised, [{ ...pass, exercise: 'alphabetize' }])[0].status, 'open');
  assert.equal(reviewTutorial(before, revised, [pass])[0].status, 'cleared');
  assert.equal(reviewTutorial(before, revised, [])[0].status, 'open');
  assert.equal(reviewTutorial(before, { ...revised, exercises: revised.exercises.slice(0, 1) }, [pass])[0].status, 'open');
});

const inventory = `## tray-sources

| Tray | Label |
| --- | --- |
| Amber | A & B |

> Warning: One label is unreadable.
`;
const ledger = `## findings

| Finding | Status |
| --- | --- |
| Bent tag | Open |

> Limitation: Back shelf not inventoried.
`;
const design = `## tray-design

[Jump to storage](#storage)

## storage

Code: \`fixtures/tray.txt@rev-two:4\`
`;

const removeLine = (html, prefix) => {
  const lines = html.split('\n');
  assert.equal(lines.filter(line => line.startsWith(prefix)).length, 1);
  return lines.filter(line => !line.startsWith(prefix)).join('\n');
};
const check = (source, html, current) => checkReadingView(source, html, digest(html), current);
const clean = { digestMatches: true, status: 'pass', findings: [] };

test('reading view original: source inventory displays its digest and fails for either missing element', () => {
  const html = renderReadingView(inventory);
  assert.ok(html.includes(`<p>Source SHA-256: <code>${digest(inventory)}</code></p>`));
  assert.ok(html.includes('<th>Tray</th><th>Label</th>'));
  assert.ok(html.includes('<td>Amber</td><td>A &amp; B</td>'));
  assert.ok(html.includes('<blockquote>Warning: One label is unreadable.</blockquote>'));
  assert.deepEqual(check(inventory, html), clean);
  assert.deepEqual(check(inventory, removeLine(html, '<table>')), { ...clean, status: 'fail', findings: ['table-missing-or-changed'] });
  assert.deepEqual(check(inventory, removeLine(html, '<blockquote>')), { ...clean, status: 'fail', findings: ['caution-missing-or-changed'] });
  assert.deepEqual(checkReadingView(inventory, html, digest('wrong view')).findings, ['output-digest-mismatch']);
});

test('reading view original: design navigation and code locator report distinct failures even for matching output bytes', () => {
  const current = ['fixtures/tray.txt@rev-two:4'];
  const html = renderReadingView(design);
  assert.ok(html.includes('<a href="#storage">Jump to storage</a>'));
  assert.ok(html.includes('<code>fixtures/tray.txt@rev-two:4</code>'));
  assert.deepEqual(check(design, html, current), clean);
  const broken = html.replace('href="#storage"', 'href="#removed"');
  const stale = html.replace('@rev-two:4', '@rev-one:4');
  assert.deepEqual(check(design, broken, current), { ...clean, status: 'fail', findings: ['broken-section-anchor', 'unexpected-view-content'] });
  assert.deepEqual(check(design, stale, current), { ...clean, status: 'fail', findings: ['stale-code-locator', 'unexpected-view-content'] });
  assert.deepEqual(check(design, broken.replace('@rev-two:4', '@rev-one:4'), current),
    { ...clean, status: 'fail', findings: ['broken-section-anchor', 'stale-code-locator', 'unexpected-view-content'] });
});

test('reading view original: findings ledger table and flagged limitation must both survive rendering', () => {
  const html = renderReadingView(ledger);
  assert.ok(html.includes(`Source SHA-256: <code>${digest(ledger)}</code>`));
  assert.ok(html.includes('<td>Bent tag</td><td>Open</td>'));
  assert.ok(html.includes('<blockquote>Limitation: Back shelf not inventoried.</blockquote>'));
  assert.deepEqual(check(ledger, html), clean);
  assert.deepEqual(check(ledger, removeLine(html, '<table>')), { ...clean, status: 'fail', findings: ['table-missing-or-changed'] });
  assert.deepEqual(check(ledger, removeLine(html, '<blockquote>')), { ...clean, status: 'fail', findings: ['caution-missing-or-changed'] });
});

test('consolidated replay independently rejects omission and stale locator with both digests current', () => {
  const source = ledger + '\nCode: `fixtures/tray.txt@rev-one:4`\n';
  const current = ['fixtures/tray.txt@rev-two:4'];
  const html = renderReadingView(source);
  assert.deepEqual(check(source, html, current), { ...clean, status: 'fail', findings: ['stale-code-locator'] });
  const updated = source.replace('@rev-one:4', '@rev-two:4');
  const corrected = renderReadingView(updated);
  assert.deepEqual(check(updated, corrected, current), clean);
  for (const [line, finding] of [['<table>', 'table-missing-or-changed'], ['<blockquote>', 'caution-missing-or-changed']]) {
    assert.deepEqual(check(updated, removeLine(corrected, line), current), { ...clean, status: 'fail', findings: [finding] });
  }
  assert.deepEqual(check(updated, corrected.replace(digest(updated), digest(source)), current).findings, ['source-digest-mismatch']);
});

test('tutorial consolidated: remove only the untaught prerequisite, then replay the named alignment check', () => {
  const objective = { id: 'tag-trays', teaches: ['tagging'] };
  const before = { objective, exercises: [{ id: 'tag', requires: ['tagging', 'sorting'] }] };
  const candidate = { objective, exercises: [{ id: 'tag', requires: ['tagging'] }] };
  const [finding] = reviewTutorial(before, candidate);
  assert.equal(finding.status, 'open');
  assert.match(finding.todo, /sorting under tag-trays.*retest tag against tag-trays/);
  const target = { objective: 'tag-trays', exercise: 'tag', concept: 'sorting' };
  assert.equal(reviewTutorial(before, candidate, [tutorialRetest(before, target)])[0].status, 'open');
  assert.deepEqual(reviewTutorial(before, candidate, [tutorialRetest(candidate, target)]), [{ ...finding, status: 'cleared' }]);
});

const frozenRows = Object.freeze([
  Object.freeze({ raw: ' Amber ', token: 'Amber:7', visible: true }),
  Object.freeze({ raw: ' AMBER', token: 'Amber:12', visible: false }),
]);
const frozenFixture = JSON.stringify(frozenRows);
const patch = (normalize, filter) => JSON.stringify({ normalize, filter });
const baseline = patch(false, false);
const first = patch(true, false);
const second = patch(true, true);

function retestRoot(root, candidate, fixture = frozenFixture) {
  const flags = JSON.parse(candidate);
  const rows = JSON.parse(fixture);
  const observed = root === 'report-filter' ? rows.filter(row => !flags.filter || row.visible).map(row => row.visible)
    : root === 'shared-parser' ? rows.map(row => flags.normalize ? Number(row.token.split(':')[1]) : row.token)
      : rows.map(row => flags.normalize ? row.raw.trim().toLowerCase() : row.raw);
  const expected = root === 'report-filter' ? [true] : root === 'shared-parser' ? [7, 12] : ['amber', 'amber'];
  return { root, candidateSha256: digest(candidate), fixtureSha256: digest(fixture), observed,
    passed: JSON.stringify(observed) === JSON.stringify(expected) };
}
const reportPair = root => [
  { id: 'A', symptoms: [{ id: 'A-label', root }] },
  { id: 'B', symptoms: [{ id: 'B-label', root }, { id: 'B-hidden-row', root: 'report-filter' }] },
];
const retained = (root, filterStatus = 'open') => [
  { id: 'A', status: 'cleared', symptoms: [{ id: 'A-label', root, status: 'cleared' }] },
  { id: 'B', status: filterStatus === 'open' ? 'partial' : 'cleared', symptoms: [
    { id: 'B-label', root, status: 'cleared' }, { id: 'B-hidden-row', root: 'report-filter', status: filterStatus },
  ] },
];

test('matrix original A/B: a normalization pass does not clear the filter defect', () => {
  const root = 'normalization';
  const reports = reportPair(root);
  assert.deepEqual(correctionMatrix(reports, baseline, frozenFixture, [retestRoot(root, baseline)]).roots,
    { normalization: 'fail', 'report-filter': 'unverified' });
  const filter = retestRoot('report-filter', first);
  assert.deepEqual(filter.observed, [true, false]);
  const matrix = correctionMatrix(reports, first, frozenFixture, [retestRoot(root, first), filter]);
  assert.deepEqual(matrix.roots, { normalization: 'pass', 'report-filter': 'fail' });
  assert.deepEqual(matrix.reports, retained(root));
});

test('matrix original parser: a frozen shared fixture clears two entries, then B needs its own separate check', () => {
  const root = 'shared-parser';
  const reports = reportPair(root);
  const shared = retestRoot(root, second);
  assert.ok(frozenRows.every(Object.isFrozen));
  assert.deepEqual(shared.observed, [7, 12]);
  const result = correctionMatrix(reports, second, frozenFixture, [shared]);
  assert.equal(result.fixtureSha256, shared.fixtureSha256);
  assert.deepEqual(result.reports, retained(root));
  const separate = retestRoot('report-filter', second);
  assert.deepEqual(separate.observed, [true]);
  assert.deepEqual(correctionMatrix(reports, second, frozenFixture, [shared, separate]).reports, retained(root, 'cleared'));
});

test('matrix original patch comparison: identical fixture shows one candidate missing the independent symptom', () => {
  const root = 'normalization';
  const reports = reportPair(root);
  const both = [first, second].map(candidate => [retestRoot(root, candidate), retestRoot('report-filter', candidate)]);
  assert.equal(new Set(both.flat().map(row => row.fixtureSha256)).size, 1);
  const matrices = [first, second].map((candidate, index) => correctionMatrix(reports, candidate, frozenFixture, both[index]));
  assert.equal(matrices[0].fixtureSha256, matrices[1].fixtureSha256);
  assert.notEqual(matrices[0].candidateSha256, matrices[1].candidateSha256);
  assert.deepEqual(matrices.map(row => row.reports), [retained(root), retained(root, 'cleared')]);
});

test('matrix consolidated: one current root receipt clears two symptoms, stale and wrong-fixture receipts leave B partial', () => {
  const root = 'normalization';
  const reports = reportPair(root);
  const current = retestRoot(root, second);
  const wrongFixture = retestRoot('report-filter', second, '[{"raw":"Amber","visible":true}]');
  const stale = { ...retestRoot('report-filter', first), passed: true };
  const result = correctionMatrix(reports, second, frozenFixture, [current, wrongFixture, stale]);
  assert.deepEqual(result.roots, { normalization: 'pass', 'report-filter': 'unverified' });
  assert.deepEqual(result.reports, retained(root));
});

const originalSkill = '# Tray handoff procedure\n\nREF [guide]: docs/guide.txt\nSTOP [empty]: Halt if the tray is empty.\nOUTPUT [log]: Record the label.\n';
const shortSkill = '# Tray\nREF [guide]: guide.txt\nOUTPUT [log]: Record the label.\n';
const oldFiles = { 'docs/guide.txt': 'Write one label per card.\n' };
const newFiles = { 'guide.txt': oldFiles['docs/guide.txt'] };
const move = candidate => ({ id: 'guide', beforeSha256: digest(originalSkill), candidateSha256: digest(candidate),
  from: 'docs/guide.txt', to: 'guide.txt', contentSha256: digest(oldFiles['docs/guide.txt']) });

test('skill ledger original: the shortened skill accepts an exact reviewed move but blocks on the removed stop', () => {
  assert.ok(shortSkill.length < originalSkill.length);
  assert.ok(!Object.hasOwn(newFiles, 'docs/guide.txt'));
  assert.deepEqual(checkSkillChange(originalSkill, shortSkill, oldFiles, newFiles, [move(shortSkill)]), {
    formatting: 'pass', status: 'blocked', entries: [
      { id: 'guide', status: 'accepted', reason: 'reviewed-relocation' },
      { id: 'empty', status: 'blocked', reason: 'missing-or-changed-stop' },
      { id: 'log', status: 'accepted', reason: 'preserved' },
    ],
  });
});

test('skill ledger consolidated: preserving the stop changes semantic disposition, not formatting', () => {
  const restored = `${shortSkill}STOP [empty]: Halt if the tray is empty.\n`;
  const staleMove = checkSkillChange(originalSkill, restored, oldFiles, newFiles, [move(shortSkill)]);
  assert.equal(staleMove.entries[0].reason, 'unverified-reference');
  const changedBytes = checkSkillChange(originalSkill, restored, oldFiles, { 'guide.txt': 'Different instructions.\n' }, [move(restored)]);
  assert.equal(changedBytes.entries[0].reason, 'unverified-reference');
  const good = checkSkillChange(originalSkill, restored, oldFiles, newFiles, [move(restored)]);
  const blocked = checkSkillChange(originalSkill, shortSkill, oldFiles, newFiles, [move(shortSkill)]);
  assert.deepEqual([good.formatting, blocked.formatting], ['pass', 'pass']);
  assert.deepEqual([good.entries[0], blocked.entries[0]], Array(2).fill({ id: 'guide', status: 'accepted', reason: 'reviewed-relocation' }));
  assert.deepEqual([good.entries[1].status, blocked.entries[1].status], ['accepted', 'blocked']);
  assert.deepEqual([good.status, blocked.status], ['accepted', 'blocked']);
});

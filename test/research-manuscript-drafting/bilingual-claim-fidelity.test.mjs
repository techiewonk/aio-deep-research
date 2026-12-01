import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-copyedit-claim-scope.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const prefix = '# Synthetic\n## Results\n';
const zh = '在 本次试验中，值得注意的是，据说，平均处理用时缩短了 0.2 秒（95% 区间：−0.6 至 0.2 秒）[@toy-zh]。关于这一点，队列长度可能与平均处理用时相关。值得注意的是，设计不能排除排班变化。';
const en = 'In this trial it is worth noting that, according to some, mean processing time was 0.2 seconds lower (95% interval: −0.6 to 0.2 seconds) [@toy-en]; queue length could correlate with mean processing time. It is worth noting that the design cannot rule out a staffing change.';
const disclosure = '## Disclosure\n作者保留内容责任；本示例模拟自动语言编辑辅助。\nThe authors retain responsibility; this example simulates automated copyediting assistance.\n';
const source = Buffer.from(`${prefix}${zh}\n\n${en}\n${disclosure}`);
// Freeze the byte coordinate system used in the worked example.
assert.equal(sha(source), 'ea7e8790110471071dc5401e2e411f2ed13a4c6c89fcf50893af4ada8f6e3473');
const resultsSpan = { start: Buffer.byteLength(prefix), end: source.length - Buffer.byteLength(disclosure) };

function proposal(id, before, after) {
  const start = source.indexOf(before);
  assert.ok(start >= 0 && start === source.lastIndexOf(before), `nonunique or absent anchor: ${id}`);
  return { id, start, end: start + Buffer.byteLength(before), before, after, decision: 'approved' };
}

const grammar = [
  proposal('zh-space', '在 本次试验中，', '在本次试验中，'),
  proposal('en-comma', 'In this trial ', 'In this trial, '),
];
const style = [
  proposal('zh-filler', '值得注意的是，据说，', ''),
  proposal('zh-transition', '关于这一点，', '此外，'),
  proposal('zh-repeat', '值得注意的是，设计', '设计'),
  proposal('en-filler', 'it is worth noting that, according to some, ', ''),
  proposal('en-repeat', 'It is worth noting that the design', 'The design'),
];

// These are prepared review labels, not inferences from the checker. Each pair
// below is run as two independent proposals against the same frozen source.
const regressions = [
  ['altered-hedge', '可能与平均处理用时相关', '确实与平均处理用时相关', 'could correlate', 'does correlate'],
  ['lost-unit', '0.2 秒（', '0.2（', '0.2 seconds lower', '0.2 lower'],
  ['changed-citation', '[@toy-zh]', '[@wrong-zh]', '[@toy-en]', '[@wrong-en]', true],
  ['lost-interval', '（95% 区间：−0.6 至 0.2 秒）', '', ' (95% interval: −0.6 to 0.2 seconds)', '', true],
  ['flipped-direction', '缩短了', '延长了', 'seconds lower', 'seconds higher'],
  ['weakened-limitation', '设计不能排除排班变化', '设计可排除大多数排班变化', 'the design cannot rule out a staffing change', 'the design rules out most staffing changes'],
  ['strengthened-association', '可能与平均处理用时相关', '决定平均处理用时', 'could correlate with mean processing time', 'determines mean processing time'],
  ['flipped-negation', '不能排除', '能排除', 'cannot rule out', 'can rule out'],
  ['moved-citation', '[@toy-zh]。关于这一点，队列长度可能与平均处理用时相关', '。关于这一点，队列长度可能与平均处理用时相关[@toy-zh]',
    ' [@toy-en]; queue length could correlate with mean processing time', '; queue length could correlate with mean processing time [@toy-en]'],
];

function verify(t, edits, substantiveIds = []) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-bilingual-fidelity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ordered = [...edits].sort((a, b) => a.start - b.start);
  const pieces = [];
  let cursor = 0;
  let delta = 0;
  const meaningDecisions = ordered.map(edit => {
    assert.ok(edit.start >= cursor);
    assert.equal(source.subarray(edit.start, edit.end).toString('utf8'), edit.before);
    const replacement = Buffer.from(edit.after);
    const claimStart = edit.start + delta;
    pieces.push(source.subarray(cursor, edit.start), replacement);
    delta += replacement.length - (edit.end - edit.start);
    cursor = edit.end;
    const decision = { editId: edit.id, reviewerId: 'fixture-reviewer', meaning: 'wording-only' };
    return substantiveIds.includes(edit.id) ? { ...decision, meaning: 'substantive', claimId: edit.id, claimStart } : decision;
  });
  const candidate = Buffer.concat([...pieces, source.subarray(cursor)]);
  const worklist = JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist',
    sourceSha256: sha(source), candidateSha256: sha(candidate), edits: ordered });
  const scope = JSON.stringify({ schemaVersion: 1, kind: 'copyedit-claim-scope', sourceSha256: sha(source),
    worklistSha256: sha(worklist), resultsSpan, meaningDecisions });
  const inputs = [source, candidate, Buffer.from(worklist), Buffer.from(scope)];
  const paths = ['source.md', 'candidate.md', 'worklist.json', 'scope.json'].map(name => join(dir, name));
  paths.forEach((path, i) => writeFileSync(path, inputs[i]));
  const result = spawnSync(process.execPath, [checker, ...paths], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  if (result.error) throw result.error;
  assert.equal(result.stderr, '');
  assert.ok(result.stdout, 'expected a structured report');
  paths.forEach((path, i) => assert.deepEqual(readFileSync(path), inputs[i]));
  const report = JSON.parse(result.stdout);
  assert.equal(report.sourceSha256, sha(source));
  assert.equal(report.candidateSha256, sha(candidate));
  assert.equal(report.worklistSha256, sha(worklist));
  assert.equal(report.scopeSha256, sha(scope));
  if (!ordered.some(edit => edit.start >= resultsSpan.end)) {
    assert.equal(candidate.subarray(-Buffer.byteLength(disclosure)).toString('utf8'), disclosure);
  }
  return { exit: result.status, report, candidate: candidate.toString('utf8') };
}

for (const edit of grammar) {
  test(`accepts independent grammar-only control: ${edit.id}`, t => {
    const { exit, report } = verify(t, [edit]);
    assert.equal(exit, 0);
    assert.equal(report.status, 'checks-passed');
    assert.deepEqual(report.findings, []);
    assert.deepEqual(report.copyedit.findings, []);
  });
}

test('accepts bilingual framing and transition edits without changing claim or disclosure bytes', t => {
  const { exit, report, candidate } = verify(t, [...grammar, ...style]);
  assert.equal(exit, 0);
  assert.equal(report.status, 'checks-passed');
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.copyedit.findings, []);
  assert.equal(candidate, `${prefix}在本次试验中，平均处理用时缩短了 0.2 秒（95% 区间：−0.6 至 0.2 秒）[@toy-zh]。此外，队列长度可能与平均处理用时相关。设计不能排除排班变化。\n\nIn this trial, mean processing time was 0.2 seconds lower (95% interval: −0.6 to 0.2 seconds) [@toy-en]; queue length could correlate with mean processing time. The design cannot rule out a staffing change.\n${disclosure}`);
});

const finding = (code, { id: editId, start, end }, extra = {}) => ({ code, editId, start, end, ...extra });
const needsSupport = edit => finding('current-claim-support-needed', edit, { claimId: edit.id, reviewStatus: 'not-recorded' });

for (const [issue, zhBefore, zhAfter, enBefore, enAfter, literalChange] of regressions) {
  for (const [lang, before, after] of [['zh', zhBefore, zhAfter], ['en', enBefore, enAfter]]) {
    const edit = proposal(`${lang}-${issue}`, before, after);
    test(`routes ${edit.id} to substantive review at its source byte range`, t => {
      const { exit, report } = verify(t, [...grammar, edit], [edit.id]);
      assert.equal(exit, 1);
      assert.equal(report.status, 'not-ready');
      assert.deepEqual(report.findings, [needsSupport(edit)]);
      assert.deepEqual(report.copyedit.findings, literalChange ? [
        { code: 'protected-tokens-changed', editId: edit.id },
        { code: 'protected-document-tokens-changed' },
      ] : []);
    });
  }
}

test('reports two separate findings when one English sentence hardens the hedge and loses the measured unit', t => {
  const unit = proposal('en-lost-unit', '0.2 seconds lower', '0.2 lower');
  const hedge = proposal('en-altered-hedge', 'could correlate', 'does correlate');
  const { exit, report } = verify(t, [...grammar, unit, hedge], [unit.id, hedge.id]);
  assert.equal(exit, 1);
  assert.equal(report.status, 'not-ready');
  assert.deepEqual(report.findings, [needsSupport(unit), needsSupport(hedge)]);
  assert.deepEqual(report.copyedit.findings, []);
});

test('does not let a copyedit label authorize deleting the assistance disclosure', t => {
  const edit = proposal('remove-assistance', disclosure.slice('## Disclosure\n'.length), '');
  const { exit, report } = verify(t, [edit]);
  assert.equal(exit, 1);
  assert.deepEqual(report.findings, [finding('edit-outside-results-scope', edit)]);
});

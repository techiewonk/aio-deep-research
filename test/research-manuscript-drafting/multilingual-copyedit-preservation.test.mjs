import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-copyedit-claim-scope.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const header = '# Synthetic\n## Results\n';
const footer = '\n## Notes\nUnchanged.\n';

function span(text, literal) {
  const bytes = Buffer.from(text);
  const start = bytes.indexOf(literal);
  assert.ok(start >= 0 && start === bytes.lastIndexOf(literal), `expected unique anchor: ${literal}`);
  return { start, end: start + Buffer.byteLength(literal), before: literal };
}

function reviewCase(t, body) {
  const source = `${header}${body}${footer}`;
  const sourceSha256 = sha(source);
  const { start, end } = span(source, body);
  const dir = mkdtempSync(join(tmpdir(), 'aio-multilingual-copyedit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = ['source.md', 'candidate.md', 'worklist.json', 'scope.json'].map(name => join(dir, name));
  const propose = (id, before, after, decision = 'approved') => ({ id, ...span(source, before), after, decision });

  function run(expectedBody, proposals, { protect, substantive } = {}) {
    const candidate = `${header}${expectedBody}${footer}`;
    const candidateSha256 = sha(candidate);
    const edits = [...proposals].sort((a, b) => a.start - b.start);
    const worklist = JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256, candidateSha256, edits,
      ...(protect === undefined ? {} : { protectedSpan: span(source, protect) }) });
    const meaningDecisions = edits.filter(edit => edit.decision === 'approved').map(edit => {
      const decision = { editId: edit.id, reviewerId: 'synthetic-editor', meaning: 'wording-only' };
      return edit.id === substantive ? { ...decision, meaning: 'substantive', claimId: edit.id,
        claimStart: span(candidate, edit.after).start } : decision;
    });
    const worklistSha256 = sha(worklist);
    const scope = JSON.stringify({ schemaVersion: 1, kind: 'copyedit-claim-scope', sourceSha256, worklistSha256,
      resultsSpan: { start, end }, meaningDecisions });
    const inputs = [source, candidate, worklist, scope].map(text => Buffer.from(text));
    paths.forEach((path, i) => writeFileSync(path, inputs[i]));
    const child = spawnSync(process.execPath, [tool, ...paths], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (child.error) throw child.error;
    assert.equal(child.stderr, '');
    const report = JSON.parse(child.stdout);
    assert.deepEqual([report.sourceSha256, report.candidateSha256, report.worklistSha256, report.scopeSha256],
      [sourceSha256, candidateSha256, worklistSha256, sha(scope)]);
    paths.forEach((path, i) => assert.deepEqual(readFileSync(path), inputs[i]));
    return { exit: child.status, report, candidate };
  }
  return { source, propose, run };
}

function passes({ exit, report }) {
  assert.equal(exit, 0);
  assert.equal(report.status, 'checks-passed');
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.copyedit.findings, []);
}

test('Korean: formalize the register and reject four independent protected-span changes', t => {
  const body = '모래빛 연구소는 “예비 관찰”이라고 기록했어요. 차이는 1.4초였고, 개선을 시사할 수 있다.';
  const corrected = '모래빛 연구소는 “예비 관찰”이라고 기록했다. 차이는 1.4초였고, 개선을 시사할 수 있다.';
  const { propose, run } = reviewCase(t, body);
  const register = propose('ko-register', '기록했어요', '기록했다');
  for (const [id, before, after, changesToken] of [
    ['name', '모래빛 연구소', '모래별 연구소', false],
    ['quotation', '“예비 관찰”', '“최종 관찰”', false],
    ['estimate', '1.4초', '1.9초', true],
    ['hedge', '개선을 시사할 수 있다', '개선을 입증한다', false],
  ]) {
    passes(run(corrected, [register], { protect: before }));
    const change = propose(id, before, after);
    const { exit, report } = run(corrected.replace(before, after), [register, change], { protect: before });
    assert.equal(exit, 1, id);
    assert.equal(report.status, 'not-ready', id);
    assert.deepEqual(report.copyedit.findings, [
      ...(changesToken ? [{ editId: id, code: 'protected-tokens-changed' }] : []),
      { editId: id, code: 'protected-span-overlap', start: change.start, end: change.end },
      ...(changesToken ? [{ code: 'protected-document-tokens-changed' }] : []),
    ], id);
  }
});

test('Chinese: compare both topic spans around a repaired transition', t => {
  const first = '样本仅纳入连续两轮均完成记录的门店。';
  const before = '关于这方面的另一个方面，未观察到平均等待时间缩短 0.8 秒。';
  const after = '就等待时间而言，未观察到平均等待时间缩短 0.8 秒。';
  const { source, propose, run } = reviewCase(t, `${first}\n${before}`);
  const result = run(`${first}\n${after}`, [propose('zh-transition', '关于这方面的另一个方面，', '就等待时间而言，')]);
  passes(result);
  const compare = (left, right) => [span(source, left), span(result.candidate, right)];
  const [oldSample, newSample] = compare(first, first);
  const [oldResult, newResult] = compare(before, after);
  assert.deepEqual(oldSample, { start: 23, end: 77, before: first });
  assert.deepEqual(newSample, oldSample);
  assert.deepEqual(oldResult, { start: 78, end: 161, before });
  assert.deepEqual(newResult, { start: 78, end: 149, before: after });
  const invariant = '未观察到平均等待时间缩短 0.8 秒。';
  assert.equal(oldResult.before.endsWith(invariant) && newResult.before.endsWith(invariant), true);
});

test('mixed script: normalize spacing but hold ambiguous terminology for the author', t => {
  const body = '使用Bayes模型计算 $r=x/y$ [@Toy-Model:V2]。效应是否指比率尚不明确。';
  const corrected = '使用 Bayes 模型计算 $r=x/y$ [@Toy-Model:V2]。效应是否指比率尚不明确。';
  const { source, propose, run } = reviewCase(t, body);
  const spacing = propose('mixed-spacing', '使用Bayes模型', '使用 Bayes 模型');
  const ambiguous = propose('ambiguous-term', '效应', '比率效应', 'pending');
  const safe = run(corrected, [spacing]);
  passes(safe);
  for (const literal of ['$r=x/y$', '[@Toy-Model:V2]', '效应']) {
    const oldSpan = span(source, literal);
    const newSpan = span(safe.candidate, literal);
    assert.equal(newSpan.start, oldSpan.start + 2);
    assert.equal(newSpan.end, oldSpan.end + 2);
  }
  const held = run(corrected, [spacing, ambiguous]);
  assert.equal(held.exit, 1);
  assert.equal(held.report.status, 'not-ready');
  assert.deepEqual(held.report.copyedit.counts, { approved: 1, declined: 0, pending: 1 });
  assert.deepEqual(held.report.copyedit.findings, [{ code: 'author-decisions-pending' }]);
  assert.deepEqual({ start: ambiguous.start, end: ambiguous.end }, { start: 73, end: 79 });
  const applied = run(corrected.replace(ambiguous.before, ambiguous.after), [spacing, ambiguous]);
  assert.equal(applied.exit, 1);
  assert.deepEqual(applied.report.copyedit.findings,
    [{ code: 'candidate-outside-approved-edits' }, { code: 'author-decisions-pending' }]);
});

test('bilingual: remove formulaic framing without changing uncertainty or citation scope', t => {
  const en = 'It is worth noting that the shorter queue may reflect the new schedule [@toy-en]. The sample cannot rule out staffing changes.';
  const zh = '值得注意的是，队列缩短可能与新排班有关[@toy-zh]。样本不足以排除人员变动。';
  const { propose, run } = reviewCase(t, `${en}\n\n${zh}`);
  const enEdit = propose('en-framing', 'It is worth noting that the shorter queue', 'The shorter queue');
  const zhEdit = propose('zh-framing', '值得注意的是，', '');
  passes(run('The shorter queue may reflect the new schedule [@toy-en]. The sample cannot rule out staffing changes.\n\n队列缩短可能与新排班有关[@toy-zh]。样本不足以排除人员变动。', [enEdit, zhEdit]));
});

test('Chinese: apply a located clarity suggestion and refuse a categorical conclusion', t => {
  const body = '从记录情况来看，样本覆盖两个班次。差异可能与排班有关，仍需复核。';
  const corrected = '记录显示，样本覆盖两个班次。差异可能与排班有关，仍需复核。';
  const { source, propose, run } = reviewCase(t, body);
  const clarity = propose('concision', '从记录情况来看，', '记录显示，');
  const upgrade = propose('categorical-upgrade', '差异可能与排班有关，仍需复核', '差异由排班造成', 'declined');
  assert.deepEqual([clarity.start, clarity.end, upgrade.start, upgrade.end], [23, 47, 74, 116]);
  for (const edit of [clarity, upgrade]) {
    assert.equal(Buffer.from(source).subarray(edit.start, edit.end).toString('utf8'), edit.before);
  }
  const safe = run(corrected, [clarity, upgrade]);
  passes(safe);
  assert.equal(safe.report.copyedit.counts.declined, 1);
  const forcedBody = '记录显示，样本覆盖两个班次。差异由排班造成。';
  const unapproved = run(forcedBody, [clarity, upgrade]);
  assert.equal(unapproved.exit, 1);
  assert.deepEqual(unapproved.report.copyedit.findings, [{ code: 'candidate-outside-approved-edits' }]);
  const forced = run(forcedBody, [clarity, { ...upgrade, decision: 'approved' }], { substantive: upgrade.id });
  assert.equal(forced.exit, 1);
  assert.equal(forced.report.status, 'not-ready');
  assert.deepEqual(forced.report.findings, [{ code: 'current-claim-support-needed', editId: upgrade.id,
    start: upgrade.start, end: upgrade.end, claimId: upgrade.id, reviewStatus: 'not-recorded' }]);
});

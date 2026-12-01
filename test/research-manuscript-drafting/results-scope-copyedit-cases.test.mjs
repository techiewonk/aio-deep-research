import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../../skills/', import.meta.url);
const drafting = new URL('research-manuscript-drafting/', root);
const copyedit = new URL('scripts/verify-copyedit.mjs', drafting);
const scopeTool = new URL('scripts/check-copyedit-claim-scope.mjs', drafting);
const claimTool = new URL('research-claim-audit/scripts/claim-coverage.mjs', root);
const responseTool = new URL('research-reviewer-response/scripts/check-reviewer-response-handoff.mjs', root);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshot = lines => `${lines.join('\n')}\n`;
const record = (kind, fields) => JSON.stringify({ schemaVersion: 1, kind, ...fields });

function readBounded(path) {
  assert.ok(lstatSync(path).isFile());
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const info = fstatSync(fd);
    assert.ok(info.isFile() && info.size <= 16 * 1024);
    const bytes = Buffer.alloc(info.size + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    assert.equal(count, info.size);
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

const asset = readBounded(new URL('assets/results-scope-copyedit-cases.md', drafting));
assert.equal(sha(asset), '0f90ae0e7fec4ab44f84775abee11981b77d7f1a654fa8f44c123b28f39ea23e');
const doc = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(asset);
const titles = [
  ['Scoped wording after claim audit', 'meaning', 'claim', 'lock'],
  ['Repetitive hedge', 'lock'],
  ['Caption versus quoted spelling', 'figure', 'locations'],
  ['Approved blocks and response-only issue', 'blocks', 'response'],
  ['Protected unit, quotation and name'],
  ['Parallel wording and causal strength', 'query'],
  ['Citekey, confidence and author query', 'query'],
  ['Adequate paragraph stays untouched', 'preserve'],
];
const [intro, ...sections] = doc.split(/^(?=## )/m);
assert.match(intro, /^# Results-only copyedit cases\n\n[^\n]+\n\n$/u);
assert.equal(sections.length, titles.length);
const lineText = value => typeof value === 'string' && value.isWellFormed() && !/[\r\n\0]/u.test(value);
const cases = sections.map((section, index) => {
  const [title, ...extra] = titles[index];
  const match = /^## ([^\n]+)\n\n[^\n]+\n\n```json\n([\s\S]+)\n```\n\n?$/u.exec(section);
  assert.equal(match?.[1], title);
  const fixture = JSON.parse(match[2]);
  const keys = ['source', 'candidate', 'edits', ...extra];
  // Require the exact object grammar and one canonical JSON value per field: duplicate/unknown
  // keys, escaped aliases, noncanonical numbers, extra fences and malformed JSON cannot pass.
  assert.deepEqual(Object.keys(fixture), keys);
  assert.equal(match[2], `{\n${keys.map(key => `  "${key}": ${JSON.stringify(fixture[key])}`).join(',\n')}\n}`);
  for (const key of ['source', 'candidate', ...(extra.includes('figure') ? ['figure'] : [])]) {
    assert.ok(Array.isArray(fixture[key]) && fixture[key].length && fixture[key].every(lineText));
  }
  assert.ok(Array.isArray(fixture.edits) && fixture.edits.length > 0);
  assert.equal(new Set(fixture.edits.map(row => row[0])).size, fixture.edits.length);
  for (const row of fixture.edits) {
    const [id, line, before, after, decision, reason] = row;
    assert.ok(Array.isArray(row) && row.length === 6 && /^[a-z][a-z-]+$/u.test(id));
    assert.ok(Number.isSafeInteger(line) && line > 0 && line <= fixture.source.length);
    assert.ok(lineText(before) && before.trim() && lineText(after) && before !== after);
    assert.ok(['approved', 'declined'].includes(decision) && lineText(reason) && reason.trim());
  }
  return fixture;
});

function anchor(lines, [line, before]) {
  const text = lines[line - 1];
  assert.ok(before.length && text?.includes(before), `Missing exact excerpt on line ${line}`);
  const at = text.indexOf(before);
  assert.equal(text.lastIndexOf(before), at, `Ambiguous excerpt on line ${line}`);
  const start = lines.slice(0, line - 1).reduce((n, next) => n + Buffer.byteLength(next) + 1, 0) + Buffer.byteLength(text.slice(0, at));
  return { start, end: start + Buffer.byteLength(before), before };
}

function apply(source, edits) {
  let output = Buffer.from(source);
  for (const { start, end, after, decision } of [...edits].reverse()) {
    if (decision === 'approved') output = Buffer.concat([output.subarray(0, start), Buffer.from(after), output.subarray(end)]);
  }
  return output.toString('utf8');
}

function runner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-results-scope-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (tool, status, ...inputs) => {
    const paths = inputs.map((input, i) => {
      const path = join(dir, `input-${i}`);
      writeFileSync(path, input);
      return path;
    });
    const result = spawnSync(process.execPath, [fileURLToPath(tool), ...paths], {
      encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024, windowsHide: true,
    });
    if (result.error) throw result.error;
    assert.equal(result.stderr, '');
    assert.equal(result.status, status);
    paths.forEach((path, i) => assert.deepEqual(readBounded(path), Buffer.from(inputs[i])));
    const report = JSON.parse(result.stdout);
    assert.equal(report.schemaVersion, 1);
    return report;
  };
}

function draft(t, fixture) {
  const source = snapshot(fixture.source);
  const candidate = snapshot(fixture.candidate);
  const edits = fixture.edits.map(([id, line, before, after, decision]) => ({ id, ...anchor(fixture.source, [line, before]), after, decision }));
  const run = runner(t);
  const lock = fixture.lock && anchor(fixture.source, fixture.lock);
  const work = (target, rows, protectedSpan) => record('scoped-copyedit-worklist', {
    sourceSha256: sha(source), candidateSha256: sha(target), edits: rows, ...(protectedSpan && { protectedSpan }),
  });
  const check = (status, target = candidate, rows = edits, protectedSpan = lock) => {
    const worklist = work(target, rows, protectedSpan);
    const report = run(copyedit, status, source, target, worklist);
    assert.equal(report.sourceSha256, sha(source));
    assert.equal(report.candidateSha256, sha(target));
    assert.equal(report.worklistSha256, sha(worklist));
    return report;
  };
  const approved = edits.filter(row => row.decision === 'approved');
  const declined = edits.filter(row => row.decision === 'declined');
  const force = id => edits.map(row => row.id === id ? { ...row, decision: 'approved' } : row);
  function acceptAndReject() {
    assert.equal(apply(source, edits), candidate);
    const accepted = check(0);
    assert.equal(accepted.status, 'declared-copyedits-match');
    assert.deepEqual(accepted.counts, { approved: approved.length, declined: declined.length, pending: 0 });
    assert.deepEqual(accepted.findings, []);
    for (const { id } of declined) {
      const refused = check(1, apply(source, force(id)));
      assert.equal(refused.status, 'not-ready');
      assert.ok(refused.findings.some(row => row.code === 'candidate-outside-approved-edits'), id);
    }
  }
  return { source, candidate, run, check, work, edits, approved, declined, lock, force, acceptAndReject };
}

function auditOpen(run, lines, claim) {
  const [id, line, text, kind, expected] = claim;
  anchor(lines, [line, text]);
  const manuscriptRevision = sha(snapshot(lines));
  const worklist = record('claim-worklist', { manuscriptRevision, claims: [{ id, kind, text }], evidence: [], reviews: [] });
  const report = run(claimTool, 1, worklist);
  assert.equal(report.status, 'not-ready');
  assert.equal(report.inputSha256, sha(worklist));
  assert.equal(report.manuscriptRevision, manuscriptRevision);
  assert.deepEqual(report.claims, [{ id, claimSha256: sha(JSON.stringify([id, manuscriptRevision, kind, text])), kind, status: expected, reviews: [] }]);
  assert.equal(expected, 'review-needed');
}

test('original: audit the polished snapshot before displaying the approved prose change; leave the locked equation and claim intact', t => {
  const fixture = cases[0];
  const d = draft(t, fixture);
  auditOpen(d.run, fixture.source, fixture.claim);
  d.acceptAndReject();
  assert.deepEqual(d.approved.map(({ before, after }) => [before, after]), [
    ['The log recorded a total of 8 ticks in all.', 'The log recorded 8 ticks.'],
  ]);
  assert.equal(fixture.candidate[6], fixture.source[6]);
  auditOpen(d.run, fixture.candidate, fixture.claim);
});

test('consolidated: Results-only wording passes while the unsupported item stays open; Methods and the locked equation fail separately', t => {
  const fixture = cases[0];
  const d = draft(t, fixture);
  auditOpen(d.run, fixture.source, fixture.claim);
  const resultsSpan = { start: Buffer.byteLength(snapshot(fixture.source.slice(0, 4))), end: Buffer.byteLength(snapshot(fixture.source.slice(0, 7))) };
  assert.equal(fixture.source[3], '## Results');
  assert.equal(fixture.source[7], '## Discussion');
  const [editId, reviewerId, meaning] = fixture.meaning;
  assert.deepEqual(fixture.meaning, ['trim-wording', 'fixture-editor', 'wording-only']);
  function scoped(status, rows, target, falselyApproved) {
    const worklist = d.work(target, rows, d.lock);
    const scope = record('copyedit-claim-scope', { sourceSha256: sha(d.source), worklistSha256: sha(worklist), resultsSpan,
      meaningDecisions: [{ editId, reviewerId, meaning },
        // Adversarial metadata: scope/lock must win even if the edit was mislabeled.
        ...(falselyApproved ? [{ editId: falselyApproved, reviewerId, meaning }] : []),
      ],
    });
    const report = d.run(scopeTool, status, d.source, target, worklist, scope);
    assert.equal(report.status, status ? 'not-ready' : 'checks-passed');
    assert.equal(report.sourceSha256, sha(d.source));
    assert.equal(report.candidateSha256, sha(target));
    assert.equal(report.worklistSha256, sha(worklist));
    assert.equal(report.scopeSha256, sha(scope));
    return report;
  }
  const accepted = scoped(0, d.edits, d.candidate);
  assert.deepEqual(accepted.findings, []);
  assert.equal(accepted.claimCoverage, null); // Scope success is not claim closure.
  auditOpen(d.run, fixture.candidate, fixture.claim);
  const methods = d.force('methods-label');
  const methodReport = scoped(1, methods, apply(d.source, methods), 'methods-label');
  assert.deepEqual(methodReport.findings, [{ code: 'edit-outside-results-scope', editId: 'methods-label', start: methods[0].start, end: methods[0].end }]);
  assert.deepEqual(methodReport.copyedit.findings, []);
  const equation = d.force('locked-equation');
  const equationReport = scoped(1, equation, apply(d.source, equation), 'locked-equation');
  assert.deepEqual(equationReport.findings, []);
  assert.ok(equationReport.copyedit.findings.some(row => row.code === 'protected-span-overlap' && row.editId === 'locked-equation'));
});

test('original: locate a repetitive hedge, shorten it in place and reject dropping uncertainty or touching Methods', t => {
  const f = cases[1];
  const d = draft(t, f);
  d.acceptAndReject();
  assert.deepEqual(f.edits.map(row => row.slice(0, 4)), [
    ['outside-scope', 2, 'The timer log was kept.', 'We kept the timer log.'],
    ['drop-hedge', 4, 'may ', ''], ['remove-repetition', 4, 'possibly ', ''],
  ]);
  assert.equal(f.candidate[3], 'The delay may reflect queueing.');
  assert.equal(f.candidate[1], f.source[1]);
  const forced = d.force('drop-hedge');
  assert.ok(d.check(1, apply(d.source, forced), forced).findings.some(row => row.code === 'protected-span-overlap'));
});

test('original: locate the caption/figure spelling mismatch separately from the intentional quote and retain the reported value', t => {
  const f = cases[2];
  draft(t, f).acceptAndReject();
  assert.deepEqual(f.locations, [
    ['source', 2, 'Grey', 'mismatch'], ['figure', 2, 'Gray', 'reference'], ['source', 3, '"grey markers"', 'intentional-quote'],
  ]);
  for (const [file, line, before] of f.locations) anchor(f[file], [line, before]);
  assert.equal(f.candidate[1], f.source[1].replace('Grey', 'Gray'));
  assert.equal(f.candidate[2], f.source[2]);
  assert.deepEqual([f.source[1], f.candidate[1], f.figure[2]].map(line => line.match(/\d+/gu)), [['12'], ['12'], ['12']]);
});

test('original: approve two named blocks, not a third, and reject closure claimed only in the response', t => {
  const f = cases[3];
  const d = draft(t, f);
  d.acceptAndReject();
  assert.deepEqual(f.blocks, [['Sample', 2, 3], ['Summary', 4, 5]]);
  for (const [name, heading, body] of f.blocks) {
    assert.equal(f.source[heading - 1], `### ${name}`);
    assert.equal(f.candidate[heading - 1], f.source[heading - 1]);
    assert.ok(f.edits.some(([, line, before, after, decision]) => line === body && before === f.source[body - 1] &&
      after === f.candidate[body - 1] && decision === 'approved'));
  }
  const [third] = d.declined;
  assert.equal(third.id, 'follow-up');
  assert.equal(f.candidate[6], third.before);
  const [id, request, reply, expected] = f.response;
  const ledger = record('reviewer-comment-ledger', { priorSha256: sha(d.source), comments: [{ id, request }] });
  const response = record('reviewer-response-matrix', { ledgerSha256: sha(ledger), candidateSha256: sha(d.candidate), decisions: [
    { id, disposition: 'accepted', before: third.before, after: third.after, reply, evidenceSha256: sha(reply) },
  ] });
  const receipt = record('reviewer-response-verification', { candidateSha256: sha(d.candidate), responseSha256: sha(response),
    result: 'passed', evidenceSha256: sha(reply) });
  const report = d.run(responseTool, 1, d.source, d.candidate, ledger, response, receipt);
  assert.equal(report.status, 'not-ready');
  assert.deepEqual([report.priorSha256, report.candidateSha256, report.ledgerSha256, report.responseSha256, report.verificationSha256],
    [d.source, d.candidate, ledger, response, receipt].map(sha));
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.comments, [{ id, disposition: 'accepted', issues: ['accepted-edit-not-observed'] }]);
  assert.equal(expected, 'open');
});

test('original: report the before/after style change and refuse unit, quote and proper-name edits independently', t => {
  const f = cases[4];
  const d = draft(t, f);
  d.acceptAndReject();
  assert.equal(d.approved.length, 1);
  assert.deepEqual([d.approved[0].before, d.approved[0].after], [f.source[1], f.candidate[1]]);
  assert.deepEqual(d.declined.map(({ id, before }) => [id, before]), [['unit', 'ms'], ['quotation', '"ready now"'], ['proper-name', 'Alder Bay']]);
  assert.deepEqual(f.candidate.slice(2), f.source.slice(2));
});

function assertOpenQuery(f, line, excerpt) {
  assert.deepEqual([f.query[0], f.query[1], f.query[3]], [line, excerpt, 'open']);
  assert.match(f.query[2], /\?$/u);
  anchor(f.source, [line, excerpt]);
  assert.equal(f.candidate[line - 1], f.source[line - 1]);
}

test('original: show two parallel patches, refuse causal escalation and flag an ambiguous term', t => {
  const f = cases[5];
  const d = draft(t, f);
  d.acceptAndReject();
  assert.deepEqual(d.approved.map(({ before, after }) => [before, after]), [[f.source[1], f.candidate[1]], [f.source[2], f.candidate[2]]]);
  assert.deepEqual(d.declined.map(({ before, after }) => [before, after]), [['accompanied', 'resulted from']]);
  assertOpenQuery(f, 4, 'shift');
});

test('original: pair the passages, preserve the citekey and qualifier and leave an ambiguous referent open', t => {
  const f = cases[6];
  const d = draft(t, f);
  d.acceptAndReject();
  assert.deepEqual(d.declined.map(row => row.id), ['confidence', 'citekey', 'unconfirmed-referent']);
  for (const value of ['[@mock:counter]', 'may be']) {
    anchor(f.source, [2, value]);
    anchor(f.candidate, [2, value]);
  }
  assertOpenQuery(f, 3, 'other reading');
  const citekey = d.force('citekey');
  assert.ok(d.check(1, apply(d.source, citekey), citekey).findings.some(row => row.code === 'protected-tokens-changed' && row.editId === 'citekey'));
});

test('original: leave the adequate paragraph byte-identical and explain the cut while retaining both study limits and citekeys', t => {
  const f = cases[7];
  draft(t, f).acceptAndReject();
  assert.deepEqual(Buffer.from(snapshot(f.candidate.slice(1, 3))), Buffer.from(snapshot(f.source.slice(1, 3))));
  assert.equal(f.edits.length, 1);
  assert.deepEqual(f.edits[0].slice(0, 2), ['cut-empty-frame', 4]);
  assert.match(f.edits[0][5], /redundant reporting frame/u);
  assert.ok(f.candidate[3].length < f.source[3].length);
  assert.deepEqual(f.preserve, [[2, 'only the sampled desks [@mock:desks]'], [4, 'only the morning checks [@mock:log]']]);
  for (const location of f.preserve) {
    anchor(f.source, location);
    anchor(f.candidate, location);
  }
});

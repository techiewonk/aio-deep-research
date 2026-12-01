import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skills = new URL('../../../skills/', import.meta.url);
const drafting = new URL('research-manuscript-drafting/', skills);
const verifier = new URL('scripts/verify-copyedit.mjs', drafting);
const auditor = new URL('research-claim-audit/scripts/claim-coverage.mjs', skills);
const asset = new URL('assets/protected-copyedit-and-review-choices.md', drafting);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => JSON.stringify({ schemaVersion: 1, kind, ...fields });
const snapshot = lines => Buffer.from(`${lines.join('\n')}\n`);
const pins = new Map([
  ['glossary-quote', '3e3c28bcfc8bac903602af3aa20ef6eaa217aff9df1df3e908e70fa6f1d91692'],
  ['tex-filler', '64c1b35e9170eb64bfbf92e78edf4b3ac6257d636891828ae66f1dcdc5da1f2f'],
  ['placeholder-frame', '56b882744d79a5b96a4fc3bd8373a8247966765df3c059ccae0a1f2f57fe6416'],
  ['frequency-opener', '51bc892569a144a662fcf0a2ea75b9065076eb2ba9b7de379d15c43ab768a271'],
  ['spelling-overclaim', '8ff338a78f1e7580ad7b454320b8e7db86c3afb7c6eb30fbb7fe80309c822269'],
  ['typo-only', 'c1518086e0a5b19df81e18f4b2be879ac238fb768db71e7a584ba564dce4e0a2'],
  ['equation-figure-keys', '85153ec0c24c8f7454f67b869cc53587623a5181983a1f1ee766e6883a666dae'],
  ['selected-section', '1f2608de1670f38c11ed0742438b9709c9c527dd7fd6ed1ca53504c2a5ef29d0'],
  ['alternative-phrasings', 'd3a33f3099ae7c39f2284b6b60aef32c32d95030bc01defe914ff09a8509909d'],
  ['reject-restore', '336360dd760ab41a339c15eee3b32cfdfe56fa8603370de7fd23739ef4408152'],
]);
const info = lstatSync(asset);
assert.ok(info.isFile() && info.size <= 16 * 1024);
const doc = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(asset));
const blocks = [...doc.matchAll(/^```json\n([\s\S]+?)\n```$/gm)].map(([, text]) => text);
assert.equal(blocks.length, pins.size);
const cases = new Map([...pins].map(([id, digest], index) => {
  const text = blocks[index];
  assert.ok(Buffer.byteLength(text) <= 2048);
  assert.equal(sha(text), digest, id);
  const fixture = JSON.parse(text);
  assert.equal(fixture.id, id);
  return [id, fixture];
}));

function locate(lines, line, excerpt) {
  const text = lines[line - 1];
  const column = text.indexOf(excerpt);
  assert.ok(excerpt && column >= 0 && column === text.lastIndexOf(excerpt), `Expected one ${excerpt} on line ${line}`);
  const start = lines.slice(0, line - 1).reduce((offset, row) => offset + Buffer.byteLength(row) + 1, 0)
    + Buffer.byteLength(text.slice(0, column));
  const end = start + Buffer.byteLength(excerpt);
  assert.deepEqual(snapshot(lines).subarray(start, end), Buffer.from(excerpt));
  return { start, end };
}

function findings(fixture) {
  return fixture.findings.map(row => ({ ...row, ...locate(fixture[row.snapshot ?? 'source'], row.line, row.excerpt) }));
}

function edit(lines, { id, line, before, after, decision = 'approved' }) {
  return { id, ...locate(lines, line, before), before, after, decision };
}

function replace(bytes, { start, end, before, after }) {
  assert.deepEqual(bytes.subarray(start, end), Buffer.from(before));
  return Buffer.concat([bytes.subarray(0, start), Buffer.from(after), bytes.subarray(end)]);
}

function runner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-protected-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function invoke(tool, exit, ...inputs) {
    const paths = inputs.map((input, index) => {
      const path = join(dir, `review-${index}`);
      writeFileSync(path, input);
      return path;
    });
    const result = spawnSync(process.execPath, [fileURLToPath(tool), ...paths], {
      encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024, windowsHide: true,
    });
    if (result.error) throw result.error;
    assert.equal(result.stderr, '');
    assert.equal(result.status, exit, result.stdout);
    paths.forEach((path, index) => assert.deepEqual(readFileSync(path), Buffer.from(inputs[index])));
    const report = JSON.parse(result.stdout);
    assert.equal(report.schemaVersion, 1);
    return report;
  }
  function verify(source, candidate, edits = [], codes = []) {
    const work = record('scoped-copyedit-worklist', { sourceSha256: sha(source), candidateSha256: sha(candidate), edits });
    const report = invoke(verifier, Number(Boolean(codes.length)), source, candidate, work);
    assert.deepEqual([report.sourceSha256, report.candidateSha256, report.worklistSha256], [source, candidate, work].map(sha));
    assert.equal(report.status, codes.length ? 'not-ready' : 'declared-copyedits-match');
    assert.deepEqual(report.findings.map(({ code }) => code), codes);
    return report;
  }
  function unsupported(lines, text) {
    const manuscriptRevision = sha(snapshot(lines));
    const id = 'supplied-claim';
    const kind = 'measured';
    const work = record('claim-worklist', { manuscriptRevision, claims: [{ id, kind, text }], evidence: [], reviews: [] });
    const report = invoke(auditor, 1, work);
    assert.equal(report.status, 'not-ready');
    assert.equal(report.inputSha256, sha(work));
    assert.equal(report.manuscriptRevision, manuscriptRevision);
    assert.deepEqual(report.claims, [{ id, kind, claimSha256: sha(JSON.stringify([id, manuscriptRevision, kind, text])),
      status: 'review-needed', reviews: [] }]);
  }
  return { verify, unsupported };
}

const outside = 'candidate-outside-approved-edits';
const tokens = 'protected-document-tokens-changed';

test('original: flag glossary alias and tangled prose; retain the verbatim quoted distinction', t => {
  const f = cases.get('glossary-quote');
  const source = snapshot(f.source);
  const candidate = snapshot(f.candidate);
  assert.deepEqual(findings(f).map(({ kind, line, excerpt }) => [kind, line, excerpt]), [
    ['glossary-alias', 2, f.glossary.alias], ['tangled-sentence', 2, 'which was a separate record, and this happened'],
  ]);
  locate(f.source, 2, f.glossary.preferred);
  locate(f.candidate, 2, f.glossary.preferred);
  assert.ok(!f.candidate[1].includes(f.glossary.alias));
  assert.deepEqual(f.meaning, { decision: 'equivalent', relation: 'agreement between two records',
    scope: 'only on the east bench', evidence: '[@local:bench]' });
  for (const lines of [f.source, f.candidate]) {
    locate(lines, 2, `${f.meaning.scope} ${f.meaning.evidence}`);
    locate(lines, 3, '"tray count and rack tally were distinct labels."');
  }
  const rewrite = edit(f.source, { id: 'clarify', line: 2, before: f.source[1], after: f.candidate[1] });
  const { verify } = runner(t);
  verify(source, candidate, [rewrite]);
  const quoteRewrite = edit(f.candidate, { id: 'change-quote', line: 3, before: f.glossary.alias, after: f.glossary.preferred });
  verify(source, replace(candidate, quoteRewrite), [rewrite], [outside]);
});

test('original: cut only TeX filler; retain nested commands, justified citation and equation labels', t => {
  const f = cases.get('tex-filler');
  const source = snapshot(f.source);
  const candidate = snapshot(f.candidate);
  const cut = edit(f.source, { id: 'cut-filler', ...f.cut });
  assert.equal(f.source[2], String.raw`\section{Results}`);
  assert.deepEqual(f.pins, [[4, String.raw`\textbf{\emph{agreement}}`], [4, String.raw`\cite{local:tray}`],
    [6, String.raw`\label{eq:tray}`], [8, String.raw`\eqref{eq:tray}`]]);
  assert.equal(f.citationNote, 'The prepared tray log entry documents the recorded agreement.');
  for (const [line, literal] of f.pins) for (const lines of [f.source, f.candidate]) locate(lines, line, literal);
  assert.deepEqual(replace(source, cut), candidate);
  const { verify } = runner(t);
  const out = edit(f.source, { id: 'methods-wording', ...f.outside, decision: 'declined' });
  verify(source, candidate, [out, cut]);
  verify(source, replace(candidate, out), [out, cut], [outside]);
});

test('original: locate literal placeholder and repeated frames, not quotation or standard wording', t => {
  const f = cases.get('placeholder-frame');
  const source = snapshot(f.source);
  const review = findings(f);
  assert.deepEqual(review.map(({ line, kind, excerpt }) => [line, kind, excerpt]), [
    [2, 'literal-placeholder', '[INSERT TRAY COUNT HERE]'], [3, 'repeated-frame', 'It should be noted that'],
    [4, 'repeated-frame', 'It should be noted that'],
  ]);
  assert.deepEqual(f.leave.map(([line, , reason]) => [line, reason]), [[5, 'verbatim quotation'], [6, 'standard reporting wording']]);
  for (const [line, excerpt] of f.leave) {
    locate(f.source, line, excerpt);
    assert.ok(!review.some(row => row.line === line));
  }
  runner(t).verify(source, source);
});

test('original: query frequency without editing it; change only the repeated opener', t => {
  const f = cases.get('frequency-opener');
  const [query, opener] = findings(f);
  assert.deepEqual([query.line, query.excerpt, query.kind, query.query],
    [2, 'often', 'author-query', 'How many of the morning checks recorded a jam?']);
  assert.deepEqual([opener.line, opener.kind], [3, 'repeated-opener']);
  assert.ok(f.source.slice(1).every(line => line.startsWith(opener.excerpt)));
  assert.equal(f.source[1], f.candidate[1]);
  for (const lines of [f.source, f.candidate]) locate(lines, 3, f.pin);
  const wording = edit(f.source, { id: 'vary-opener', line: 3, before: 'In the tray log,', after: 'According to the tray log,' });
  runner(t).verify(snapshot(f.source), snapshot(f.candidate), [wording]);
});

test('original: harmonize spelling; query the proposed percentage and keep original scope and evidence', t => {
  const f = cases.get('spelling-overclaim');
  const [spelling, query] = findings(f);
  assert.deepEqual([spelling.line, spelling.kind, spelling.excerpt], [2, 'spelling-variant', 'Grey']);
  assert.deepEqual([query.snapshot, query.line, query.kind, query.excerpt, query.query], ['proposal', 2,
    'unsupported-percentage', '90% of cabinets', 'What numerator, denominator, and source support this percentage?']);
  locate(f.source, 3, 'Gray');
  for (const lines of [f.source, f.candidate]) locate(lines, 2, f.pin);
  const correction = edit(f.source, { id: 'harmonize', line: 2, before: spelling.excerpt, after: 'Gray' });
  const { verify, unsupported } = runner(t);
  verify(snapshot(f.source), snapshot(f.candidate), [correction]);
  verify(snapshot(f.source), snapshot(f.proposal), [correction], [outside, tokens]);
  unsupported(f.proposal, f.proposal[1]);
});

test('original: report a typo suggestion and a separate unsupported claim; write neither', t => {
  const f = cases.get('typo-only');
  const source = snapshot(f.source);
  const [typo, claim] = findings(f);
  assert.deepEqual([typo.line, typo.kind, typo.excerpt, typo.suggestion], [2, 'typo', 'labled', 'labeled']);
  assert.deepEqual([claim.line, claim.kind, claim.excerpt], [3, 'unsupported-claim', 'The new label prevented every counting error.']);
  const suggestion = edit(f.source, { id: 'fix-typo', line: typo.line, before: typo.excerpt, after: typo.suggestion, decision: 'pending' });
  const { verify, unsupported } = runner(t);
  unsupported(f.source, claim.excerpt);
  verify(source, source, [suggestion], ['author-decisions-pending']);
  verify(source, replace(source, suggestion), [suggestion], [outside, 'author-decisions-pending']);
});

test('original: locate changed equation declaration and unresolved figure reference in the proposal', t => {
  const f = cases.get('equation-figure-keys');
  const source = snapshot(f.source);
  const [equation, figure] = findings(f);
  assert.deepEqual([equation.line, equation.kind, equation.excerpt], [2, 'changed-equation-label', String.raw`\label{eq:rack}`]);
  assert.deepEqual([figure.line, figure.kind, figure.excerpt], [3, 'unresolved-figure-key', String.raw`\ref{fig:missing}`]);
  assert.ok([equation, figure].every(row => row.snapshot === 'proposal'));
  locate(f.source, ...f.originalPin);
  assert.deepEqual(f.figureInventory, [[4, String.raw`\label{fig:tray}`]]);
  assert.ok(f.proposal.every(line => !line.includes(String.raw`\label{fig:missing}`)));
  for (const [line, declaration] of f.figureInventory) for (const lines of [f.source, f.proposal]) locate(lines, line, declaration);
  const { verify } = runner(t);
  verify(source, source);
  const changedLabel = edit(f.source, { id: 'equation-label', line: f.originalPin[0], before: f.originalPin[1], after: equation.excerpt });
  const changedRef = edit(f.source, { id: 'figure-reference', line: figure.line, before: String.raw`\ref{fig:tray}`, after: figure.excerpt });
  verify(source, replace(source, changedLabel), [], [outside]);
  verify(source, replace(source, changedRef), [], [outside]);
  verify(source, snapshot(f.proposal), [], [outside]);
});

test('original: report severity and exact byte span within only the selected Quarto section', t => {
  const f = cases.get('selected-section');
  const source = snapshot(f.source);
  const [row] = findings(f);
  assert.equal(f.findings.length, 1);
  assert.deepEqual(row, { line: 4, excerpt: 'labled', kind: 'typo', severity: 'minor', start: 112, end: 118 });
  assert.deepEqual([row.start, row.end], [f.findings[0].start, f.findings[0].end]);
  const first = f.source.indexOf(f.section.heading) + 1;
  const next = f.source.indexOf(f.section.next) + 1;
  assert.deepEqual([first, next], [3, 5]);
  assert.ok(row.start >= locate(f.source, first, f.section.heading).end);
  assert.ok(row.end <= locate(f.source, next, f.section.next).start);
  assert.deepEqual(f.untouched, [2, 6]);
  for (const line of f.untouched) {
    assert.equal(f.source[line - 1], f.source[row.line - 1]);
    const sameIssue = locate(f.source, line, row.excerpt);
    assert.ok(sameIssue.end <= locate(f.source, first, f.section.heading).start ||
      sameIssue.start >= locate(f.source, next, f.section.next).end);
  }
  runner(t).verify(source, source);
});

test('original: show both before/after options and reject moved citation and dropped hedge', t => {
  const f = cases.get('alternative-phrasings');
  const source = snapshot(f.source);
  const [approved, declined] = f.choices.map(row => edit(f.source, row));
  assert.deepEqual(f.choices.map(({ id, decision }) => [id, decision]), [['retain-binding', 'approved'], ['move-citation-drop-hedge', 'declined']]);
  assert.equal(approved.before, declined.before);
  assert.notEqual(approved.after, declined.after);
  assert.ok(approved.before.includes(f.pin) && approved.after.includes(f.pin));
  assert.ok(!declined.after.includes('may') && declined.after.endsWith('Trays were stored indoors [@local:dry].'));
  assert.equal(f.choices[1].reason, 'The edit drops the hedge and attaches the citation to the next sentence.');
  const { verify } = runner(t);
  assert.equal(verify(source, replace(source, approved), [approved]).counts.approved, 1);
  assert.equal(verify(source, replace(source, declined), [declined], [outside]).counts.declined, 1);
});

test('original: reject an out-of-span citekey change and restore only the approved span after author rejection', t => {
  const f = cases.get('reject-restore');
  const source = snapshot(f.source);
  const candidate = snapshot(f.candidate);
  const choice = edit(f.source, f.choice);
  const { verify } = runner(t);
  verify(source, candidate, [choice]);
  assert.deepEqual(candidate, replace(source, choice));
  const citeChange = edit(f.candidate, { id: 'change-citation', ...f.outside });
  assert.ok(citeChange.start >= choice.start + Buffer.byteLength(choice.after));
  verify(source, replace(candidate, citeChange), [choice], [outside, tokens]);

  const refused = { ...choice, decision: f.authorDecision };
  assert.equal(refused.decision, 'declined');
  verify(source, candidate, [refused], [outside]);
  const current = locate(f.candidate, f.choice.line, choice.after);
  assert.equal(current.start, choice.start);
  const restored = replace(candidate, { ...current, before: choice.after, after: choice.before });
  assert.deepEqual(restored.subarray(0, choice.start), candidate.subarray(0, current.start));
  assert.deepEqual(restored.subarray(choice.end), candidate.subarray(current.end));
  assert.deepEqual(restored, snapshot(f.restored));
  assert.deepEqual(restored, source);
  assert.equal(verify(source, restored, [refused]).counts.declined, 1);
});

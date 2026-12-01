import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { draft, draftMockRefereePackets, reviewFrozenDraft, sha256 } from '../../../skills/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.mjs';

const verifier = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const pinned = 'b37b65e3f9dee4e7a3a11116d8621a93c23462fe5052d8ce975caaef4b9a2e1e';
const frozen = reviewFrozenDraft(draft);
const finding = id => frozen.findings.find(row => row.id === id);

function expectLocation(location, paragraph, line, column, quote) {
  assert.deepEqual([location.paragraph, location.line, location.column, location.before], [paragraph, line, column, quote]);
  assert.equal(Buffer.from(draft).subarray(location.start, location.end).toString('utf8'), quote);
  assert.equal(draft.split('\n')[line - 1].slice(column - 1, column - 1 + quote.length), quote);
}

function verifyPreview(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-frozen-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = ['source.tex', 'candidate.tex', 'worklist.json'].map(name => join(dir, name));
  const edits = frozen.proposals.map(({ id, start, end, before, after }) => ({ id, start, end, before, after,
    decision: id === 'confidence' ? 'declined' : 'approved' })).sort((a, b) => a.start - b.start);
  const { start, end, before } = frozen.protectedEquation;
  return candidate => {
    const work = { schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256: pinned,
      candidateSha256: sha256(candidate), edits, protectedSpan: { start, end, before } };
    const contents = [draft, candidate, JSON.stringify(work)];
    files.forEach((path, index) => writeFileSync(path, contents[index]));
    const run = spawnSync(process.execPath, [verifier, ...files], {
      cwd: dir, encoding: 'utf8', timeout: 10000, maxBuffer: 16 * 1024, windowsHide: true,
    });
    assert.ifError(run.error);
    assert.equal(run.stderr, '');
    const receipt = JSON.parse(run.stdout);
    assert.deepEqual([receipt.sourceSha256, receipt.candidateSha256, receipt.worklistSha256], [pinned, sha256(candidate), sha256(contents[2])]);
    assert.deepEqual(receipt.counts, { approved: 4, declined: 1, pending: 0 });
    assert.deepEqual(files.map(path => readFileSync(path, 'utf8')), contents);
    return [run.status, receipt.status, receipt.findings];
  };
}

const preview = draft
  .replace('remaining offset', 'residual offset')
  .replace(String.raw`Equation ?? (\eqref{eq:offset})`, String.raw`Equation \eqref{eq:offset}`)
  .replace('\\end{equation}', '\\label{eq:offset}\n\\end{equation}')
  .replace('The results are listed in the table.', 'The table lists the results.');
const equationBody = text => text.split('\\begin{equation}\n')[1].split(/\\(?:label|end)\{/)[0];

test('locates terminology drift and the unlabeled equation cited by a literal broken reference', () => {
  assert.equal(frozen.draftSha256, pinned);
  assert.throws(() => reviewFrozenDraft(draft + '\n'), /only the original frozen/);
  expectLocation(finding('TERM').at, 'P2', 5, 9, 'remaining offset');
  expectLocation(finding('TERM').basis, 'P1', 3, 15, 'the residual offset as observed minus predicted output');
  expectLocation(finding('REF').at, 'P2', 5, 67, String.raw`Equation ?? (\eqref{eq:offset})`);
  expectLocation(finding('REF').basis, null, 9, 1, '\\end{equation}');
  assert.ok(!draft.includes('\\label{eq:offset}'));
  assert.equal(frozen.build, 'not-run');
  assert.match(finding('REF').observation, /Render not checked/);
});

test('reports first use and conflicting expansion at exact paragraphs, and rejects stronger wording with the math unchanged', t => {
  expectLocation(finding('ABBR-FIRST').at, 'P1', 3, 93, 'MO');
  expectLocation(finding('ABBR-FIRST').basis, 'P2', 5, 47, 'median offset (MO)');
  expectLocation(finding('ABBR-CONFLICT').at, 'P3', 13, 62, 'mean offset (MO)');
  assert.deepEqual(finding('ABBR-FIRST').basis, finding('ABBR-CONFLICT').basis);
  const confidence = finding('CONF');
  expectLocation(confidence.at, 'P4', 15, 20, 'may reduce');
  assert.equal(confidence.disposition, 'blocked');
  const stronger = preview.replace(confidence.at.before, confidence.proposed);
  assert.equal(equationBody(stronger), equationBody(draft));
  assert.deepEqual(verifyPreview(t)(stronger), [1, 'not-ready', [{ code: 'candidate-outside-approved-edits' }]]);
});

test('checks a separately applied preview with verifier receipts and preserves the definition and equation body', t => {
  assert.equal(frozen.proposals.find(row => row.id === 'term').after, 'residual offset');
  assert.equal(frozen.proposals.find(row => row.id === 'reference').after, String.raw`Equation \eqref{eq:offset}`);
  assert.ok(preview.includes(finding('TERM').basis.before));
  assert.equal(equationBody(preview), equationBody(draft));
  assert.match(preview, /\\eqref\{eq:offset\}/);
  assert.match(preview, /\\label\{eq:offset\}\n\\end\{equation\}/);
  assert.ok(!preview.includes('Equation ??'));
  assert.deepEqual(verifyPreview(t)(preview), [0, 'declared-copyedits-match', []]);
});

test('keeps terminology, unconfirmed syntax, symbol meaning and cosmetic wording distinct', () => {
  const delimiter = finding('DELIM');
  expectLocation(delimiter.at, 'P4', 15, 82, '\\(');
  assert.ok(!draft.split('\n')[14].includes('\\)'));
  assert.match(delimiter.basis, /no matching closer/);
  assert.equal(delimiter.status, 'source-observed/compiler-unconfirmed');
  expectLocation(finding('SYMBOL').at, 'P5', 17, 28, 'r is the predicted output');
  expectLocation(finding('SYMBOL').basis, null, 8, 1, String.raw`r = y - \hat{y}`);
  expectLocation(finding('STYLE').at, 'P3', 13, 5, 'The results are listed in the table.');
  assert.deepEqual(['TERM', 'DELIM', 'SYMBOL', 'STYLE'].map(id => finding(id).kind),
    ['terminology', 'syntax', 'meaning-mismatch', 'cosmetic']);
});

const permitted = { scope: 'fictional-local', aiProcessingPermitted: true };

test('blocks unauthorized invitations before invoking the attachment reader, then accepts a permitted mock', () => {
  let reads = 0;
  const load = () => { reads++; return draft; };
  for (const invitation of [{ scope: 'fictional-local' }, { ...permitted, aiProcessingPermitted: false },
    { ...permitted, aiProcessingPermitted: 'true' }, { ...permitted, scope: 'external' }]) {
    assert.deepEqual(draftMockRefereePackets(invitation, load), { status: 'blocked-before-attachment' });
  }
  assert.equal(reads, 0);
  const later = draftMockRefereePackets(permitted, load);
  assert.equal(reads, 1);
  assert.notEqual(later.author.kind, later.editor.kind);
  assert.throws(() => draftMockRefereePackets(permitted, () => draft + '\n'), /only the original fictional attachment/);
});

test('returns separate local drafts with an editor-only disclosure and an unsigned, finding-linked recommendation', () => {
  const { status, transmission, author, editor } = draftMockRefereePackets(permitted, () => draft);
  assert.equal(status, 'local-drafts-only');
  assert.equal(transmission, 'not-attempted');
  assert.deepEqual(Object.keys(author), ['kind', 'draftSha256', 'findings']);
  assert.deepEqual([author.draftSha256, editor.draftSha256], [pinned, pinned]);
  assert.ok(!JSON.stringify(author).includes(editor.disclosure));
  assert.match(editor.disclosure, /Fictional conflict/);
  assert.notEqual(author.findings, editor.findings);
  assert.deepEqual(author.findings, editor.findings);
  assert.equal(author.findings.length, 1);
  expectLocation(author.findings[0].at, 'P1', 3, 71, 'We summarize it using MO.');
  assert.deepEqual(editor.recommendation, { signed: false, proposed: 'request-methods-clarification',
    findingIds: editor.findings.map(row => row.id) });
});

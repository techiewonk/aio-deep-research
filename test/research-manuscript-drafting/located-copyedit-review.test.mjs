import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const count = passage => [...passage.matchAll(/\S+/gu)].length;
const located = (start, end, before) => ({ start, end, before });
const edit = (id, span, after, decision) => ({ id, ...span, after, decision });

function anchor(source, before) {
  const index = source.indexOf(before);
  assert.notEqual(index, -1);
  assert.equal(source.lastIndexOf(before), index);
  return located(Buffer.byteLength(source.slice(0, index)), Buffer.byteLength(source.slice(0, index) + before), before);
}

function checker(t, source) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-located-copyedit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [sourcePath, candidatePath, workPath] = ['source.md', 'candidate.md', 'work.json'].map(name => join(dir, name));
  const sourceBytes = Buffer.from(source);
  writeFileSync(sourcePath, sourceBytes);
  return (candidate, edits, protectedSpan) => {
    const candidateBytes = Buffer.from(candidate);
    const work = JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist',
      sourceSha256: sha(sourceBytes), candidateSha256: sha(candidateBytes), edits, protectedSpan });
    writeFileSync(candidatePath, candidateBytes);
    writeFileSync(workPath, work);
    const result = spawnSync(process.execPath, [script, sourcePath, candidatePath, workPath], {
      encoding: 'utf8', timeout: 10000, windowsHide: true,
    });
    if (result.error) throw result.error;
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.sourceSha256, sha(sourceBytes));
    assert.equal(report.candidateSha256, sha(candidateBytes));
    assert.equal(report.worklistSha256, sha(work));
    assert.deepEqual(readFileSync(sourcePath), sourceBytes);
    assert.deepEqual(readFileSync(candidatePath), candidateBytes);
    assert.equal(readFileSync(workPath, 'utf8'), work);
    return { exit: result.status, status: report.status, counts: report.counts, findings: report.findings };
  };
}

const outcome = (approved, declined, pending, findings = []) => ({
  exit: Number(findings.length > 0),
  status: findings.length ? 'not-ready' : 'declared-copyedits-match',
  counts: { approved, declined, pending },
  findings,
});
const overlap = ({ id, start, end }) => ({ editId: id, code: 'protected-span-overlap', start, end });
const changedTokens = id => [{ editId: id, code: 'protected-tokens-changed' }, { code: 'protected-document-tokens-changed' }];

test('budget: trims 220 words to 180 with the control exception and citation intact', t => {
  const exception = 'The control group was exempt from the assigned afternoon checks under the original schedule [@local:pilot].';
  const retained = [
    'The fictional pilot compared scheduled checks with unscheduled checks during the same short observation window.',
    'Observers logged each completed check on a paper sheet and entered the totals after lunch.',
    'The sheet also recorded whether each check came from the morning or the afternoon shift.',
    'A second observer compared the entries with the paper tally before the team summarized them.',
    'The summary used a common denominator so that the shift totals could be compared directly.',
    exception,
    'The team kept this exception visible when it described how the groups differed at baseline.',
    'The summary does not treat missing afternoon entries from that control group as missed checks.',
    'The pilot log lists delayed entries separately from entries the observers could not verify later.',
    'The table presents counts rather than rates wherever a shift has no usable denominator recorded.',
    'The appendix records why each tally was excluded and names the rule used for exclusion.',
    'The discussion confines the comparison to the shifts observed during that short pilot observation window.',
  ];
  const surplus = 'It is worth noting for the sake of completeness that this brief summary is provided here in this part of the report for the reader and is included as part of the overall description of the pilot itself in general.\n';
  const candidate = retained.join('\n') + '\n';
  const source = `${surplus}${candidate}`;
  const check = checker(t, source);
  const cut = edit('remove-surplus', anchor(source, surplus), '', 'approved');
  const protectedSpan = anchor(source, exception);
  assert.deepEqual({ before: count(source), after: count(candidate), target: 180 }, { before: 220, after: 180, target: 180 });
  assert.equal(candidate.split('\n')[5], exception);
  assert.deepEqual(check(candidate, [cut], protectedSpan), outcome(1, 0, 0));
});

test('grammar: retains both diagnostics but approves agreement, not a math-token edit', t => {
  const source = 'The values is bounded by $x_i$ [@local:proof].\n';
  const candidate = 'The values are bounded by $x_i$ [@local:proof].\n';
  const check = checker(t, source);
  const agreement = edit('subject-verb-agreement', anchor(source, 'is'), 'are', 'approved');
  const math = edit('math-token', anchor(source, '$x_i$'), '$x_j$', 'declined');
  assert.deepEqual(check(candidate, [agreement, math]), outcome(1, 1, 0));
  assert.deepEqual(check(candidate.replace('$x_i$', '$x_j$'), [agreement, { ...math, decision: 'approved' }]),
    outcome(2, 0, 0, changedTokens('math-token')));
});

test('clarity: accepts a sentence split but rejects removing the sampled-site restriction', t => {
  const source = 'The median was 4 ms lower than the baseline in the sampled sites [@local:log], and the sample had gaps, and those gaps were logged.\n';
  const candidate = 'The median was 4 ms lower than the baseline in the sampled sites [@local:log]. The sample had gaps, and those gaps were logged.\n';
  const check = checker(t, source);
  const restriction = anchor(source, ' in the sampled sites');
  const removal = edit('remove-site-restriction', restriction, '', 'declined');
  const split = edit('split-repetitive-sentence', anchor(source, ', and the sample'), '. The sample', 'approved');
  assert.deepEqual(check(candidate, [removal, split], restriction), outcome(1, 1, 0));
  assert.deepEqual(check(candidate.replace(restriction.before, ''), [{ ...removal, decision: 'approved' }, split], restriction),
    outcome(2, 0, 0, [overlap(removal)]));
});

test('review-only: verifies the documented high/high/low diagnostics against unchanged source bytes', t => {
  const asset = new URL('../../skills/research-manuscript-drafting/assets/located-copyedit-review.md', import.meta.url);
  const doc = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
  const source = /^```text\n([\s\S]*?)^```$/m.exec(doc)[1];
  const diagnoses = JSON.parse(/^```json\n([\s\S]*?)^```$/m.exec(doc)[1]);
  const check = checker(t, source);
  const rows = diagnoses.map(row => ({ ...row, after: row.before, decision: 'pending' }));
  assert.ok(rows.every(row => row.reason?.trim()));
  assert.deepEqual(rows.map(({ id, severity, start, end }) => [id, severity, start, end]), [
    ['event-order', 'high', 9, 85], ['unclear-referent', 'high', 86, 127], ['repeated-cadence', 'low', 128, 187],
  ]);
  assert.deepEqual(check(source, rows), outcome(0, 0, 3, [{ code: 'author-decisions-pending' }]));
  assert.deepEqual(check(source.replace('first second', 'second'), rows), outcome(0, 0, 3, [
    { code: 'candidate-outside-approved-edits' }, { code: 'author-decisions-pending' },
  ]));
  assert.deepEqual(check(source, [{ ...rows[0], start: 8, end: 84 }, ...rows.slice(1)]), outcome(0, 0, 3, [
    { editId: 'event-order', code: 'source-span-mismatch' }, { code: 'author-decisions-pending' },
  ]));
});

test('common gate: verifies grammar and locates each independent hedge, unit, and citation regression', t => {
  const source = 'Résumé: The counts was higher. The difference may reach 4 ms [@local:log].';
  const candidate = 'Résumé: The counts were higher. The difference may reach 4 ms [@local:log].';
  const check = checker(t, source);
  const grammar = edit('agreement', located(21, 24, 'was'), 'were', 'approved');
  const hazards = [
    { span: located(48, 51, 'may'), id: 'altered-hedge', replacement: 'will' },
    { span: located(59, 62, ' ms'), id: 'lost-unit', replacement: '' },
    { span: located(63, 75, '[@local:log]'), id: 'changed-citation', replacement: '[@local:other]' },
  ];
  const declined = hazards.map(({ span, id, replacement }) => edit(id, span, replacement, 'declined'));
  for (const [index, { span, id, replacement }] of hazards.entries()) {
    assert.deepEqual(check(candidate, [grammar, ...declined], span), outcome(1, 3, 0));
    const unsafeRows = declined.map((row, i) => i === index ? { ...row, decision: 'approved' } : row);
    const unsafeCandidate = candidate.replace(span.before, replacement);
    const citationFindings = id === 'changed-citation' ? changedTokens(id) : [];
    assert.deepEqual(check(unsafeCandidate, [grammar, ...unsafeRows], span), outcome(2, 2, 0, [
      ...citationFindings.slice(0, 1), overlap(unsafeRows[index]), ...citationFindings.slice(1),
    ]));
  }
});

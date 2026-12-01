import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs', import.meta.url));
const sha = input => createHash('sha256').update(input).digest('hex');
const count = text => text.trim().split(/\s+/u).length;

function span(source, before) {
  const index = source.indexOf(before);
  assert.notEqual(index, -1);
  assert.equal(source.lastIndexOf(before), index);
  const start = Buffer.byteLength(source.slice(0, index));
  return { start, end: start + Buffer.byteLength(before), before };
}

function runner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-copyedit-budget-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const inputs = new Map();
  let n = 0;
  return {
    file(content) {
      const path = join(dir, `input-${n++}`);
      const buffer = Buffer.from(content);
      writeFileSync(path, buffer);
      inputs.set(path, buffer);
      return [path, sha(buffer)];
    },
    run(...args) {
      const result = spawnSync(process.execPath, [script, ...args], {
        encoding: 'utf8', timeout: 20000, windowsHide: true,
      });
      if (result.error) throw result.error;
      for (const [path, original] of inputs) assert.deepEqual(readFileSync(path), original);
      return { exit: result.status, stderr: result.stderr,
        report: result.stdout ? JSON.parse(result.stdout) : null };
    },
  };
}

function trim(io, source, candidate, cap, edits, protectedSpan) {
  const sourcePin = io.file(source);
  const candidatePin = io.file(candidate);
  const workPin = io.file(JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist',
    sourceSha256: sourcePin[1], candidateSha256: candidatePin[1], edits, protectedSpan }));
  const result = io.run('trim', ...sourcePin, ...candidatePin, String(cap), ...workPin);
  assert.equal(result.stderr, '');
  assert.equal(result.report.sourceSha256, sourcePin[1]);
  assert.equal(result.report.candidateSha256, candidatePin[1]);
  assert.equal(result.report.worklistSha256, workPin[1]);
  return result;
}

const approved = (source, id, before, after) => ({ id, ...span(source, before), after, decision: 'approved' });
const overlap = ({ id, start, end }) => ({ editId: id, code: 'protected-span-overlap', start, end });

test('audit only: locates redundancy and acronym drift and reports the supplied abstract cap violation', t => {
  const passage = 'Résumé\r\nThe log records records each pass. The bench timing index (BTI) uses the bench timing index (BIT) label.\r\n';
  const abstract = 'We timed each pass and logged the late resets separately.\r\n';
  const io = runner(t);
  const passagePin = io.file(passage);
  const abstractPin = io.file(abstract);
  const check = (...pins) => io.run('audit', ...pins, '8', 'bench timing index', 'BTI');
  assert.deepEqual(check(...passagePin, ...abstractPin), { exit: 0, stderr: '', report: {
    status: 'audit-only', passageSha256: passagePin[1], abstractSha256: abstractPin[1],
    diagnostics: [
      { code: 'adjacent-repetition', ...span(passage, 'records records'), after: 'records', disposition: 'suggested' },
      { code: 'acronym-drift', ...span(passage, 'BIT'), after: 'BTI', disposition: 'suggested' },
    ],
    abstract: { words: 10, cap: 8, overBy: 2 },
  } });
  const sameProseDifferentBytes = io.file(abstract.replace('\r\n', '\n'));
  const stale = check(...passagePin, sameProseDifferentBytes[0], abstractPin[1]);
  assert.equal(stale.exit, 1);
  assert.equal(stale.report, null);
  assert.match(stale.stderr, /Exact-byte SHA-256 mismatch/);
});

const failedResult = 'The robustness check failed after the team excluded delayed resets, and the estimated gain no longer cleared the reporting threshold.';
const retained = [
  'The simulated bench trial compared two reset schedules using the same counters and the same recording sheet for each shift.',
  'The observers started a fresh row at the beginning of each shift and logged delays in a separate column daily.',
  'The summary combines the completed runs across shifts and compares the counts against the values recorded before each scheduled reset.',
  'The primary estimate showed more completed runs with the later reset schedule than with the schedule used in the comparison.',
  failedResult,
  'The team retained those delayed resets in the primary comparison because the original protocol listed them as part of production.',
  'The summary table records which shifts contained delays so that readers can compare the primary analysis with the robustness check.',
  'A separate inventory lists shifts without usable entries and distinguishes incomplete logs from shifts where the equipment never started running.',
  'The observers checked the inventory against their written sheets before they grouped runs by schedule for the comparison reported here.',
  'They also compared the recorded start times with the reset times to identify entries filed under the wrong shift label.',
  'The appendix describes the labeling rule and the decision to report shifts without usable records separately from the completed runs.',
  'The comparison covers only the shifts included in the simulation and does not address runs scheduled outside the observation window.',
].join('\n') + '\n';
const surplus = [
  'Overall, the comparison described here is a comparison that reports the comparative results obtained from comparing the schedules in question.',
  'The results reported in this section are included here in order to provide the results of that same comparison again.',
  'This account of the results provides a report on the results and places that report within the results section itself.',
].join('\n') + '\n';

test('300 to 240: fits only if the failed robustness result survives; otherwise retains the source and reports the gap', t => {
  const source = surplus + retained;
  const io = runner(t);
  const locked = span(source, failedResult);
  assert.deepEqual([count(source), count(retained)], [300, 240]);
  const safe = trim(io, source, retained, 240, [approved(source, 'redundancy', surplus, '')], locked);
  assert.equal(safe.exit, 0);
  assert.equal(safe.report.status, 'candidate-within-cap');
  assert.deepEqual([safe.report.sourceWords, safe.report.candidateWords, safe.report.remainingWords, safe.report.retained], [300, 240, 0, 'candidate']);
  assert.deepEqual(safe.report.findings, []);
  assert.ok(retained.includes(failedResult));

  const unsafeCut = approved(source, 'omit-failed-result', `${failedResult}\n`, '');
  // Remove only forty redundant words and make the apparent fit by dropping the failed result.
  const twoSentences = surplus.split('\n').slice(0, 2).join('\n') + '\n';
  const unsafe = trim(io, source, source.slice(twoSentences.length).replace(unsafeCut.before, ''), 240,
    [approved(source, 'partial-redundancy', twoSentences, ''), unsafeCut], locked);
  assert.equal(unsafe.exit, 1);
  assert.equal(unsafe.report.status, 'blocked');
  assert.deepEqual([unsafe.report.candidateWords, unsafe.report.candidateOverBy, unsafe.report.remainingWords, unsafe.report.retained], [240, 0, 60, 'source']);
  assert.deepEqual(unsafe.report.blockers, ['copyedit-verification-failed']);
  assert.deepEqual(unsafe.report.findings, [{ ...overlap(unsafeCut), end: locked.end }]);

  const overCap = trim(io, source, `Overall, ${retained}`, 240, [approved(source, 'partial-redundancy', surplus, 'Overall, ')], locked);
  assert.equal(overCap.exit, 1);
  assert.deepEqual(overCap.report.blockers, ['candidate-over-cap']);
  assert.deepEqual([overCap.report.candidateWords, overCap.report.candidateOverBy, overCap.report.remainingWords, overCap.report.retained], [241, 1, 60, 'source']);
});

test('concision: reaches the cap without dropping a boundary condition and rejects its deletion with the same estimate', t => {
  const boundary = ' only on the shaded benches';
  const base = `The reading fell by 4 mV${boundary} [@local:bench].\n`;
  const padding = 'The present paragraph reports this result in this paragraph. ';
  const source = padding + base;
  const io = runner(t);
  const cut = approved(source, 'prune-redundancy', padding, '');
  const protectedSpan = span(source, boundary);
  const cap = 12;
  const accepted = trim(io, source, base, cap, [cut], protectedSpan);
  assert.equal(accepted.exit, 0);
  assert.deepEqual([accepted.report.sourceWords, accepted.report.candidateWords, accepted.report.cap], [21, 12, 12]);

  const removeBoundary = approved(source, 'delete-boundary', boundary, '');
  const unsafe = base.replace(boundary, '');
  assert.match(unsafe, /4 mV \[@local:bench\]/);
  const rejected = trim(io, source, unsafe, cap, [cut, removeBoundary], protectedSpan);
  assert.equal(rejected.exit, 1);
  assert.equal(rejected.report.candidateOverBy, 0);
  assert.deepEqual(rejected.report.findings, [overlap(removeBoundary)]);
});

test('trim requires separate current pins and a reviewer-selected protected span', t => {
  const source = 'Keep this boundary.\n';
  const io = runner(t);
  const sourcePin = io.file(source);
  const candidatePin = io.file(source);
  const work = JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist',
    sourceSha256: sourcePin[1], candidateSha256: candidatePin[1], edits: [] });
  const workPin = io.file(work);
  const staleCandidate = io.file(`${source}\n`);
  const staleWork = io.file(`${work}\n`);
  for (const [candidate, worklist, error] of [
    [[staleCandidate[0], candidatePin[1]], workPin, /Exact-byte SHA-256 mismatch/],
    [candidatePin, [staleWork[0], workPin[1]], /Exact-byte SHA-256 mismatch/],
    [candidatePin, workPin, /reviewer-selected protectedSpan/],
  ]) {
    const result = io.run('trim', ...sourcePin, ...candidate, '3', ...worklist);
    assert.equal(result.exit, 1);
    assert.equal(result.report, null);
    assert.match(result.stderr, error);
  }
});

test('pinned rule profile: distinguishes true agreement from a technical-term false positive and leaves citekeys intact', t => {
  const source = 'Résumé\nThe counts was missing from the finite element output [@local:mesh].\n';
  const profile = 'copyedit-rules-v1\nagreement: on\ncompound: finite element => technical-term\n';
  const io = runner(t);
  const sourcePin = io.file(source);
  const profilePin = io.file(profile);
  assert.deepEqual(io.run('rules', ...sourcePin, ...profilePin), { exit: 0, stderr: '', report: {
    status: 'rule-review-only', sourceSha256: sourcePin[1], profileSha256: profilePin[1], diagnostics: [
      { code: 'agreement', ...span(source, 'was'), after: 'were', disposition: 'true-positive' },
      { code: 'compound-style', ...span(source, 'finite element'), after: 'finite-element', disposition: 'false-positive' },
    ],
  } });
  assert.ok(readFileSync(sourcePin[0], 'utf8').includes('[@local:mesh]'));
  const updated = io.file(profile.replace('technical-term', 'review'));
  const stale = io.run('rules', ...sourcePin, updated[0], profilePin[1]);
  assert.equal(stale.exit, 1);
  assert.equal(stale.report, null);
  assert.match(stale.stderr, /Exact-byte SHA-256 mismatch/);
  const repinned = io.run('rules', ...sourcePin, ...updated);
  assert.equal(repinned.exit, 0);
  assert.equal(repinned.report.diagnostics[1].disposition, 'needs-review');
});

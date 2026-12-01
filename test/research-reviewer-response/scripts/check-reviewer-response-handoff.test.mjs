import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-reviewer-response/scripts/check-reviewer-response-handoff.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const makeRecord = (kind, fields) => ({ schemaVersion: 1, kind, ...fields });
const encode = value => typeof value === 'string' ? value : JSON.stringify(value);
const before = 'See Appendix.';
const after = 'See Appendix A.';
const prior = `Sample document\n${before}\n`;
const candidate = `Sample document\n${after}\n`;

function run(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-reviewer-handoff-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return ({ editLedger, editResponse, editVerification, actualPrior = prior, actualCandidate = candidate } = {}) => {
    const ledger = makeRecord('reviewer-comment-ledger', { priorSha256: sha(prior), comments: [
      { id: 'rev1.appendix', request: 'Name the appendix in the cross-reference.' },
      { id: 'rev2.inline', request: 'Move the appendix into the main text.' },
    ] });
    const ledgerBytes = encode(editLedger ? editLedger(ledger) : ledger);
    const response = makeRecord('reviewer-response-matrix', { ledgerSha256: sha(ledgerBytes), candidateSha256: sha(candidate), decisions: [
      { id: 'rev1.appendix', disposition: 'accepted', before, after, reply: 'The cross-reference now names Appendix A.',
        evidenceSha256: sha(`${before}\n${after}`) },
      { id: 'rev2.inline', disposition: 'declined', reason: 'The mock venue checklist puts optional material in an appendix.',
        evidenceSha256: sha('Mock venue checklist: Keep optional material in an appendix.') },
    ] });
    const responseBytes = encode(editResponse ? editResponse(response) : response);
    const verification = makeRecord('reviewer-response-verification', { candidateSha256: sha(candidate), responseSha256: sha(responseBytes),
      result: 'passed', evidenceSha256: sha('Synthetic check note: Cross-reference changed; declined request retained.') });
    const verificationBytes = encode(editVerification ? editVerification(verification) : verification);
    const files = [actualPrior, actualCandidate, ledgerBytes, responseBytes, verificationBytes].map((bytes, index) => {
      const path = join(dir, `input-${index}`);
      writeFileSync(path, bytes);
      return path;
    });
    const { error, status, stdout, stderr } = spawnSync(process.execPath, [script, ...files], { encoding: 'utf8' });
    if (error) throw error;
    return { status, report: stdout ? JSON.parse(stdout) : null, stderr, responseBytes };
  };
}

test('observes the accepted edit and preserves a reasoned decline without assessing permission', t => {
  const good = run(t)();
  assert.equal(good.status, 0, good.stderr);
  assert.equal(good.report.status, 'handoff-records-current');
  assert.equal(good.report.candidateSha256, sha(candidate));
  assert.equal(good.report.responseSha256, sha(good.responseBytes));
  assert.equal(good.report.evidence, 'declared-only');
  assert.equal(good.report.submissionPermission, 'not-assessed');
  assert.deepEqual(good.report.comments, [
    { id: 'rev1.appendix', disposition: 'accepted', issues: [] },
    { id: 'rev2.inline', disposition: 'declined', issues: [] },
  ]);
});

test('rejects a response pointing at the superseded draft even when its receipt is current', t => {
  const result = run(t)({ editResponse: row => ({ ...row, candidateSha256: sha(prior) }) });
  assert.equal(result.status, 1);
  assert.deepEqual(result.report.issues, ['response-candidate-mismatch']);
  assert.equal(result.report.comments[1].disposition, 'declined');
});

test('rejects stale or incomplete verification and checks the exact supplied candidate bytes', t => {
  const check = run(t);
  for (const [field, value, issue] of [
    ['candidateSha256', sha(prior), 'verification-candidate-mismatch'],
    ['responseSha256', sha('previous response bytes'), 'verification-response-mismatch'],
    ['result', 'incomplete', 'verification-incomplete'],
    ['evidenceSha256', null, 'verification-evidence-not-recorded'],
  ]) {
    const result = check({ editVerification: row => ({ ...row, [field]: value }) });
    assert.equal(result.status, 1);
    assert.deepEqual(result.report.issues, [issue]);
  }
  const drift = check({ actualCandidate: `${candidate}\n` });
  assert.equal(drift.status, 1);
  assert.deepEqual(drift.report.issues, ['response-candidate-mismatch', 'verification-candidate-mismatch']);
  const priorDrift = check({ actualPrior: `${prior}\n` });
  assert.equal(priorDrift.status, 1);
  assert.deepEqual(priorDrift.report.issues, ['ledger-prior-mismatch']);
  const previousResponseSha256 = sha(check().responseBytes);
  const declineDrift = check({ editResponse: row => {
    row.decisions[1].reason = 'A revised editorial rationale.';
    return row;
  }, editVerification: row => ({ ...row, responseSha256: previousResponseSha256 }) });
  assert.equal(declineDrift.status, 1);
  assert.deepEqual(declineDrift.report.issues, ['verification-response-mismatch']);
});

test('rejects a claimed edit that is absent or ambiguous even with matching digests', t => {
  const check = run(t);
  for (const actualCandidate of ['Sample document\nAnother line.\n', `${candidate}${after}\n`]) {
    const result = check({ actualCandidate,
      editResponse: row => ({ ...row, candidateSha256: sha(actualCandidate) }),
      editVerification: row => ({ ...row, candidateSha256: sha(actualCandidate) }),
    });
    assert.equal(result.status, 1);
    assert.deepEqual(result.report.issues, []);
    assert.deepEqual(result.report.comments[0].issues, ['accepted-edit-not-observed']);
  }
});

test('requires a distinct, supported disposition for every stable ID', t => {
  const check = run(t);
  const missing = check({ editResponse: row => ({ ...row, decisions: row.decisions.slice(0, 1) }) });
  assert.equal(missing.status, 1);
  assert.deepEqual(missing.report.comments[1], { id: 'rev2.inline', disposition: null, issues: ['decision-missing'] });
  const unsupported = check({ editResponse: row => {
    row.decisions[1].evidenceSha256 = null;
    return row;
  } });
  assert.equal(unsupported.status, 1);
  assert.deepEqual(unsupported.report.comments[1].issues, ['decision-evidence-not-recorded']);
  const duplicate = check({ editResponse: row => ({ ...row, decisions: [row.decisions[0], row.decisions[0]] }) });
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /duplicate comment decision/);
  const blank = check({ editResponse: row => {
    row.decisions[1].reason = ' \n';
    return row;
  } });
  assert.equal(blank.status, 1);
  assert.match(blank.stderr, /Invalid comment decision/);
});

test('rejects duplicate JSON keys, including escaped equivalents in nested decisions', t => {
  const check = run(t);
  for (const [name, edit] of [
    ['editLedger', row => JSON.stringify(row).replace('"id":', '"id":"other","id":')],
    ['editResponse', row => JSON.stringify(row).replace('"disposition":', String.raw`"disposition":"declined","disposition":`)],
    ['editVerification', row => JSON.stringify(row).replace('"result":', '"result":"failed","result":')],
  ]) {
    const result = check({ [name]: edit });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Duplicate JSON object key/);
  }
});

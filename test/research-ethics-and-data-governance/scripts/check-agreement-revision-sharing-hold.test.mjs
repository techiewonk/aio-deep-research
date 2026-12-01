import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayAgreementRevisionSharingHold } from '../../../skills/research-ethics-and-data-governance/scripts/check-agreement-revision-sharing-hold.mjs';

const asset = new URL('../../../skills/research-ethics-and-data-governance/assets/agreement-revision-sharing-hold.md', import.meta.url);
const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
const blocks = [...markdown.matchAll(/^```json\n([\s\S]+?)^```$/gm)];
assert.equal(blocks.length, 1, 'expected exactly one bundled synthetic fixture');
const fixture = Buffer.from(blocks[0][1], 'utf8');

const internalText = 'Only the Named Study Team may analyze the study records inside the Restricted Workspace for the stated study.';
const priorSharing = {
  revision: 'r1', id: '4(b)',
  text: 'Do not share study records with external collaborators unless a separate written amendment names the recipient and permitted use.',
};
const revisedSharing = {
  revision: 'r2', id: '4(b)',
  text: 'An external collaborator may receive only the derived tables listed in Exhibit C, and only for the recipient and purpose listed there, after written institutional approval.',
};

test('original: cites the exact internal permission and collaboration restriction and refers unresolved external use', () => {
  const { agreementId, fixtureSha256, originalReview } = replayAgreementRevisionSharingHold(fixture);
  assert.equal(agreementId, 'DUA-DEMO');
  assert.equal(fixtureSha256, '651894d75c79b75341f9b0c34a111c33bc4ada7c716c207c0c00cb8cb4e7555b');
  assert.deepEqual(originalReview, {
    id: 'review-r1', revision: 'r1',
    internalAnalysis: {
      status: 'within-stated-internal-scope', clause: { revision: 'r1', id: '2(a)', text: internalText },
    },
    externalCollaboration: {
      status: 'unresolved', clause: priorSharing, referredTo: 'institutional-data-use-reviewer',
    },
  });
});

test('consolidated: preserves internal scope, cites both sharing clauses, stales the prior review and holds transfer', () => {
  const { revisionReview } = replayAgreementRevisionSharingHold(fixture);
  assert.deepEqual(revisionReview, {
    revision: 'r2',
    internalAnalysis: {
      status: 'unchanged-internal-scope', clause: { revision: 'r2', id: '2(a)', text: internalText },
    },
    sharingChange: { prior: priorSharing, revised: revisedSharing },
    priorReview: { id: 'review-r1', revision: 'r1', status: 'stale', reason: 'sharing-clause-changed' },
    transfer: {
      status: 'hold',
      proposal: { recipient: 'partner-demo', use: 'joint-analysis', material: 'derived-tables' },
      blockers: [
        { type: 'required-exhibit', revision: 'r2', id: 'Exhibit C', status: 'missing' },
        { type: 'qualified-review', revision: 'r2', reviewer: 'institutional-data-use-reviewer', status: 'pending' },
      ],
      authorized: false,
      performed: false,
    },
  });
});

test('rejects changed clause text, an asserted replacement exhibit and truncated bytes', () => {
  const changedClause = Buffer.from(fixture.toString('utf8').replace('after written institutional approval', 'without approval'));
  const suppliedExhibit = Buffer.from(fixture.toString('utf8').replace('"status": "missing"', '"status": "present"'));
  for (const altered of [changedClause, suppliedExhibit, fixture.subarray(0, -1)]) {
    assert.notDeepEqual(altered, fixture);
    assert.throws(() => replayAgreementRevisionSharingHold(altered), { message: 'Synthetic fixture pin mismatch' });
  }
});

test('rejects non-buffer and oversized inputs before replay', () => {
  for (const invalid of [fixture.toString('utf8'), Buffer.alloc(2049)]) {
    assert.throws(() => replayAgreementRevisionSharingHold(invalid), {
      message: 'Expected a synthetic fixture buffer of at most 2048 bytes',
    });
  }
});

import { createHash } from 'node:crypto';

const evidenceSha256 = '1c61372789215e0b41615ab960b88e817b562d6269e2d8c4701e72f9f8d4d0d8';

// One fixed local replay, not an intake interface or a steward scope checker.
export function replayBlockedTransfer(evidence) {
  if (!Buffer.isBuffer(evidence) || evidence.length > 2048) {
    throw new Error('Expected a synthetic evidence buffer of at most 2048 bytes');
  }
  if (createHash('sha256').update(evidence).digest('hex') !== evidenceSha256) {
    throw new Error('Synthetic evidence pin mismatch');
  }

  const { milestone, proposal, scope, request, alternatives } = JSON.parse(evidence.toString('utf8'));
  if (proposal.revision !== scope.revision || proposal.use !== scope.use || scope.recipients.includes(proposal.recipient)) {
    throw new Error('Fixture must isolate an out-of-scope recipient');
  }

  return {
    evidenceSha256,
    labDraft: {
      status: 'unsent-draft',
      milestone: { ...milestone },
      transfer: { status: 'blocked', reason: 'recipient-outside-recorded-scope', ...proposal, steward: scope.owner },
      alternatives: alternatives.map(alternative => ({ ...alternative, status: 'proposed' })),
      request: { ...request, scope: 'planning-only', noReply: 'keep-hold-and-tentative-date' },
      decision: 'not-made',
    },
    // Construct from an allowlist; do not pass private details through for redaction.
    sponsorDraft: {
      status: 'unsent-draft',
      milestone: { id: milestone.id, date: milestone.date, status: milestone.status },
    },
  };
}

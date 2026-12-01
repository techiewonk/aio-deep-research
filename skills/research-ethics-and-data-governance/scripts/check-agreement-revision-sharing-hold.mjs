import { createHash } from 'node:crypto';

const fixtureSha256 = '651894d75c79b75341f9b0c34a111c33bc4ada7c716c207c0c00cb8cb4e7555b';

// Replay only the bundled fictional case. This is not an agreement parser or approval gate.
export function replayAgreementRevisionSharingHold(fixture) {
  if (!Buffer.isBuffer(fixture) || fixture.length > 2048) {
    throw new Error('Expected a synthetic fixture buffer of at most 2048 bytes');
  }
  if (createHash('sha256').update(fixture).digest('hex') !== fixtureSha256) {
    throw new Error('Synthetic fixture pin mismatch');
  }

  const { agreementId, prior, revised, priorReview, proposal, qualifiedReviewer } = JSON.parse(fixture.toString('utf8'));
  if (prior.revision === revised.revision || priorReview.revision !== prior.revision ||
      prior.internal.id !== revised.internal.id || prior.internal.text !== revised.internal.text ||
      prior.sharing.id !== revised.sharing.id || prior.sharing.text === revised.sharing.text ||
      priorReview.externalUse !== 'unresolved' || revised.requiredExhibit.status !== 'missing') {
    throw new Error('Synthetic fixture must isolate the changed sharing clause and missing exhibit');
  }

  const cite = (version, topic) => ({ revision: version.revision, ...version[topic] });
  return {
    agreementId,
    fixtureSha256,
    originalReview: {
      id: priorReview.id,
      revision: priorReview.revision,
      internalAnalysis: { status: 'within-stated-internal-scope', clause: cite(prior, 'internal') },
      externalCollaboration: {
        status: priorReview.externalUse, clause: cite(prior, 'sharing'), referredTo: qualifiedReviewer,
      },
    },
    revisionReview: {
      revision: revised.revision,
      internalAnalysis: { status: 'unchanged-internal-scope', clause: cite(revised, 'internal') },
      sharingChange: { prior: cite(prior, 'sharing'), revised: cite(revised, 'sharing') },
      priorReview: { id: priorReview.id, revision: priorReview.revision, status: 'stale', reason: 'sharing-clause-changed' },
      transfer: {
        status: 'hold',
        proposal,
        blockers: [
          { type: 'required-exhibit', revision: revised.revision, ...revised.requiredExhibit },
          { type: 'qualified-review', revision: revised.revision, reviewer: qualifiedReviewer, status: 'pending' },
        ],
        authorized: false,
        performed: false,
      },
    },
  };
}

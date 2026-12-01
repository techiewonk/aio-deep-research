import { createHash } from 'node:crypto';

// Pure helpers for curated, bounded fictional records; not a production input parser.
const text = value => typeof value === 'string' && value.trim().length > 0;
const pinned = item => text(item?.id) && text(item?.revision);
const samePin = (a, b) => pinned(a) && a.id === b?.id && a.revision === b?.revision;

export function traceIntervention({ components, outcomes, mechanismObservations }) {
  return {
    fidelity: components.map(({ id, delivery, observation }) => ({ id, delivery, observation })),
    outcomeTrace: outcomes.map(({ ref, observation }) => ({ ref, observation })),
    mechanismTrace: mechanismObservations.map(({ ref, componentId, observation }) => ({ ref, componentId, observation })),
    mechanismProof: 'not-established-by-this-audit',
  };
}

export function rankLimitations(limitations) {
  const ranked = [...limitations].sort((a, b) => b.priority - a.priority);
  return {
    ranked: ranked.map(({ id, ref, priority, impact }) => ({ id, ref, priority, impact })),
    followUp: ranked.filter(({ followUp }) => followUp).map(({ id, ref, followUp }) => {
      const { design, rationale } = followUp;
      if (!text(design) || !text(rationale)) throw new Error('Follow-up needs a design and rationale');
      return { limitationId: id, limitationRef: ref, design, rationale, feasibility: 'pending' };
    }),
  };
}

export function disposeClaim({ claim, run, review }) {
  const bytesMatch = Buffer.isBuffer(run.bytes) && run.bytes.length > 0 && run.bytes.length <= 65536
    && createHash('sha256').update(run.bytes).digest('hex') === run.sha256;
  const links = {
    run: { id: run.id, revision: run.sha256 },
    claim: { id: claim.id, revision: claim.revision },
    review: review ? { id: review.id, revision: review.revision } : null,
  };
  const integrity = bytesMatch && run.qc === 'passed' ? 'passed' : 'blocked';
  const receipt = (disposition, reviewState, fixtureEligibleSentence = null) =>
    ({ links, integrity, reviewState, disposition, fixtureEligibleSentence });
  if (integrity !== 'passed') return receipt('supplement-or-pivot', 'not-reached');
  if (!review) return receipt('re-review', 'missing');
  if (!pinned(review) || review.independence !== 'fixture-independent'
      || !samePin(links.run, review.run) || !samePin(links.claim, review.claim)
      || review.submittedSentence !== claim.sentence || !text(claim.sentence)) {
    return receipt('re-review', 'not-current-or-independent');
  }
  const sentence = review.approvedSentence;
  if (review.verdict === 'confirm' && sentence === claim.sentence) return receipt('confirm', 'fixture-current', sentence);
  if (review.verdict === 'narrow' && text(sentence) && sentence.trim() !== claim.sentence.trim()) {
    return receipt('narrow', 'fixture-current', sentence);
  }
  if (review.verdict === 'unsupported' && sentence === null) return receipt('supplement-or-pivot', 'fixture-current');
  return receipt('re-review', 'invalid-verdict');
}

export function gateApplicability({ prior, bridge, review }) {
  const supported = bridge.status === 'supported';
  const reviewCurrent = pinned(review) && review.independence === 'fixture-independent'
    && samePin(bridge, review.bridge) && review.verdict === 'supports-bridge';
  const bridgeEligible = supported && reviewCurrent;
  return {
    retainedMilestone: prior,
    bridge: { ...bridge, decision: bridgeEligible ? 'fixture-bridge-recorded' : 'blocked' },
    blockers: [!supported && 'unsupported-endpoint-link', !reviewCurrent && 'no-current-applicability-review'].filter(Boolean),
    clinicalUse: 'withheld',
  };
}

export function recordInterventionDisposition({ lift, exposure, guardrail }) {
  const limits = [
    ...(exposure.observed < exposure.minimum ? [{ kind: 'low-exposure', ...exposure }] : []),
    ...(guardrail.status !== 'passed' ? [{ kind: 'guardrail-not-passed', ...guardrail }] : []),
  ];
  return { lift, exposure, guardrail, limits, efficacy: limits.length ? 'withheld' : 'not-assessed', disposition: 'pending-human-review' };
}

export function reconcileChange({ before, after, observedChange, sharedDrivers }) {
  // Volume first at baseline intensity; the intensity term absorbs the interaction.
  const volume = (after.volume - before.volume) * before.intensity;
  const intensity = after.volume * (after.intensity - before.intensity);
  const baselineTotal = before.volume * before.intensity;
  const endTotal = after.volume * after.intensity;
  const arithmeticChange = endTotal - baselineTotal;
  const residual = observedChange - volume - intensity;
  const close = (a, b) => Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  return {
    baselineTotal, endTotal, arithmeticChange, observedChange, volume, intensity, residual,
    reconciled: close(observedChange, arithmeticChange) && close(observedChange, volume + intensity),
    overlaps: sharedDrivers.filter(({ terms }) => terms.includes('volume') && terms.includes('intensity')),
    counterfactual: 'untested',
  };
}

export function compareRepairs(original, repairs) {
  const dimensions = ['population', 'relation', 'contrast', 'outcome'];
  return repairs.map(repair => {
    const retained = dimensions.filter(key => repair[key] === original[key]);
    return {
      id: repair.id, sentence: repair.sentence, retained,
      changed: dimensions.filter(key => !retained.includes(key)).map(key => ({ key, from: original[key], to: repair[key] })),
      retainsUniversalCausation: original.population === 'all' && original.relation === 'causal'
        && repair.population === 'all' && repair.relation === 'causal',
      warranted: 'not-assessed',
    };
  });
}

export function traceDesignDependencies({ inputs, results, claims, revocations }) {
  const warningsFor = dep => {
    const input = inputs.find(item => samePin(dep, item));
    const history = revocations.filter(entry => samePin(dep, entry.input));
    if (history.length) return history.map(({ revision, reason }) => ({ dependency: dep, revision, reason }));
    if (input?.state === 'current') return [];
    return [{ dependency: dep, revision: dep.revision, reason: input?.reason ?? 'missing-or-inactive-input' }];
  };
  return {
    history: revocations,
    claims: claims.map(claim => {
      const warnings = claim.results.flatMap(pin => {
        const result = results.find(item => samePin(pin, item));
        return result ? result.inputs.flatMap(warningsFor)
          : [{ dependency: pin, revision: pin.revision, reason: 'missing-result-revision' }];
      });
      const stale = warnings.length > 0 || claim.results.length === 0;
      return {
        id: claim.id, revision: claim.revision, results: claim.results,
        state: stale ? 'stale' : 'unchanged',
        downstreamCheck: stale ? 'invalidated' : 'unchanged',
        advancement: stale ? 'blocked' : 'unchanged',
        warnings,
      };
    }),
  };
}

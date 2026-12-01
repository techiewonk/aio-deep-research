const text = value => typeof value === 'string' && value.length <= 500 && value.trim() !== '';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Inspect one JSON-like draft. Never resolve references, run checks, or assign work.
export function checkWorkTypeReadiness(draft) {
  const blockers = [];
  const require = (condition, blocker) => { if (!condition) blockers.push(blocker); };
  if (!record(draft)) return { status: 'blocked', blockers: ['invalid-draft'] };

  switch (draft.type) {
    case 'defect': {
      require(text(draft.observed), 'missing-observed-behavior');
      require(text(draft.expected), 'missing-expected-behavior');
      if (text(draft.observed) && text(draft.expected)) {
        require(draft.observed.trim() !== draft.expected.trim(), 'no-stated-behavior-difference');
      }
      const baseline = draft.baseline;
      const failingBaseline = record(baseline) && text(baseline.revision) &&
        text(baseline.artifact) && baseline.outcome === 'fail';
      require(failingBaseline || text(draft.reproductionLimit), 'missing-failing-baseline-or-reproduction-limit');
      require(text(draft.fixCheck), 'missing-fix-check');
      break;
    }
    case 'investigation':
      require(text(draft.question), 'missing-investigation-question');
      require(Number.isSafeInteger(draft.timeboxMinutes) && draft.timeboxMinutes >= 1 &&
        draft.timeboxMinutes <= 10_080, 'missing-or-invalid-timebox');
      require(text(draft.decisionArtifact), 'missing-decision-artifact');
      break;
    case 'initiative': {
      const slices = draft.slices;
      const decomposed = Array.isArray(slices) && slices.length >= 2 && slices.length <= 32 &&
        Array.from(slices).every(slice => record(slice) && text(slice.id) && text(slice.scope) &&
          text(slice.output) && text(slice.acceptanceCheck)) &&
        new Set(slices.map(slice => slice.id.trim())).size === slices.length;
      require(decomposed, 'missing-bounded-decomposition');
      break;
    }
    default:
      blockers.push('unknown-work-type');
  }

  return { status: blockers.length ? 'blocked' : 'declared-evidence-present', blockers };
}

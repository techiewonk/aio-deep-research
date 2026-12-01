const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const scored = { control: [0, 2, 4, null], variant: [2, 4, 6, null] };
const frozenFills = [[2, 6], [4, 6], [6, 6]];
const shiftGrid = [0, -4, -12];
const mean = values => values.reduce((sum, x) => sum + x, 0) / values.length;
const variance = values => {
  const m = mean(values);
  return values.reduce((sum, x) => sum + (x - m) ** 2, 0) / (values.length - 1);
};

function contrast(c, t) {
  return { n: [c.length, t.length], estimate: mean(t) - mean(c),
    variance: variance(c) / c.length + variance(t) / t.length };
}

function pooled(shift) {
  const fits = frozenFills.map(([c, t]) => contrast(scored.control.map(x => x ?? c),
    scored.variant.map(x => x ?? (t + shift))));
  const estimates = fits.map(fit => fit.estimate);
  const within = mean(fits.map(fit => fit.variance));
  const between = variance(estimates);
  const totalVariance = within + (1 + 1 / fits.length) * between;
  return { m: fits.length, fits, estimate: mean(estimates), within, between, totalVariance, se: Math.sqrt(totalVariance) };
}

export function missingDataAudit(reportedVariance = 2) {
  requireThat(Number.isFinite(reportedVariance) && reportedVariance >= 0, 'Reported variance must be a finite nonnegative number.');
  const exactEnough = (a, b) => Math.abs(a - b) < 1e-12;
  const completeCase = contrast(scored.control.filter(x => x !== null), scored.variant.filter(x => x !== null));
  const baseline = pooled(0);
  const sensitivity = shiftGrid.map(shift => ({ shift, ...pooled(shift) }));
  return { revision: 'signed-change-toy-r1', contrast: 'variant-minus-control mean signed change in points',
    completeCase: { ...completeCase, scope: 'observed outcomes' }, baseline: { ...baseline, scope: 'all rows under frozen fills' },
    observed: structuredClone(scored), frozenFills: structuredClone(frozenFills),
    reportedVariance, varianceAudit: exactEnough(reportedVariance, baseline.totalVariance) ? 'matches' :
      exactEnough(reportedVariance, baseline.within) ? 'omitted-between-imputation-variance' : 'unexplained-variance-mismatch',
    sensitivity, firstDirectionReversal: sensitivity.find(row => Math.sign(row.estimate) === -Math.sign(baseline.estimate))?.shift ?? null,
    missingnessMechanism: null };
}

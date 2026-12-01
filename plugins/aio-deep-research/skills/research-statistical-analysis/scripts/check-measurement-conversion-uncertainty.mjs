import { label, object, provenance, requireThat, revisioned } from './reference-pinned-analysis-guards.mjs';

export function auditMeasurement({ measurement: m, factor, target, interval }) {
  requireThat(revisioned(m) && revisioned(factor) && object(target) && revisioned(interval), 'Missing measurement lineage.');
  requireThat(label(m.analyte) && m.analyte === factor.analyte, 'Factor analyte mismatch.');
  requireThat(label(m.dimension) && m.dimension === factor.dimension && m.dimension === target.dimension,
    'Incompatible dimensions.');
  requireThat(label(m.unit) && label(target.unit) && m.unit === factor.sourceUnit && target.unit === factor.targetUnit,
    'Factor unit mismatch.');
  requireThat(label(m.basis) && interval.basis === m.basis && interval.analyte === m.analyte &&
    interval.unit === target.unit && interval.dimension === target.dimension, 'Reference interval basis mismatch.');
  requireThat(Array.isArray(interval.range) && interval.range.length === 2 && interval.range.every(Number.isFinite) &&
    interval.range[0] <= interval.range[1], 'Invalid reference interval bounds.');
  requireThat([m.a, m.b, m.uA, m.uB, m.covariance, m.coverageFactor, factor.value].every(Number.isFinite) &&
    m.uA >= 0 && m.uB >= 0 && m.coverageFactor > 0 && factor.value > 0, 'Invalid measurement budget.');
  const covarianceBound = m.uA * m.uB;
  requireThat(Number.isFinite(covarianceBound) && Math.abs(m.covariance) <= covarianceBound,
    'Covariance is outside the feasible range.');
  const expected = (m.uA - m.uB) ** 2 + 2 * (covarianceBound - m.covariance);
  const variance = factor.value ** 2 * expected;
  const value = factor.value * (m.a - m.b);
  const standardUncertainty = Math.sqrt(variance);
  const expandedUncertainty = m.coverageFactor * standardUncertainty;
  requireThat([variance, value, expandedUncertainty].every(Number.isFinite), 'Measurement arithmetic exceeds finite bounds.');
  return { value, unit: target.unit, dimension: target.dimension, analyte: m.analyte, basis: m.basis,
    lineage: { measurement: provenance(m), factor: provenance(factor), interval: provenance(interval) },
    factor: factor.value, referenceRange: [...interval.range],
    standardUncertainty, variance, expandedUncertainty, covariance: m.covariance,
    coverage: { convention: 'expanded uncertainty (not a confidence interval)', factor: m.coverageFactor } };
}

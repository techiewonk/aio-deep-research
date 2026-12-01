import { jsonDigest as digest } from './fixture-digests.mjs';

export function traceMeasurement({ id, values, calibration }, processing) {
  const rawSha256 = digest(values);
  if (!calibration) return { id, rawSha256, status: 'uncheckable', reason: 'missing-calibration', value: null };
  const { start, stop } = processing;
  const { gain, zero, unit } = calibration;
  if (![start, stop].every(Number.isInteger) || start < 0 || stop <= start || stop > values.length ||
      !values.every(Number.isFinite) || !Number.isFinite(gain) || gain <= 0 || !Number.isFinite(zero) || !unit) throw new Error('Invalid toy trace parameters');
  return { id, rawSha256, status: 'measured-in-fixture', parameters: { start, stop, operation: 'max', gain, zero, unit },
    value: (Math.max(...values.slice(start, stop)) - zero) * gain };
}

export function peakReceipt(raw, baseline, reference, tolerance, windows) {
  if (!raw.length || raw.length !== baseline.length || ![...raw, ...baseline, reference, tolerance].every(Number.isFinite) ||
      tolerance < 0 || windows.length !== 2) throw new Error('Invalid peak fixture');
  const corrected = raw.map((value, i) => value - baseline[i]);
  const bands = windows.map(([start, stop]) => {
    if (![start, stop].every(Number.isInteger) || start < 0 || start >= stop || stop > raw.length) throw new Error('Invalid peak window');
    const values = corrected.slice(start, stop);
    const peak = Math.max(...values);
    const maxima = values.flatMap((value, i) => value === peak ? [start + i] : []);
    return { start, stop, maxima, assigned: maxima.length === 1 ? maxima[0] : null };
  });
  return { raw: [...raw], baseline: [...baseline], corrected, reference, tolerance, bands,
    withinTolerance: bands[0].assigned !== null && Math.abs(bands[0].assigned - reference) <= tolerance };
}

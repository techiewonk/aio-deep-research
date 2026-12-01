import { list, keys, count } from './bounded-keyed-receipt-guards.mjs';
import { tick, list as nonemptyList, index } from './strict-clock-export-fixture-guards.mjs';

export function waveformReceipt(segments, events, declaredHz) {
  if (!list(segments, 8) || !segments.length || !keys(events) || !Number.isFinite(declaredHz) || declaredHz <= 0 ||
      !Array.from(segments).every(part => list(part, 128) && part.length >= 4 && Array.from(part).every(s =>
        count(s?.tick) && count(s.ms) && Number.isFinite(s.value) && Math.abs(s.value) <= 1024)) ||
      !events.every(e => count(e.tick) && count(e.ms) && Number.isFinite(e.amplitude))) return { status: 'unassessed' };
  const stepMs = segments[0][1].ms - segments[0][0].ms;
  const origin = segments[0][0];
  if (stepMs <= 0 || !segments.every((part, i) => (!i || part[0].tick > segments[i - 1].at(-1).tick + 1) &&
      part.every((s, j) => s.ms - origin.ms === (s.tick - origin.tick) * stepMs && (!j || s.tick === part[j - 1].tick + 1)))) {
    return { status: 'clock-unassessed' };
  }
  const observedHz = 1000 / stepMs;
  const gaps = segments.slice(1).map((part, i) => [segments[i].at(-1).tick + 1, part[0].tick]);
  const samples = new Map();
  segments.forEach((part, i) => part.forEach(s => samples.set(s.tick, { ...s, part: i })));
  const verified = segments.map(() => []), findings = [];
  if (observedHz !== declaredHz) findings.push({ reason: 'sample-rate-mismatch' });
  for (const [start, end] of gaps) findings.push({ reason: 'gap', start, end });
  for (const event of events) {
    const sample = samples.get(event.tick);
    const reason = !sample ? gaps.some(([a, b]) => event.tick >= a && event.tick < b) ? 'event-in-gap' : 'event-out-of-range'
      : sample.ms !== event.ms || sample.value !== event.amplitude || verified[sample.part].some(s => s.tick === event.tick) ? 'event-mismatch' : null;
    if (reason) findings.push({ id: event.id, reason });
    else verified[sample.part].push(sample);
  }
  const pulseFeatures = verified.map(part => {
    part.sort((a, b) => a.tick - b.tick);
    return { timesMs: part.map(s => s.ms), amplitudes: part.map(s => s.value), rateHz: part.length < 2 ? null :
      1000 * (part.length - 1) / (part.at(-1).ms - part[0].ms) };
  });
  // Rectangular DFT, native bin frequencies; no interpolation, filtering, or gap filling.
  const spectra = segments.map(part => {
    const n = part.length;
    return Array.from({ length: Math.floor(n / 2) }, (_, j) => {
      const k = j + 1;
      let real = 0, imag = 0;
      part.forEach((sample, i) => {
        const angle = 2 * Math.PI * k * i / n;
        real += sample.value * Math.cos(angle);
        imag -= sample.value * Math.sin(angle);
      });
      return { hz: k * observedHz / n, amplitude: (k * 2 === n ? 1 : 2) * Math.hypot(real, imag) / n };
    }).sort((a, b) => b.amplitude - a.amplitude).slice(0, 2);
  });
  return { status: findings.length ? 'flagged' : 'checked', observedHz, declaredHz, findings, pulseFeatures, spectra };
}

// Fixed integer millisecond clock; toy impulses are exactly one sample wide.
export function auditPulseClock({ tickMs, declaredHz, samples, events }) {
  if (!tick(tickMs) || tickMs === 0 || !Number.isFinite(declaredHz) || declaredHz <= 0) {
    throw new TypeError('Invalid sampling contract');
  }
  const segments = [];
  let previous;
  for (const { atMs, level } of nonemptyList(samples, 1024)) {
    if (!tick(atMs) || (level !== 0 && level !== 1) || (previous !== undefined &&
      (atMs <= previous || (atMs - previous) % tickMs !== 0))) throw new TypeError('Invalid sample grid');
    if (previous === undefined || atMs - previous > tickMs) segments.push({ startMs: atMs, endMs: atMs, peaks: [] });
    const segment = segments.at(-1);
    segment.endMs = atMs;
    if (level === 1) {
      if (segment.peaks.at(-1) === atMs - tickMs) throw new TypeError('Expected isolated impulses');
      segment.peaks.push(atMs);
    }
    previous = atMs;
  }
  const measuredHz = segments.some(row => row.startMs < row.endMs) ? 1000 / tickMs : null;
  const issues = measuredHz === null ? ['sampling-rate-unassessed'] : measuredHz !== declaredHz ? ['sampling-rate-mismatch'] : [];
  const alignments = [...index(events, 256).values()].map(({ id, atMs }) => {
    if (!tick(atMs)) throw new TypeError('Invalid event timestamp');
    const segment = segments.findIndex(row => atMs >= row.startMs && atMs <= row.endMs);
    const status = segment >= 0 ? 'in-segment' : atMs < segments[0].startMs || atMs > segments.at(-1).endMs ? 'outside' : 'gap';
    return { id, status, segment: segment < 0 ? null : segment };
  });
  return { measuredHz, issues, alignments, features: segments.map(({ startMs, endMs, peaks }) => ({ startMs, endMs,
    pulseRate: peaks.length < 2 ? null : { value: 1000 * (peaks.length - 1) / (peaks.at(-1) - peaks[0]), unit: 'Hz' }
  })) };
}

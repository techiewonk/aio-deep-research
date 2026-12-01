const finite = Number.isFinite;

export const PEAK_SETTINGS = Object.freeze({ revision: 'peak-v1', axisUnit: 'toy-bin', baseline: 2 });

export function toyPeak(points) {
  if (!points.every(p => finite(p.x) && finite(p.value) && typeof p.saturated === 'boolean') ||
      points.some((p, i) => i > 0 && p.x <= points[i - 1].x)) throw new Error('require ordered finite points and saturation flags');
  const settings = PEAK_SETTINGS;
  const excluded = [];
  let peak = null;
  for (const { x, value, saturated } of points) {
    if (saturated) {
      excluded.push({ x, reason: 'saturated-uninterpretable' });
    } else {
      const corrected = value - settings.baseline;
      if (peak === null || corrected > peak.corrected) peak = { x, corrected };
    }
  }
  return { settings, peak, excluded };
}

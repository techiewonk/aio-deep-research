// Offline educational checks. No instruments, catalogs, or external tools.
const finite = Number.isFinite;
const pair = value => Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1]);
const declared = value => typeof value === 'string' && value.trim() !== '';

export function linearWcs(header, point, direction) {
  const { CRPIX, CRVAL, CDELT } = header;
  if (!Array.isArray(header.CTYPE) || header.CTYPE.length !== 2 || !header.CTYPE.every(t => t === 'LINEAR') ||
      !pair(CRPIX) || !pair(CRVAL) || !pair(CDELT) || CDELT.includes(0) || !pair(point) ||
      !['pixel-to-world', 'world-to-pixel'].includes(direction)) throw new Error('unsupported linear WCS');
  const result = point.map((value, i) => direction === 'pixel-to-world'
    ? CRVAL[i] + (value - CRPIX[i]) * CDELT[i]
    : CRPIX[i] + (value - CRVAL[i]) / CDELT[i]);
  if (!pair(result)) throw new Error('nonfinite WCS result');
  return result;
}

const fields = ['frame', 'epoch', 'timeScale', 'unit'];
const complete = d => d != null && fields.every(k => declared(d[k]));
const same = (a, b) => complete(a) && complete(b) && fields.every(k => a[k] === b[k]);

// No time-scale conversion is implemented. A different epoch needs an explicit
// toy mapping to the common epoch, not a silent replacement of source metadata.
export function compareMeasurements(records, { target, tolerance, alignment = [] } = {}) {
  if (records.length !== 2) throw new Error('expected two records');
  const originals = records.map(r => ({ ...r, declarations: { ...r.declarations },
    axisUnits: r.axisUnits?.slice(), position: r.position?.slice() }));
  const hold = reason => ({ state: 'held', reason, originals });
  const [a, b] = originals.map(r => r.declarations);
  if (declared(a.timeScale) && declared(b.timeScale) && a.timeScale !== b.timeScale) return hold('time-scale-mismatch');
  if (!complete(target)) return hold('comparison-basis-incomplete');
  if (!finite(tolerance) || tolerance <= 0) return hold('tolerance-undeclared');
  if (originals.some(r => !declared(r.revision) || !pair(r.position)) ||
      new Set(originals.map(r => r.revision)).size !== 2) return hold('invalid-source-record');
  if (alignment.length !== 2 || new Set(alignment.map(c => c?.sourceRevision)).size !== 2) return hold('missing-alignment-record');
  const prepared = [];
  for (const r of originals) {
    const entry = alignment.find(c => c?.sourceRevision === r.revision);
    const corrected = entry?.metadataCorrection;
    const source = corrected?.declarations ?? r.declarations;
    const axes = corrected?.axisUnits ?? r.axisUnits;
    if (corrected && (!declared(corrected.revision) ||
        (declared(r.declarations.timeScale) && corrected.declarations?.timeScale !== r.declarations.timeScale))) {
      return hold('invalid-metadata-correction');
    }
    if (!complete(source) || !Array.isArray(axes) || axes.length !== 2 || axes.some(u => u !== source.unit)) {
      return hold('source-metadata-incomplete-or-inconsistent');
    }
    if (source.timeScale !== target.timeScale) return hold('time-scale-mismatch');
    const { calibration, transform } = entry ?? {};
    if (!declared(calibration?.revision) || !pair(calibration.scale) || calibration.scale.includes(0) ||
        calibration.fromUnit !== source.unit || calibration.toUnit !== target.unit ||
        !declared(transform?.revision) || !pair(transform.offset) ||
        !same(transform.from, source) || !same(transform.to, target)) return hold('alignment-lineage-incomplete');
    const position = r.position.map((v, i) => v * calibration.scale[i] + transform.offset[i]);
    if (!pair(position)) return hold('nonfinite-alignment');
    prepared.push({ sourceRevision: r.revision, correctionRevision: corrected?.revision,
      calibrationRevision: calibration.revision, transformRevision: transform.revision, position });
  }
  const distance = Math.hypot(...prepared[0].position.map((v, i) => v - prepared[1].position[i]));
  if (!finite(distance)) return hold('nonfinite-distance');
  return { state: distance <= tolerance ? 'fixture-match' : 'outside-tolerance', originals,
    prepared, distance, tolerance, target: { ...target } };
}

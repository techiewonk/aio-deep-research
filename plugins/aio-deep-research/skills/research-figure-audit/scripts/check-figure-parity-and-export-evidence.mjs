import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// These are comparisons of supplied captures, not a browser or PDF reader.
export function figureParity({ ledgerBytes, ledgerPin, group, point, captures }) {
  if (!digest(ledgerPin) || sha256(ledgerBytes) !== ledgerPin) throw new Error('ledger pin mismatch');
  const { unit, places, rows } = JSON.parse(ledgerBytes);
  if (!Number.isInteger(places) || places < 0 || places > 8 || typeof unit !== 'string' || !unit.trim()) throw new Error('invalid display format');
  if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('duplicate ledger row');
  const filtered = rows.filter(r => group === null || r.group === group);
  const display = ({ id, label, value, lower, upper }) => {
    if (![value, lower, upper].every(Number.isFinite) || lower > value || upper < value) throw new Error(`invalid interval: ${id}`);
    return { id, label, value: value.toFixed(places), lower: lower.toFixed(places), upper: upper.toFixed(places), unit };
  };
  const selected = filtered.find(r => r.id === point);
  if (!selected) throw new Error('selected point outside the current group');
  const expected = {
    tooltip: display(selected), chart: filtered.map(display), linked: filtered.map(display),
    fallback: filtered.map(display), publication: rows.map(display),
    caption: { group, count: filtered.length, unit },
  };
  return Object.entries(expected).flatMap(([surface, value]) => {
    const capture = captures[surface];
    if (!capture) return [{ surface, finding: 'missing-capture' }];
    if (capture.ledgerSha256 !== ledgerPin) return [{ surface, finding: 'stale-ledger' }];
    return equal(capture.display, value) ? [] : [{ surface, finding: 'display-mismatch' }];
  });
}

// A bounded, monochrome text figure: each character is one percentage point.
// Declared symbol order determines the segments, not the order in any column.
export function compositionProof(tableBytes, pinnedSha256, symbols) {
  if (!digest(pinnedSha256) || sha256(tableBytes) !== pinnedSha256) throw new Error('table pin mismatch');
  if (!symbols.length || new Set(symbols).size !== symbols.length || !symbols.every(s => /^[A-Z]$/.test(s))) throw new Error('invalid symbol order');
  const columns = JSON.parse(tableBytes);
  if (!Array.isArray(columns) || !columns.length || columns.length > 40 ||
      columns.some(c => !Number.isSafeInteger(c.position) || c.position < 1) ||
      new Set(columns.map(c => c.position)).size !== columns.length) throw new Error('invalid positions');
  const findings = [];
  for (const { position, points } of columns) {
    for (const symbol of symbols) if (!Object.hasOwn(points, symbol)) findings.push({ position, symbol, finding: 'omitted-symbol' });
    const entries = Object.entries(points);
    if (entries.some(([s, n]) => !symbols.includes(s) || !Number.isInteger(n) || n < 0 || n > 100)) {
      findings.push({ position, finding: 'invalid-entry' });
    } else if (entries.reduce((sum, [, n]) => sum + n, 0) !== 100) {
      findings.push({ position, finding: 'not-normalized' });
    }
  }
  const stacks = findings.length ? null : columns.map(({ position, points }) => ({
    position, glyphs: symbols.map(s => s.repeat(points[s])).join(''),
  }));
  const plot = stacks && Array.from({ length: 100 }, (_, row) =>
    stacks.map(({ glyphs }) => glyphs[99 - row]).join(' ')).join('\n');
  return { tableSha256: pinnedSha256, findings, positions: columns.map(c => c.position), plot };
}

export function sceneProvenance({ sourceBytes, sourcePin, units, renderBytes, receipt }) {
  if (!digest(sourcePin) || sha256(sourceBytes) !== sourcePin) throw new Error('source pin mismatch');
  const findings = [];
  if (receipt.renderSha256 !== sha256(renderBytes)) findings.push('stale-render-receipt');
  if (receipt.sourceSha256 !== sourcePin) findings.push('different-source');
  if (!units || receipt.units !== units) findings.push('unexpected-units');
  const camera = receipt.camera;
  const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  if (!camera || !vector(camera.eye) || !vector(camera.target) || camera.eye.every((v, i) => v === camera.target[i])) findings.push('invalid-camera');
  return { sourceSha256: sourcePin, renderSha256: sha256(renderBytes), units: receipt.units, camera, findings };
}

export function disclosureWorklist({ policyRevision, exports }) {
  if (typeof policyRevision !== 'string' || !policyRevision.trim()) throw new Error('missing policy revision');
  return exports.map(({ id, bytes, disclosure }) => {
    const exportSha256 = sha256(bytes);
    const findings = [];
    if (!disclosure || disclosure.exportSha256 !== exportSha256 || disclosure.policyRevision !== policyRevision) findings.push('stale-or-missing-disclosure');
    return { id, exportSha256, findings, releaseAuthorization: 'owner-decision-required' };
  });
}

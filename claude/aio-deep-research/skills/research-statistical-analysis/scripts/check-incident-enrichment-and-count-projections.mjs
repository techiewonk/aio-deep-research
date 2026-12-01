import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { countAudit, signalAudit } from './check-incident-panel-and-count-audit-replays.mjs';
export { reportPathwayEvidence as annotationReceipt } from './check-owner-fit-held-enrichment.mjs';

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');

export function readFixture() {
  const url = new URL('../assets/incident-enrichment-and-count-projections.md', import.meta.url);
  const text = readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one fixture block');
  return JSON.parse(blocks[0][1]);
}

export function incidentReceipt({ stage, reports, exposureByDevice }) {
  if (stage !== 'after-fictional-release') throw new Error('Expected the fictional post-release fixture');
  const { ledger, cells, cases, status } = signalAudit(reports);
  const devices = ['desk-a', 'desk-b'];
  const missingExposure = devices.filter((device, i) => {
    const value = exposureByDevice?.[device];
    const casesAtDevice = cells[i][0] + cells[i][1];
    return !Number.isSafeInteger(value) || value <= 0 || value < casesAtDevice;
  });
  const exposure = missingExposure.length ? null : devices.reduce((n, device) => n + exposureByDevice[device], 0);
  if (exposure !== null && !Number.isSafeInteger(exposure)) throw new Error('Invalid pooled exposure');
  return {
    stage, ledger, caseCount: cases, cells,
    descriptiveFlag: status,
    missingExposure,
    pooledReportRate: exposure === null ? null : cases / exposure,
    interpretation: { status: 'held', handoff: 'qualified-review', reviewCompleted: false },
  };
}

export function contrastReceipt(input, direction) {
  const { testing, estimation, dataSha256, contrast } = countAudit(input, direction);
  const effects = new Map(estimation.rows.map(row => [row.id, row.point]));
  const full = testing.rows.map(row => ({ ...row, effect: effects.get(row.id) }));
  return {
    dataSha256, contrast,
    adjustmentFamily: { method: 'Holm', rowIds: full.map(row => row.id) },
    full,
    filtered: full.filter(row => row.adjustedP <= 0.25),
  };
}

function projection(receipt, kind, rows) {
  return {
    kind, contrastId: receipt.contrast.id, adjustedOutputSha256: digest(receipt.full),
    sourceTableSha256: digest(rows),
    rows: rows.map(({ id, adjustedP, effect }) => ({ id, adjustedP, effect })),
  };
}

export function projectionManifests(receipt) {
  return [projection(receipt, 'volcano', receipt.full), projection(receipt, 'heatmap', receipt.filtered)];
}

export function verifyProjectionManifests(receipt, manifests) {
  if (!isDeepStrictEqual(manifests, projectionManifests(receipt))) {
    throw new Error('Projection does not resolve to the exact contrast output');
  }
}

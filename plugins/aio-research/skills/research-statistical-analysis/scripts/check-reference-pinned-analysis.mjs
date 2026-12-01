import { readFileSync } from 'node:fs';
import { requireThat } from './reference-pinned-analysis-guards.mjs';

export { auditEnrichment } from './check-enrichment-provenance.mjs';
export { auditMeasurement } from './check-measurement-conversion-uncertainty.mjs';

export function readAnalysisTailFixture() {
  const asset = new URL('../assets/reference-pinned-analysis.md', import.meta.url);
  const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 1, 'Expected one local JSON fixture block.');
  return JSON.parse(blocks[0][1]);
}

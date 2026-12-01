import { readFileSync } from 'node:fs';
import { auditEnrichment } from './check-enrichment-provenance.mjs';

export function readHeldEnrichmentFixture() {
  const asset = new URL('../assets/owner-fit-held-enrichment.md', import.meta.url);
  const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
  const blocks = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one local JSON fixture block.');
  return JSON.parse(blocks[0][1]);
}

export function reportPathwayEvidence(input) {
  const audit = auditEnrichment(input);
  const counts = {
    submittedEntries: input.list.ids.length,
    duplicateEntries: audit.duplicates.length,
    uniqueSubmitted: audit.coverage.submitted,
    mapped: audit.eligible.length + audit.outsideBackground.length,
    unmapped: audit.unmapped.length,
    mappedOutsideBackground: audit.outsideBackground.length,
    eligibleMapped: audit.eligible.length,
    eligibleCanonicalIds: audit.canonicalIds.length,
  };
  return {
    status: audit.status,
    counts,
    unmappedIds: audit.unmapped,
    eligibleBackgroundSize: audit.eligibleUniverseSize,
    lineage: audit.lineage,
    familySha256: audit.familySha256,
    method: audit.method,
    plannedPathways: audit.plannedTerms,
    table: audit.results.map(row => ({
      pathway: row.term,
      eligiblePathwaySize: row.eligibleTermSize,
      overlapCount: row.overlap.length,
      rawTail: row.rawTail,
      rawP: row.rawP,
      adjustedP: row.adjustedP,
    })),
  };
}

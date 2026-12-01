// These receipts accept declared, normalized, fictional worklists. They never compute a pooled estimate.
export function compatibilityReceipt(plan, manifests, rows) {
  const batches = new Set();
  const repeatedBatches = new Set();
  const samples = new Set();
  const repeatedSamples = new Set();
  const incompatibleBatches = [];
  for (const manifest of manifests) {
    const { batch, sampleIds, build, interval } = manifest;
    if (batches.has(batch)) repeatedBatches.add(batch);
    batches.add(batch);
    const issues = [];
    if (build !== plan.build) issues.push('incompatible-build');
    if (interval !== plan.interval) issues.push('incompatible-interval');
    if (issues.length) incompatibleBatches.push({ batch, build, interval, issues });
    for (const id of sampleIds) {
      if (samples.has(id)) repeatedSamples.add(id);
      samples.add(id);
    }
  }
  const missingBatches = plan.expectedBatches.filter(id => !batches.has(id));
  const unexpectedBatches = [...batches].filter(id => !plan.expectedBatches.includes(id));
  const results = rows.map(row => {
    const issues = [];
    if (row.build !== plan.build) issues.push('incompatible-build');
    if (row.interval !== plan.interval) issues.push('incompatible-interval');
    if (row.definition !== plan.definition || row.scope !== plan.scope) issues.push('unverified-alignment');
    if (!(plan.families.get(row.family)?.includes(row.endpoint))) issues.push('undeclared-family-member');
    if (!row.units) issues.push('missing-units');
    if (row.status !== 'reported') issues.push('not-reported');
    if (row.status === 'reported' && !Number.isFinite(row.value)) issues.push('missing-value');
    return { ...row, value: row.status === 'reported' ? row.value : null, eligible: !issues.length, issues };
  });
  const familyAccounting = [...plan.families].map(([family, endpoints]) => ({
    family,
    members: endpoints.map(endpoint => ({ endpoint,
      eligibleRows: results.filter(row => row.family === family && row.endpoint === endpoint && row.eligible).length,
      excludedRows: results.filter(row => row.family === family && row.endpoint === endpoint && !row.eligible).length,
    })),
  }));
  const manifestIssues = [missingBatches, unexpectedBatches, [...repeatedBatches], [...repeatedSamples], incompatibleBatches];
  return {
    missingBatches, unexpectedBatches, repeatedBatches: [...repeatedBatches], repeatedSamples: [...repeatedSamples], incompatibleBatches,
    manifestCompatible: manifestIssues.every(issues => issues.length === 0),
    results, familyAccounting, pooledCount: null, pooledEffect: null,
    completeReadVerified: false, roundTripVerified: false,
  };
}

export function auditCuration(acquired, reviewed, exported, maxDrift) {
  if (!Number.isFinite(maxDrift) || maxDrift < 0) throw new Error('invalid drift threshold');
  const inventory = new Map();
  const decisions = new Map();
  const seenExports = new Set();
  const issues = [];
  const issue = (code, id) => issues.push({ code, id });
  const driftingIds = [];
  for (const row of acquired) {
    if (inventory.has(row.id)) issue('duplicate-acquired-id', row.id);
    inventory.set(row.id, row);
  }
  for (const row of reviewed) {
    if (decisions.has(row.id)) issue('duplicate-review-id', row.id);
    decisions.set(row.id, row);
    const source = inventory.get(row.id);
    if (!source) issue('unknown-reviewed-id', row.id);
    else if (source.channel !== row.channel) issue('misaligned-review-channel', row.id);
    if (!['keep', 'exclude'].includes(row.decision)) issue('invalid-decision', row.id);
    if (!Number.isFinite(row.drift)) issue('missing-drift', row.id);
    else if (Math.abs(row.drift) > maxDrift) driftingIds.push(row.id);
  }
  for (const id of inventory.keys()) if (!decisions.has(id)) issue('missing-review', id);
  for (const row of exported) {
    if (seenExports.has(row.id)) issue('duplicate-exported-id', row.id);
    seenExports.add(row.id);
    const source = inventory.get(row.id);
    const review = decisions.get(row.id);
    if (!source || !review) issue('unexpected-export-id', row.id);
    else {
      if (review.decision === 'exclude') issue('excluded-id-reappeared', row.id);
      if (source.channel !== row.channel) issue('misaligned-export-channel', row.id);
    }
  }
  const keptIds = [...decisions.values()].filter(row => row.decision === 'keep').map(row => row.id);
  for (const id of keptIds) if (!seenExports.has(id)) issue('missing-kept-id', id);
  return { acquired: acquired.length, reviewed: reviewed.length, exported: exported.length,
    expectedExport: keptIds.length, keptIds, driftingIds, issues, accepted: issues.length === 0 };
}

export function auditCrosswalk(labelToId, featureToId, rows) {
  const mapped = rows.map(row => ({ ...row, dialectId: labelToId.get(row.dialect) ?? null,
    featureId: featureToId.get(row.feature) ?? null }));
  const dialectIds = [...new Set(mapped.map(row => row.dialectId).filter(id => id !== null))];
  const unmatched = mapped.filter(row => row.dialectId === null || row.featureId === null);
  const pooledAllowed = mapped.length > 0 && dialectIds.length === 1 &&
    new Set(mapped.map(row => row.featureId)).size === 1 && unmatched.length === 0;
  return { mapped, dialectIds, unmatched, pooledAllowed };
}

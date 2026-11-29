const options = ['local', 'hosted'];

function exactKeys(record, keys) {
  return record != null && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));
}

function boundedInteger(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function cheapest(candidates, costs) {
  if (!candidates.length || candidates.some(id => costs[id] === null)) return null;
  if (candidates.length === 1) return candidates[0];
  if (costs.local === costs.hosted) return null;
  return costs.local < costs.hosted ? 'local' : 'hosted';
}

export function checkComputeCostCrossoverFixture(record) {
  if (!exactKeys(record, ['kind', 'qualityFloorPct', 'pricing', 'workloads']) ||
      record.kind !== 'toy-compute-cost-v1' || !boundedInteger(record.qualityFloorPct, 0, 100) ||
      !exactKeys(record.pricing, options) || !Array.isArray(record.workloads) || record.workloads.length !== 2) {
    throw new TypeError('Expected a toy compute record with one percent floor and two workloads.');
  }

  for (const id of options) {
    const rates = record.pricing[id];
    if (!exactKeys(rates, ['fixedUsdCentsPerMonth', 'variableUsdCentsPerJob']) ||
        !Object.values(rates).every(value => value === null || boundedInteger(value, 0, 1_000_000))) {
      throw new TypeError(`Expected bounded USD cent rates or explicit null for ${id}.`);
    }
  }

  const workloads = [];
  for (const row of record.workloads) {
    if (!exactKeys(row, ['jobsPerMonth', 'accuracyPct']) ||
        !boundedInteger(row.jobsPerMonth, (workloads.at(-1)?.jobsPerMonth ?? 0) + 1, 1_000_000) ||
        !exactKeys(row.accuracyPct, options) ||
        !Object.values(row.accuracyPct).every(value => value === null || boundedInteger(value, 0, 100))) {
      throw new TypeError('Expected distinct ascending monthly job counts with percent accuracy or explicit null.');
    }
    const modeledUsdCentsPerMonth = {};
    const qualityGate = {};
    for (const id of options) {
      const { fixedUsdCentsPerMonth, variableUsdCentsPerJob } = record.pricing[id];
      modeledUsdCentsPerMonth[id] = fixedUsdCentsPerMonth === null || variableUsdCentsPerJob === null
        ? null : fixedUsdCentsPerMonth + row.jobsPerMonth * variableUsdCentsPerJob;
      const accuracy = row.accuracyPct[id];
      qualityGate[id] = accuracy === null ? 'unknown' : accuracy >= record.qualityFloorPct ? 'pass' : 'veto';
    }
    workloads.push({
      ...row,
      modeledUsdCentsPerMonth,
      rawCheapest: cheapest(options, modeledUsdCentsPerMonth),
      qualityGate,
      cheapestAmongQualityPasses: cheapest(options.filter(id => qualityGate[id] === 'pass'), modeledUsdCentsPerMonth),
    });
  }

  const { local, hosted } = record.pricing;
  let breakEvenJobsPerMonth = null;
  if (options.every(id => Object.values(record.pricing[id]).every(value => value !== null))) {
    const difference = hosted.variableUsdCentsPerJob - local.variableUsdCentsPerJob;
    if (difference !== 0) {
      const intersection = (local.fixedUsdCentsPerMonth - hosted.fixedUsdCentsPerMonth) / difference;
      if (intersection > 0) breakEvenJobsPerMonth = intersection;
    }
  }
  return { qualityFloorPct: record.qualityFloorPct, pricing: record.pricing, breakEvenJobsPerMonth, workloads };
}

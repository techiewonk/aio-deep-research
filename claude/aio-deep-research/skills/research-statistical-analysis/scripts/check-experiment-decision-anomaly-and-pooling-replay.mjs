import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { design, decision } from './check-interface-experiment-decision.mjs';
import { anomalyReceipt, reconciledAnomalies } from './check-result-anomaly-reconciliation.mjs';
import { missingDataAudit } from './check-frozen-missing-data-pooling.mjs';

export { design, decision, anomalyReceipt, reconciledAnomalies, missingDataAudit };

const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

export function fragmentOne() {
  return {
    below: decision([{ day: 14, assigned: [400, 400], repeatHelp: [10, 11], completions: [120, 112] }]),
    mismatch: decision([{ day: 7, assigned: [70, 30], repeatHelp: [7, 3] }]),
    imprecise: decision([{ day: 14, assigned: [400, 400], repeatHelp: [10, 11], completions: [120, 164] }]),
    breach: decision([{ day: 7, assigned: [100, 100], repeatHelp: [5, 10] }]),
    anomaliesBefore: anomalyReceipt(), anomaliesAfter: reconciledAnomalies(),
  };
}

export function fragmentTwo() {
  const monitor = { day: 7, assigned: [100, 100], repeatHelp: [0, 0] };
  return {
    missing: missingDataAudit(),
    pilot: decision([{ day: 14, assigned: [100, 100], repeatHelp: [5, 6], completions: [20, 50] }]),
    pilotBreach: decision([{ day: 14, assigned: [100, 100], repeatHelp: [5, 12], completions: [20, 50] }]),
    plannedImprecise: decision([monitor, { day: 14, assigned: [360, 360], repeatHelp: [9, 10], completions: [108, 147] }]),
    simultaneous: decision([{ day: 7, assigned: [70, 30], repeatHelp: [7, 9] }]),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  requireThat(process.argv.length === 2, 'This checker takes no arguments.');
  console.log(JSON.stringify({ fragmentOne: fragmentOne(), fragmentTwo: fragmentTwo() }, null, 2));
}

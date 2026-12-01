import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const asset = new URL('../assets/guardrail-restoration-evidence.md', import.meta.url);
const pins = {
  plan: '171c5420573b33fee847eb41a722c25f51f9aa42e7936254b6311beddc908b65',
  record: '326e0501b353f02de1f730ebb97b54c926d7a873cf354700fe4b723bc7630b67',
};

export function loadFixture(bytes = readFileSync(asset)) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 16_384) throw new Error('Expected a bounded fixture buffer');
  const text = bytes.toString('latin1'); // Preserve exact bytes until after the digest check.
  const fixture = {};
  for (const [name, pin] of Object.entries(pins)) {
    const opener = new RegExp('^```guardrail-' + name + '[^\\r\\n]*$', 'gm');
    const block = new RegExp('^```guardrail-' + name + '\\r?\\n([^\\r\\n]{1,1024})\\r?\\n```$', 'm');
    const match = block.exec(text);
    if ([...text.matchAll(opener)].length !== 1 || !match) throw new Error(`Invalid ${name} block`);
    const payload = Buffer.from(match[1], 'latin1');
    if (createHash('sha256').update(payload).digest('hex') !== pin) throw new Error(`${name} digest mismatch`);
    fixture[name] = JSON.parse(payload.toString('utf8'));
  }
  return fixture;
}

const inWindow = (at, [start, end]) => Number.isSafeInteger(at) && start <= at && at < end;
const validValue = value => Number.isSafeInteger(value) && value >= 0;

// Only reconcile evidence. No callable action, configuration writer, or rollback command.
export function replay(plan, record) {
  const { intervention, observation, readback, check } = record;
  const { metric, operator, threshold } = plan.guardrail;
  const validIntervention = record.planId === plan.id &&
    inWindow(intervention?.effectiveAt, plan.interventionWindow) &&
    !isDeepStrictEqual(plan.proposed, plan.baseline) &&
    isDeepStrictEqual(intervention.settings, plan.proposed);
  const breached = validIntervention && operator === '>=' &&
    observation?.metric === metric && inWindow(observation.at, plan.observationWindow) &&
    inWindow(observation.at, plan.interventionWindow) && observation.at >= intervention.effectiveAt &&
    validValue(observation.value) && observation.value >= threshold;
  const settingsMatch = breached && inWindow(readback?.at, plan.restorationWindow) &&
    readback.at > observation.at && typeof readback.snapshotId === 'string' &&
    readback.snapshotId.length > 0 && isDeepStrictEqual(readback.settings, plan.baseline);
  const freshCheckMatches = settingsMatch && inWindow(check?.at, plan.restorationWindow) &&
    check.at > readback.at && check.snapshotId === readback.snapshotId &&
    check.probe === plan.probe && check.metric === metric && validValue(check.value) && check.value < threshold;

  return {
    planId: plan.id,
    interventionWindow: plan.interventionWindow,
    observationWindow: plan.observationWindow,
    restorationWindow: plan.restorationWindow,
    effectiveChange: validIntervention ? { at: intervention.effectiveAt, from: plan.baseline, to: intervention.settings } : null,
    guardrail: plan.guardrail,
    stop: breached ? { decision: 'stop', at: observation.at, value: observation.value } : null,
    restoration: !breached ? 'not-triggered' : freshCheckMatches ? 'evidence-ready-for-review' : 'pending',
    caseStatus: 'open',
    rollbackExecuted: false,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { plan, record } = loadFixture();
  const checkpoints = [
    ['stop', { ...record, readback: null, check: null }],
    ['readback', { ...record, check: null }],
    ['fresh-check', record],
  ];
  console.log(JSON.stringify(checkpoints.map(([checkpoint, evidence]) => ({ checkpoint, ...replay(plan, evidence) })), null, 2));
}

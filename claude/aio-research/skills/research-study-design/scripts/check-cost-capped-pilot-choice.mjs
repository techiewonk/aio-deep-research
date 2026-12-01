import { createHash } from 'node:crypto';

const bounded = (value, max) => Number.isSafeInteger(value) && value > 0 && value <= max;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const maxLedgerRows = 64;

export function checkCostCappedPilotChoice(bytes, expectedSha256, ledger) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 8192) throw new Error('Expected at most 8 KiB of Markdown bytes.');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (expectedSha256 !== sha256) throw new Error('Markdown SHA-256 mismatch.');
  const markdown = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const blocks = [...markdown.matchAll(/^```cost-capped-pilot-choice-v1\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one cost-capped-pilot-choice-v1 block.');
  const { minDesksPerArm, limits, options } = JSON.parse(blocks[0][1]);
  if (!bounded(minDesksPerArm, 8) || !bounded(limits?.attempts, maxLedgerRows) ||
      !bounded(limits.exposures, maxLedgerRows) || !bounded(limits.credits, 10_000) ||
      !Array.isArray(options) || options.length !== 2) throw new Error('Invalid pilot plan.');

  const ids = new Set();
  const candidates = [];
  const comparisons = options.map(option => {
    const { id: name, control, reminder, attemptsPerDesk, exposuresPerDesk, creditsPerAttempt } = option;
    if (!id(name) || ids.has(name) || ![control, reminder].every(arm =>
      Array.isArray(arm) && bounded(arm.length, 8) && arm.every(id)) ||
      ![attemptsPerDesk, exposuresPerDesk].every(cap => cap === null || bounded(cap, 16)) ||
      !bounded(creditsPerAttempt, 1000)) throw new Error('Invalid pilot alternative.');
    ids.add(name);
    const desks = [...control, ...reminder];
    if (new Set(desks).size !== desks.length) throw new Error('A desk must appear only once, in one arm.');
    const reasons = [];
    if (control.length < minDesksPerArm || reminder.length < minDesksPerArm) reasons.push('insufficient-independent-desks');
    let worstCase = null;
    if (attemptsPerDesk === null || exposuresPerDesk === null) {
      reasons.push('uncapped');
    } else {
      if (exposuresPerDesk > attemptsPerDesk) throw new Error('Exposure ceiling exceeds attempt ceiling.');
      const attempts = desks.length * attemptsPerDesk;
      worstCase = { attempts, exposures: desks.length * exposuresPerDesk, credits: attempts * creditsPerAttempt };
      for (const metric of Object.keys(worstCase)) {
        if (worstCase[metric] > limits[metric]) reasons.push(`${metric}-overrun`);
      }
    }
    if (!reasons.length) candidates.push({ option, credits: worstCase.credits });
    return { id: name, independentDesks: { control: control.length, reminder: reminder.length }, worstCase, reasons };
  });
  candidates.sort((a, b) => a.credits - b.credits || (a.option.id < b.option.id ? -1 : 1));
  const selected = candidates[0]?.option ?? null;
  return {
    sha256, comparisons, selected: selected?.id ?? null,
    checkpoint: ledger === undefined ? null : checkClosedLedger(selected, limits, ledger),
    runAuthorized: false,
  };
}

function checkClosedLedger(selected, limits, ledger) {
  if (!Array.isArray(ledger) || ledger.length > maxLedgerRows) throw new Error('Invalid or oversized closed attempt ledger.');
  if (!selected) return { decision: 'stop-no-eligible-plan' };
  if (selected.exposuresPerDesk !== 1) throw new Error('Checkpoint requires one exposure per desk.');
  const { control, reminder, attemptsPerDesk, creditsPerAttempt } = selected;
  const byDesk = new Map([...control, ...reminder].map(desk => [desk, { attempts: 0, exposed: false, onTime: null }]));
  const used = { attempts: 0, exposures: 0, credits: 0 };
  for (const [index, row] of ledger.entries()) {
    if (!Array.isArray(row) || row.length !== 3) throw new Error('Expected [desk, exposed, onTime] ledger rows.');
    const [desk, exposed, onTime] = row;
    if (typeof exposed !== 'boolean' || (onTime !== null && (!exposed || typeof onTime !== 'boolean'))) {
      throw new Error('Invalid exposure or outcome.');
    }
    used.attempts++;
    used.exposures += Number(exposed);
    used.credits += creditsPerAttempt;
    const state = byDesk.get(desk);
    if (!state || state.exposed || ++state.attempts > attemptsPerDesk ||
        Object.keys(used).some(metric => used[metric] > limits[metric])) {
      return { decision: 'stop-deviation', firstViolationAtAttempt: index + 1, usedThroughViolation: used };
    }
    state.exposed = exposed;
    state.onTime = onTime;
  }
  if ([...byDesk.values()].some(({ onTime }) => onTime === null)) return { decision: 'stop-inconclusive', used };
  const count = arm => arm.filter(desk => byDesk.get(desk).onTime).length;
  const difference = count(reminder) - count(control);
  const decision = difference >= 2 ? 'stop-signal-review' : difference === 1 ? 'iterate-on-paper' : 'stop-no-signal';
  return { decision, difference, used };
}

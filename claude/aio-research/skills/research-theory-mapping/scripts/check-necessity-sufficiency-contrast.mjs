import { pathToFileURL } from 'node:url';

// Frozen binary toy rule. State order is A (component), B (partner), C (override).
const factors = ['A', 'B', 'C'];
const outcome = state => state[2] === '1' || (state[0] === '1' && state[1] === '1');

export function assessContrast({ kind, from, to }) {
  if (!['removal', 'isolated-addition'].includes(kind) ||
      ![from, to].every(state => typeof state === 'string' && /^[01]{3}$/.test(state) && state.length === 3)) {
    throw new TypeError('Expected a supported contrast and two three-bit A/B/C states');
  }
  const changed = factors.filter((_, i) => from[i] !== to[i]);
  const heldFixed = factors.filter((_, i) => from[i] === to[i]);
  const [before, after] = [outcome(from), outcome(to)];
  const record = { kind, from, to, changed, heldFixed, before, after };
  const removal = kind === 'removal';
  if (changed.some(factor => factor !== 'A')) {
    return { ...record, judgment: 'unknown', reason: 'non-focal-factor-changed' };
  }
  const direction = removal ? '10' : '01';
  if (from[0] + to[0] !== direction || (removal ? !before : before || from[1] !== '0')) {
    return { ...record, judgment: 'unknown', reason: 'not-a-valid-baseline-or-intervention' };
  }
  const supported = removal ? !after : after;
  return { ...record, judgment: supported ? 'yes' : 'no', reason: 'controlled-contrast' };
}

function checkFlip() {
  const baseline = '000';
  const baselineOutcome = outcome(baseline);
  // Enumerate all subsets of {A, B}, smallest first, with C held off.
  const cases = [[], ['A'], ['B'], ['A', 'B']].map(toggled => {
    const state = factors.map((factor, i) => toggled.includes(factor) ? '1' : baseline[i]).join('');
    return { toggled, state, outcome: outcome(state) };
  });
  const firstFlip = cases.find(row => row.outcome !== baselineOutcome);
  return { baseline, heldFixed: { C: '0' }, cases, minimalFlip: firstFlip?.toggled ?? null };
}

export function checkFrozenModel() {
  return {
    removal: assessContrast({ kind: 'removal', from: '110', to: '010' }),
    isolatedAddition: assessContrast({ kind: 'isolated-addition', from: '000', to: '100' }),
    confoundedRemoval: assessContrast({ kind: 'removal', from: '110', to: '011' }),
    confoundedAddition: assessContrast({ kind: 'isolated-addition', from: '000', to: '101' }),
    flip: checkFlip(),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(checkFrozenModel(), null, 2));
}

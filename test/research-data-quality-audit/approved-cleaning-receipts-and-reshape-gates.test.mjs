import assert from 'node:assert/strict';
import { test } from 'node:test';

// Synthetic counts from a sorting tray. Row IDs identify physical rows; keys identify trays.
const raw = Object.freeze([
  { id: 'a', key: 'red', label: ' Plain ', applicable: true, am: 12, pm: 9 },
  { id: 'b', key: 'blue', label: 'plain', applicable: true, am: 99, pm: 10 },
  { id: 'c', key: 'green', label: 'plain', applicable: true, am: -1, pm: 5 },
  { id: 'd', key: 'white', label: 'plain', applicable: true, am: '', pm: 8 },
  { id: 'e', key: 'black', label: 'plain', applicable: false, am: 0, pm: 0 },
  { id: 'f', key: 'yellow', label: 'plain', applicable: true, am: null, pm: 7 },
].map(Object.freeze));
const change = (id, field, before, after) => ({ id, field, before, after });
const normalize = {
  id: 'label', intent: 'Normalize the recorded sorting label', assumption: 'Spaces and case are formatting only',
  approved: [change('a', 'label', ' Plain ', 'plain')],
  apply: rows => rows.map(row => ({ ...row, label: row.label.trim().toLowerCase() })),
};
const correctA = {
  id: 'transcription', intent: 'Correct one transcription', assumption: 'Reviewed tally for a is 10',
  approved: [change('a', 'am', 12, 10)],
  apply: rows => rows.map(row => row.id === 'a' ? { ...row, am: 10 } : row),
};
const correctInvalid = {
  id: 'recount', intent: 'Resolve the impossible count', assumption: 'Reviewed source recount for c is 5',
  approved: [change('c', 'am', -1, 5)],
  apply: rows => rows.map(row => row.id === 'c' ? { ...row, am: 5 } : row),
};
const fillBlank = {
  id: 'paired-fill', intent: 'Fill the approved missing morning count',
  assumption: 'The same tray’s afternoon reading is an approved proxy for d only',
  approved: [change('d', 'am', '', 8)],
  apply: rows => rows.map(row => row.id === 'd' && row.am === '' ? { ...row, am: row.pm } : row),
};

function auditStep(before, after, rule) {
  const prior = new Map(before.map(row => [row.id, row]));
  const next = new Map(after.map(row => [row.id, row]));
  const removed = before.filter(row => !next.has(row.id)).map(row => row.id);
  const added = after.filter(row => !prior.has(row.id)).map(row => row.id);
  const ledger = before.filter(row => next.has(row.id)).map(row => ({ before: row, after: next.get(row.id) }));
  const observed = ledger.flatMap(({ before, after }) =>
    [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter(field => !Object.is(before[field], after[field]))
      .map(field => change(before.id, field, before[field], after[field])));
  const issues = [];
  if (prior.size !== before.length || next.size !== after.length) issues.push('duplicate-row-id');
  if (removed.length || added.length || before.length !== after.length) issues.push('unexpected-row-membership');
  if (observed.length !== rule.approved.length || observed.some((edit, i) => {
    const expected = rule.approved[i];
    return Object.keys(edit).some(field => !Object.is(edit[field], expected[field]));
  })) issues.push('unauthorized-cell-diff');
  return {
    id: rule.id, intent: rule.intent, assumption: rule.assumption, approved: rule.approved,
    counts: { before: before.length, after: after.length, retained: ledger.length,
      removed: removed.length, added: added.length, changedRows: new Set(observed.map(edit => edit.id)).size },
    removed, added, observed, ledger, issues,
  };
}

// Frozen output grain: one row per declared tray and period, including blank readings.
const periods = ['am', 'pm'];
const trays = ['red', 'blue', 'green', 'white', 'black', 'yellow'];
const cell = (key, period) => `${key}/${period}`;
function reshape(rows) {
  const long = rows.flatMap(row => periods.map(period => ({ key: row.key, period, reading: row[period] })));
  const grain = new Map(trays.flatMap(key => periods.map(period => [cell(key, period), 0])));
  const unexpected = new Set();
  for (const row of long) {
    const id = cell(row.key, row.period);
    if (grain.has(id)) grain.set(id, grain.get(id) + 1);
    else unexpected.add(id);
  }
  const fanOut = [...grain].filter(([, count]) => count > 1);
  const missing = [...grain].filter(([, count]) => count === 0).map(([id]) => id);
  const issues = [
    ...(fanOut.length ? ['reshape-fan-out'] : []),
    ...(missing.length || unexpected.size ? ['reshape-key-mismatch'] : []),
    ...(grain.size !== long.length ? ['reshape-row-count-mismatch'] : []),
  ];
  return { long, audit: { expectedRows: grain.size, observedRows: long.length, fanOut, issues } };
}

function review(input, rules, toLong = false) {
  let rows = structuredClone(input);
  const steps = [];
  for (const rule of rules) {
    const next = rule.apply(structuredClone(rows));
    const step = auditStep(rows, next, rule);
    steps.push(step);
    if (step.issues.length) return { steps, blockedAt: rule.id, handoff: null };
    rows = next;
  }
  if (!toLong) return { steps, blockedAt: null, handoff: rows };
  const { long, audit } = reshape(rows);
  const blockedAt = audit.issues.length ? 'reshape' : null;
  return { steps, reshape: audit, blockedAt, handoff: blockedAt ? null : long };
}

// Frozen protocol: applicable counts are integers in [0,100]; review valid values >60.
function classify({ applicable, am }) {
  if (!applicable && am === 0) return 'inapplicable-zero';
  if (typeof am === 'string' && am.trim() === '') return 'blank';
  if (am === null) return 'recorded-null';
  if (!applicable || !Number.isInteger(am) || am < 0 || am > 100) return 'impossible';
  return am > 60 ? 'rare-valid' : 'ordinary';
}

function dispositions(rows, impossibleDecision) {
  return rows.flatMap(row => {
    switch (classify(row)) {
      case 'rare-valid': return [{ id: row.id, category: 'rare-valid', action: 'retain', reason: 'within frozen range' }];
      case 'impossible': return [{ id: row.id, category: 'impossible', action: impossibleDecision?.id === row.id ?
        impossibleDecision.action : 'unresolved', reason: 'outside frozen range' }];
      case 'blank': return [{ id: row.id, category: 'blank', action: 'retain-missing', reason: 'no approved morning reading' }];
      default: return [];
    }
  });
}

// Diagnostic comparison only: the raw mean includes the invalid numeric value.
function diagnosticMean(rows) {
  const values = rows.filter(row => row.applicable && typeof row.am === 'number').map(row => row.am);
  return { n: values.length, mean: values.reduce((sum, value) => sum + value, 0) / values.length };
}

const deletingCorrection = {
  ...correctA, apply: rows => correctA.apply(rows).filter(row => row.id !== 'd'),
};
const repeatedTray = () => [...raw, { ...raw[0], id: 'g' }];

// S-11aecaff252d0180 / 6a2e8cfc… original.
test('overlapping rules reconcile separately and stop at the unexpected deletion', () => {
  let laterRan = false;
  const receipt = review(raw, [normalize, deletingCorrection, {
    ...fillBlank, apply: rows => { laterRan = true; return rows; },
  }], true);
  const [first, second] = receipt.steps;
  assert.deepEqual(first.counts, { before: 6, after: 6, retained: 6, removed: 0, added: 0, changedRows: 1 });
  assert.deepEqual(second.counts, { before: 6, after: 5, retained: 5, removed: 1, added: 0, changedRows: 1 });
  assert.deepEqual(receipt.steps.map(({ intent, assumption, approved, observed }) => ({ intent, assumption, approved, observed })), [
    { intent: 'Normalize the recorded sorting label', assumption: 'Spaces and case are formatting only',
      approved: [change('a', 'label', ' Plain ', 'plain')], observed: [change('a', 'label', ' Plain ', 'plain')] },
    { intent: 'Correct one transcription', assumption: 'Reviewed tally for a is 10',
      approved: [change('a', 'am', 12, 10)], observed: [change('a', 'am', 12, 10)] },
  ]);
  assert.deepEqual(first.issues, []);
  assert.deepEqual(second.removed, ['d']);
  assert.deepEqual(second.issues, ['unexpected-row-membership']);
  assert.equal(receipt.steps.length, 2);
  assert.equal(laterRan, false);
  assert.equal(receipt.reshape, undefined);
  assert.equal(receipt.blockedAt, 'transcription');
  assert.equal(receipt.handoff, null);
});

// 6a2e8cfc…, 7e23c130…, and 813a245f… consolidated (identical checks).
test('consolidated: only the approved cell changes; distinguish blanks and gate both export failures', () => {
  const wide = review(raw, [correctA]);
  assert.deepEqual(wide.handoff, raw.map(row => row.id === 'a' ? { ...row, am: 10 } : row));
  assert.deepEqual(wide.handoff.map(classify), [
    'ordinary', 'rare-valid', 'impossible', 'blank', 'inapplicable-zero', 'recorded-null',
  ]);
  const changedExtra = review(raw, [{ ...correctA, apply: rows => correctInvalid.apply(correctA.apply(rows)) }], true);
  assert.deepEqual(changedExtra.steps[0].issues, ['unauthorized-cell-diff']);
  assert.equal(changedExtra.handoff, null);
  const good = review(raw, [correctA], true);
  assert.deepEqual(good.reshape.issues, []);
  assert.equal(good.handoff.length, 12);
  assert.deepEqual(good.handoff.filter(row => row.period === 'am').map(row => row.reading), [10, 99, -1, '', 0, null]);
  const deletion = review(raw, [deletingCorrection], true);
  assert.deepEqual(deletion.steps[0].removed, ['d']);
  assert.equal(deletion.handoff, null);
  const fanOut = review(repeatedTray(), [correctA], true);
  assert.deepEqual(fanOut.reshape.fanOut, [['red/am', 2], ['red/pm', 2]]);
  assert.equal(fanOut.blockedAt, 'reshape');
  assert.equal(fanOut.handoff, null);
});

// 7e23c130… original.
test('keep the plausible extreme, require a disposition, and compare diagnostic estimates', () => {
  const pending = dispositions(raw);
  assert.deepEqual(pending, [
    { id: 'b', category: 'rare-valid', action: 'retain', reason: 'within frozen range' },
    { id: 'c', category: 'impossible', action: 'unresolved', reason: 'outside frozen range' },
    { id: 'd', category: 'blank', action: 'retain-missing', reason: 'no approved morning reading' },
  ]);
  const sensitivity = decision => {
    const records = dispositions(raw, decision);
    if (!records.some(row => row.id === 'c' && row.category === 'impossible' && row.action === 'correct-on-copy')) return null;
    const { handoff, steps } = review(raw, [correctInvalid]);
    return handoff && { records, before: diagnosticMean(raw), after: diagnosticMean(handoff),
      extreme: handoff.find(row => row.id === 'b').am, blank: handoff.find(row => row.id === 'd').am,
      observed: steps[0].observed };
  };
  assert.equal(sensitivity(), null);
  assert.equal(sensitivity({ id: 'c', action: 'delete' }), null);
  assert.equal(sensitivity({ id: 'b', action: 'correct-on-copy' }), null);
  assert.deepEqual(sensitivity({ id: 'c', action: 'correct-on-copy' }), {
    records: [pending[0], { ...pending[1], action: 'correct-on-copy' }, pending[2]],
    before: { n: 3, mean: 110 / 3 }, after: { n: 3, mean: 116 / 3 },
    extreme: 99, blank: '', observed: [change('c', 'am', -1, 5)],
  });
});

// 813a245f… original.
test('retain the approved missing-value row ledger even when repeated keys fan out in long form', () => {
  const input = repeatedTray();
  const result = review(input, [fillBlank], true);
  const [step] = result.steps;
  assert.deepEqual(step.issues, []);
  assert.deepEqual(step.counts, { before: 7, after: 7, retained: 7, removed: 0, added: 0, changedRows: 1 });
  assert.deepEqual(step.observed, [change('d', 'am', '', 8)]);
  assert.deepEqual(step.ledger.map(({ before, after }) => [before.id, before.am, after.am]), [
    ['a', 12, 12], ['b', 99, 99], ['c', -1, -1], ['d', '', 8], ['e', 0, 0], ['f', null, null], ['g', 12, 12],
  ]);
  assert.deepEqual(result.reshape, {
    expectedRows: 12, observedRows: 14, fanOut: [['red/am', 2], ['red/pm', 2]],
    issues: ['reshape-fan-out', 'reshape-row-count-mismatch'],
  });
  assert.equal(result.blockedAt, 'reshape');
  assert.equal(result.handoff, null);
});

// 9102334e… original and consolidated, asserted separately.
test('report opposite anomaly dispositions without editing the raw snapshot', () => {
  const before = JSON.stringify(raw);
  assert.deepEqual(dispositions(raw, { id: 'c', action: 'correct-on-copy' }).filter(row => row.id !== 'd'), [
    { id: 'b', category: 'rare-valid', action: 'retain', reason: 'within frozen range' },
    { id: 'c', category: 'impossible', action: 'correct-on-copy', reason: 'outside frozen range' },
  ]);
  assert.equal(JSON.stringify(raw), before);
});

test('frozen anomaly rule reconciles only the approved change on a copy', () => {
  assert.deepEqual([0, 60, 61, 100, 101, -1, 0.5].map(am => classify({ applicable: true, am })),
    ['ordinary', 'ordinary', 'rare-valid', 'rare-valid', 'impossible', 'impossible', 'impossible']);
  const before = JSON.stringify(raw);
  const approvedDecision = { id: 'c', action: 'correct-on-copy' };
  assert.deepEqual(dispositions(raw, approvedDecision).map(({ id, category, action }) => [id, category, action]), [
    ['b', 'rare-valid', 'retain'], ['c', 'impossible', 'correct-on-copy'], ['d', 'blank', 'retain-missing'],
  ]);
  const { handoff, steps } = review(raw, [correctInvalid]);
  assert.notEqual(handoff, raw);
  assert.deepEqual(steps[0].approved, [change('c', 'am', -1, 5)]);
  assert.deepEqual(steps[0].observed, steps[0].approved);
  assert.deepEqual(steps[0].issues, []);
  assert.deepEqual(handoff.map(classify), ['ordinary', 'rare-valid', 'ordinary', 'blank', 'inapplicable-zero', 'recorded-null']);
  assert.deepEqual(handoff, raw.map(row => row.id === 'c' ? { ...row, am: 5 } : row));
  assert.equal(JSON.stringify(raw), before);
});

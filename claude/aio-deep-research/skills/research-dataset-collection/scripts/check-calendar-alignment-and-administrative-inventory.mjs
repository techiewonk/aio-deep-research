import { createHash } from 'node:crypto';

const sha256 = /^[a-f0-9]{64}$/u;
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/u.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const periodPatterns = new Map([
  ['annual', /^[1-9]\d{3}$/u], ['quarterly', /^[1-9]\d{3}-Q[1-4]$/u],
  ['monthly', /^[1-9]\d{3}-(0[1-9]|1[0-2])$/u],
]);
const isPeriod = (value, frequency) => typeof value === 'string' && periodPatterns.get(frequency)?.test(value);
const list = (xs, valid) => Array.isArray(xs) && xs.length <= 256 && xs.every(valid);
const unique = (xs, valid) => list(xs, valid) && xs.length === new Set(xs).size;
const key = (...parts) => JSON.stringify(parts);

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function readSnapshot(input, kind) {
  requireCondition(input?.bytes instanceof Uint8Array && input.bytes.length > 0 && input.bytes.length <= 65536 &&
    typeof input.sha256 === 'string' && sha256.test(input.sha256) && input.sha256.length === 64,
  'Expected pinned local snapshot bytes.');
  requireCondition(createHash('sha256').update(input.bytes).digest('hex') === input.sha256, 'Snapshot SHA-256 mismatch.');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input.bytes);
  const value = JSON.parse(text);
  requireCondition(JSON.stringify(value) === text, 'Snapshots must use compact JSON.stringify encoding.');
  requireCondition(value?.kind === kind && value.schemaVersion === 1 && token(value.source) && token(value.revision),
    'Invalid snapshot header.');
  return { value, provenance: { source: value.source, revision: value.revision, sha256: input.sha256 } };
}

function readSeries(input) {
  const { value, provenance } = readSnapshot(input, 'toy-economic-series');
  const { indicator, economy, unit, measure, frequency, periods, vintages, coverage, rows } = value;
  requireCondition([indicator, economy, unit].every(token) && ['additive-flow', 'other'].includes(measure) &&
    periodPatterns.has(frequency) && unique(periods, p => isPeriod(p, frequency)) && periods.length > 0 &&
    unique(vintages, date) && vintages.length > 0 && ['complete-as-recorded', 'incomplete'].includes(coverage) &&
    list(rows, row => row && periods.includes(row.period) && vintages.includes(row.asOf) &&
      (row.value === null || Number.isSafeInteger(row.value))), 'Invalid series metadata or observation.');
  const index = new Map();
  for (const [i, { period, asOf, value: observation }] of rows.entries()) {
    const id = key(period, asOf);
    requireCondition(!index.has(id), 'Duplicate observation within one vintage.');
    index.set(id, { period, asOf, value: observation, pointer: `/rows/${i}/value` });
  }
  return { index, summary: { ...provenance, indicator, economy, unit, measure, frequency, coverage, periods,
    observations: [...index.values()], vintages: vintages.map(asOf => ({ asOf,
      missingPeriods: coverage === 'complete-as-recorded' ? periods.filter(p => !index.has(key(p, asOf))) : null,
    })) } };
}

// Positional inputs: monthly/annual (or same-frequency) left, comparison target right.
export function checkCalendarAlignment(leftInput, rightInput, { asOf, rule = null } = {}) {
  requireCondition(date(asOf) && (rule === null || rule === 'sum-complete-calendar-months'), 'Invalid alignment request.');
  const left = readSeries(leftInput);
  const right = readSeries(rightInput);
  const a = left.summary;
  const b = right.summary;
  const receipt = { schemaVersion: 1, left: a, right: b, asOf, rule, quarters: [] };
  const withheld = reason => ({ ...receipt, status: 'alignment-withheld', reason });
  if (a.coverage === 'incomplete' || b.coverage === 'incomplete') return withheld('incomplete-snapshot');
  if (![a, b].every(s => s.vintages.some(v => v.asOf === asOf))) return withheld('requested-vintage-unavailable');
  if (a.frequency !== b.frequency && rule === null) return withheld('frequency-rule-required');
  if (['indicator', 'unit', 'measure'].some(field => a[field] !== b[field])) return withheld('series-metadata-mismatch');
  if (a.frequency === b.frequency && rule === null) return { ...receipt, status: 'same-frequency-as-recorded' };
  if (a.frequency !== 'monthly' || b.frequency !== 'quarterly' || a.economy !== b.economy ||
      a.measure !== 'additive-flow') return withheld('resampling-not-supported');
  const quarters = b.periods.map(period => {
    const start = (Number(period.slice(-1)) - 1) * 3 + 1;
    const months = [start, start + 1, start + 2].map(m => `${period.slice(0, 4)}-${String(m).padStart(2, '0')}`);
    const inputs = months.map(month => left.index.get(key(month, asOf)) ?? null);
    const missingMonths = months.filter((month, i) => inputs[i] === null);
    const nullMonths = months.filter((month, i) => inputs[i]?.value === null);
    const target = right.index.get(key(period, asOf)) ?? null;
    let monthlySum = null;
    if (!missingMonths.length && !nullMonths.length) {
      const sum = inputs.reduce((total, row) => total + BigInt(row.value), 0n);
      requireCondition(sum <= BigInt(Number.MAX_SAFE_INTEGER) && sum >= BigInt(Number.MIN_SAFE_INTEGER),
        'Quarterly sum exceeds safe integer range.');
      monthlySum = Number(sum);
    }
    return { period, months, inputs, missingMonths, nullMonths, target, monthlySum,
      status: monthlySum === null ? 'incomplete-quarter' : target?.value == null ? 'quarterly-target-unavailable' : 'paired-as-recorded' };
  });
  return { ...receipt, quarters, status: quarters.every(q => q.status === 'paired-as-recorded') ? 'paired-as-recorded' : 'partial-alignment' };
}

// Reconcile metadata from two selected local exports; never discover or read other workspaces.
export function reconcileAdministrativeInventory(inventoryInput, notebookInput, { workspace, expectedItems } = {}) {
  requireCondition(token(workspace) && unique(expectedItems, token) && expectedItems.length > 0, 'Invalid inventory scope.');
  const inventory = readSnapshot(inventoryInput, 'toy-equipment-inventory');
  const notebooks = readSnapshot(notebookInput, 'toy-administrative-notebooks');
  requireCondition(inventory.value.workspace === workspace && notebooks.value.workspace === workspace, 'Export workspace differs from requested scope.');
  const items = inventory.value.rows;
  const notes = notebooks.value.rows;
  requireCondition(list(items, r => r && token(r.id) && (r.revision === null || token(r.revision)) &&
    (r.notebook === null || (token(r.notebook?.id) && token(r.notebook?.revision)))) &&
    list(notes, r => r && token(r.id) && token(r.revision) && token(r.itemId)), 'Invalid export row metadata.');
  const ref = (snapshot, i) => ({ ...snapshot.provenance, pointer: `/rows/${i}` });
  const out = expectedItems.map(itemId => {
    const matched = items.flatMap((row, i) => row.id === itemId ? [{ revision: row.revision,
      notebook: row.notebook && { id: row.notebook.id, revision: row.notebook.revision }, ref: ref(inventory, i) }] : []);
    const issues = [];
    const reverseReferences = matched.length === 0 ? notes.flatMap((row, i) => row.itemId === itemId ?
      [{ id: row.id, revision: row.revision, ref: ref(notebooks, i) }] : []) : [];
    if (matched.length === 0) issues.push('missing-inventory-entry');
    if (matched.length > 1) issues.push(new Set(matched.map(r => key(r.revision, r.notebook?.id, r.notebook?.revision))).size > 1 ?
      'conflicting-duplicate-id' : 'duplicate-id');
    const links = matched.map(({ revision, notebook, ref: inventoryRef }) => {
      if (revision === null) issues.push('missing-inventory-revision');
      const candidates = notebook ? notes.flatMap((row, i) => row.id === notebook.id ? [{ id: row.id, revision: row.revision,
        itemId: row.itemId, ref: ref(notebooks, i) }] : []) : [];
      const exact = candidates.filter(row => row.revision === notebook?.revision);
      if (!candidates.length) issues.push('missing-notebook-link');
      else if (!exact.length) issues.push('notebook-revision-mismatch');
      else if (exact.length > 1) issues.push('ambiguous-notebook-revision');
      else if (exact[0].itemId !== itemId) issues.push('notebook-item-mismatch');
      return { revision, notebook, inventoryRef, candidates };
    });
    return { itemId, issues: [...new Set(issues)], links, reverseReferences };
  });
  return { schemaVersion: 1, workspace, inputs: [inventory.provenance, notebooks.provenance], items: out,
    status: out.some(item => item.issues.length) ? 'reconciliation-open' : 'matched-as-recorded' };
}

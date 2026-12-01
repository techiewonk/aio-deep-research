// Pure checks on held synthetic planning records; no I/O, dispatch, or authorization.
function text(value) {
  return typeof value === 'string' && value.length <= 500 && value.trim().length > 0;
}

function id(value) {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(value);
}

function rows(value, valid) {
  if (!Array.isArray(value) || value.length > 64) throw new TypeError('Expected a bounded row list');
  for (const row of value) if (!row || !valid(row)) throw new TypeError('Invalid row');
  return value;
}

function unique(list, key) {
  const index = new Map();
  for (const row of list) {
    if (index.has(row[key])) throw new TypeError('Duplicate identifier');
    index.set(row[key], row);
  }
  return index;
}

const roles = ['outline', 'brief', 'binding', 'draft'];
const normalize = key => key.toLowerCase().replace(/_/g, '-');

export function auditSectionKeys({ entries, proposals = [] }) {
  const seen = unique(rows(entries, r => id(r.entryId) && id(r.key) && roles.includes(r.role) && text(r.locator)), 'entryId');
  const byRole = new Map(roles.map(role => [role, new Map()]));
  for (const row of seen.values()) {
    const bucket = byRole.get(row.role);
    const key = normalize(row.key);
    if (!bucket.has(key)) bucket.set(key, []);
    bucket.get(key).push(row);
  }
  const outlines = byRole.get('outline');
  const collisions = [];
  const orphans = [];
  for (const [role, keys] of byRole) {
    for (const [key, matches] of keys) {
      if (matches.length > 1) collisions.push({ role, key, entries: matches.map(r => ({ ...r })) });
      if (role !== 'outline' && !outlines.has(key)) orphans.push(...matches.map(r => ({ ...r })));
    }
  }
  const orphanIds = new Set(orphans.map(r => r.entryId));
  const mapping = [...unique(rows(proposals, r => id(r.entryId) && id(r.outlineEntryId) && text(r.reason)), 'entryId').values()]
    .map(({ entryId, outlineEntryId, reason }) => {
      const from = seen.get(entryId);
      const to = seen.get(outlineEntryId);
      if (!from || !to || to.role !== 'outline' || outlines.get(normalize(to.key)).length !== 1 ||
          !orphanIds.has(entryId) || byRole.get(from.role).has(normalize(to.key))) {
        throw new TypeError('Expected an orphan and an unambiguous proposed outline target');
      }
      return { entryId, outlineEntryId, reason, status: 'proposed-only' };
    });
  return { collisions, orphans, mapping };
}

export function compareCheckoutFacts({ mode, expected, observed }) {
  if (mode === 'read-only') return { status: 'exempt', findings: [] };
  if (mode !== 'write' || !expected || !['root', 'branch', 'head', 'baselineId'].every(k => text(expected[k]))) {
    throw new TypeError('Expected a write contract with pinned checkout facts');
  }
  const findings = [];
  for (const field of ['root', 'branch', 'head']) {
    const actual = text(observed?.[field]) ? observed[field] : null;
    if (actual !== expected[field]) findings.push({ field, expected: expected[field], observed: actual });
  }
  const dirty = typeof observed?.dirty === 'boolean' ? observed.dirty : null;
  if (dirty !== false) findings.push({ field: 'dirty', expected: false, observed: dirty });
  const baseline = observed?.baseline;
  const current = baseline?.id === expected.baselineId && text(observed?.head) && baseline?.head === observed.head;
  const outcome = current && ['pass', 'fail'].includes(baseline.outcome) ? baseline.outcome : 'unconfirmed';
  if (outcome !== 'pass') findings.push({ field: 'baseline', expected: expected.baselineId, observed: outcome,
    evidence: current && text(baseline.evidence) ? baseline.evidence : null });
  else if (!text(baseline.evidence)) findings.push({ field: 'baseline', expected: expected.baselineId, observed: 'missing-evidence' });
  return { status: findings.length ? 'hold' : 'matches-held-facts', findings, observed: {
    root: text(observed?.root) ? observed.root : null, branch: text(observed?.branch) ? observed.branch : null,
    head: text(observed?.head) ? observed.head : null, dirty, baseline: outcome,
  } };
}

const validItem = r => id(r.id) && id(r.revision) && (r.suggestedOn == null ||
  (typeof r.suggestedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.suggestedOn)));
const validTier = r => id(r.id) && text(r.definition);
const validField = r => id(r.id) && r.id !== 'uncertainty' && text(r.definition);

function fieldContract(row) {
  const tiers = unique(rows(row.tiers, validTier), 'id');
  if (!tiers.size) throw new TypeError('Expected a detail tier');
  return JSON.stringify([row.definition, [...tiers.keys()].sort().map(k => [k, tiers.get(k).definition])]);
}

export function planConfirmedWorklist({ candidate, confirmation }) {
  if (!candidate || !confirmation || !text(candidate.destination) || !text(confirmation.destination) ||
      !id(candidate.id) || !id(confirmation.worklistId) || !Number.isInteger(confirmation.batchSize) ||
      confirmation.batchSize < 1 || confirmation.batchSize > 64) throw new TypeError('Expected bounded worklist records');
  const held = candidate.id !== confirmation.worklistId || candidate.destination !== confirmation.destination;
  const items = unique(rows(candidate.items, validItem), 'id');
  const approvedItems = unique(rows(confirmation.items, validItem), 'id');
  const fields = unique(rows(candidate.fields, validField), 'id');
  const approvedFields = unique(rows(confirmation.fields, validField), 'id');
  const approvedContracts = new Map([...approvedFields].map(([key, row]) => [key, fieldContract(row)]));
  const fieldRows = [...fields.values()].map(row => {
    const contract = fieldContract(row);
    const status = held ? 'worklist-held' : !approvedContracts.has(row.id) ? 'proposed' :
      contract !== approvedContracts.get(row.id) ? 'changed' : 'confirmed';
    return { id: row.id, status, tierIds: row.tiers.map(t => t.id).sort() };
  });
  let index = 0;
  const itemRows = [...items.keys()].sort().map(key => {
    const row = items.get(key);
    const status = held ? 'worklist-held' : !approvedItems.has(key) ? 'provisional' :
      row.revision !== approvedItems.get(key).revision ? 'changed' : 'confirmed';
    const batch = status === 'confirmed' ? Math.floor(index++ / confirmation.batchSize) + 1 : null;
    return { id: key, status, batch, suggestedOn: row.suggestedOn ?? null };
  });
  return {
    outline: { worklistId: candidate.id, destination: confirmation.destination, held, batchSize: confirmation.batchSize, items: itemRows },
    fields: { worklistId: candidate.id, rows: fieldRows, confirmedIds: fieldRows.filter(r => r.status === 'confirmed').map(r => r.id).sort(),
      reserved: { id: 'uncertainty', states: ['unknown', 'not-checked', 'conflict'] } },
  };
}

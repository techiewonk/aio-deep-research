import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const localeCode = value => typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => record(value) && Object.keys(value).length === expected.length &&
  expected.every(key => Object.hasOwn(value, key));
const unique = values => new Set(values).size === values.length;
const ids = values => Array.isArray(values) && values.every(id) && unique(values);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const decode = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function chartScopingReview({ pcc, concepts, contexts, includedIds, reports, checklist, handoffs }) {
  if (!keys(pcc, ['population', 'concept', 'context']) || !Object.values(pcc).every(text) ||
      !ids(concepts) || !concepts.length || !ids(contexts) || !contexts.length || !ids(includedIds)) {
    throw new Error('Expected a PCC question, map axes and unique inclusion IDs.');
  }
  const included = new Set(includedIds);
  if (!Array.isArray(reports) || reports.length !== included.size || !unique(reports.map(row => row?.id)) ||
      reports.some(row => !included.has(row?.id) || !concepts.includes(row.concept) ||
        (row.context !== null && !contexts.includes(row.context)))) {
    throw new Error('Chart rows must reconcile exactly with inclusion IDs and use a declared context or explicit null.');
  }
  const cells = contexts.flatMap(context => concepts.map(concept => ({ context, concept, reportIds: [] })));
  const byCell = new Map(cells.map(cell => [`${cell.context}/${cell.concept}`, cell]));
  const unknown = [];
  for (const { id, context, concept } of reports) {
    if (context === null) unknown.push({ id, concept });
    else byCell.get(`${context}/${concept}`).reportIds.push(id);
  }
  if (!date(checklist?.datedOn) || !Array.isArray(checklist.items) || checklist.items.length !== 22 ||
      !unique(checklist.items.map(item => item?.number)) || !record(handoffs)) {
    throw new Error('Expected dated dispositions for all 22 checklist item numbers and a handoff inventory.');
  }
  const items = checklist.items.map(item => {
    if (!Number.isInteger(item?.number) || item.number < 1 || item.number > 22) throw new Error('Invalid checklist item number.');
    if (keys(item, ['number', 'status', 'handoff', 'sha256']) && item.status === 'receipt' &&
        id(item.handoff) && digest(item.sha256) && Object.hasOwn(handoffs, item.handoff) &&
        text(handoffs[item.handoff]) && item.sha256 === sha256(handoffs[item.handoff])) return { ...item };
    if (keys(item, ['number', 'status', 'reason']) && ['blocked', 'not-applicable'].includes(item.status) && text(item.reason)) return { ...item };
    throw new Error(`Item ${item.number} needs a current exact handoff receipt or an explicit reason.`);
  });
  return {
    pcc: { ...pcc }, includedIds: [...includedIds], unknown,
    cells: cells.map(cell => ({ ...cell, status: cell.reportIds.length ? 'charted' : 'corpus-gap' })),
    checklist: { datedOn: checklist.datedOn, items },
  };
}

const labelsValid = labels => record(labels) && Object.keys(labels).length > 0 &&
  Object.entries(labels).every(([locale, label]) => localeCode(locale) && text(label));
const fieldValid = field => keys(field, ['id', 'labels', 'detail']) && id(field.id) && labelsValid(field.labels) && text(field.detail);

// Input selections are declarations. This does not authenticate a reviewer or save a registry.
export function previewRegistryAmendment(registryBytes, proposalBytes, review) {
  const beforeSha256 = sha256(registryBytes);
  const proposalSha256 = sha256(proposalBytes);
  if (review?.registrySha256 !== beforeSha256) return { status: 'renewed-review-required', beforeSha256, proposalSha256 };
  if (review.proposalSha256 !== proposalSha256 || !ids(review.selectedIds) || !review.selectedIds.length) {
    throw new Error('Expected a declaration selecting operations against the exact proposal revision.');
  }
  const candidate = decode(registryBytes);
  const proposal = decode(proposalBytes);
  if (candidate?.schemaVersion !== 1 || !Array.isArray(candidate.categories) ||
      !unique(candidate.categories.map(category => category?.id)) || candidate.categories.some(category =>
        !id(category?.id) || !ids(category.handoffs) || !Array.isArray(category.fields) ||
        !category.fields.every(fieldValid) || !unique(category.fields.map(field => field.id)))) {
    throw new Error('Invalid registry; category IDs and field IDs within each category must be unique.');
  }
  if (proposal?.schemaVersion !== 1 || !localeCode(proposal.locale) || !Array.isArray(proposal.operations) ||
      !ids(proposal.operations.map(op => op?.id))) throw new Error('Invalid proposal or duplicate operation IDs.');
  const selected = new Set(review.selectedIds);
  const operations = proposal.operations.filter(op => selected.has(op.id));
  if (operations.length !== selected.size) throw new Error('Review selects an unknown operation.');

  const categories = new Map(candidate.categories.map(category => [category.id, category]));
  const seenTargets = new Set();
  const delta = [];
  const conflicts = [];
  for (const op of operations) {
    const category = categories.get(op.category);
    if (!category || !id(op.fieldId)) throw new Error('Selected operation must name a known category and a valid field ID.');
    const field = category.fields.find(field => field.id === op.fieldId);
    const base = ['id', 'category', 'fieldId', 'kind'];
    const entry = { operationId: op.id, category: op.category, fieldId: op.fieldId, handoffsToRevisit: [...category.handoffs] };
    let target;
    if (op.kind === 'add' && keys(op, [...base, 'labels', 'detail']) && labelsValid(op.labels) && text(op.detail)) {
      if (field) {
        conflicts.push({ ...entry, reason: 'duplicate-field-id' });
        continue;
      }
      target = `${op.category}/${op.fieldId}/add`;
      const added = { id: op.fieldId, labels: { ...op.labels }, detail: op.detail };
      category.fields.push(added);
      delta.push({ ...entry, property: 'field', before: null, after: structuredClone(added) });
    } else if (op.kind === 'set-label' && keys(op, [...base, 'locale', 'value']) && localeCode(op.locale) && text(op.value) && field) {
      target = `${op.category}/${op.fieldId}/label/${op.locale}`;
      delta.push({ ...entry, property: `labels.${op.locale}`, before: field.labels[op.locale] ?? null, after: op.value });
      field.labels[op.locale] = op.value;
    } else if (op.kind === 'set-detail' && keys(op, [...base, 'value']) && text(op.value) && field) {
      target = `${op.category}/${op.fieldId}/detail`;
      delta.push({ ...entry, property: 'detail', before: field.detail, after: op.value });
      field.detail = op.value;
    } else throw new Error('Invalid selected operation or missing field.');
    if (seenTargets.has(target)) throw new Error('Multiple selected edits target the same value.');
    seenTargets.add(target);
  }
  const previewBytes = delta.length ? Buffer.from(`${JSON.stringify(candidate, null, 2)}\n`, 'utf8') : Buffer.from(registryBytes);
  return { status: 'preview', beforeSha256, proposalSha256, afterSha256: sha256(previewBytes), previewBytes, delta, conflicts };
}

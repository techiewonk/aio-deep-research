// Bounded in-memory audits for synthetic fixtures. No I/O, mapping, or fitting.
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,63}$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const list = (value, max) => Array.isArray(value) && value.length <= max;
const uniqueTokens = value => list(value, 32) && value.length > 0 && Array.from(value).every(token) &&
  new Set(value).size === value.length;
const number = value => Number.isFinite(value) && Math.abs(value) <= 1e6;
const count = value => Number.isInteger(value) && value >= 0 && value <= 1e6;
function requireFixture(condition) {
  if (!condition) throw new TypeError('Invalid synthetic audit fixture');
}

function auditPages(expectedPages, pages) {
  requireFixture(Number.isInteger(expectedPages) && expectedPages >= 1 && expectedPages <= 32 &&
    list(pages, expectedPages));
  const seen = new Set();
  for (const page of pages) {
    requireFixture(Number.isInteger(page?.page) && page.page >= 1 && page.page <= expectedPages &&
      !seen.has(page.page) && list(page.rows, 32));
    seen.add(page.page);
  }
  const missingPages = Array.from({ length: expectedPages }, (_, i) => i + 1).filter(page => !seen.has(page));
  return { expectedPages, missingPages, coverage: missingPages.length ? 'incomplete' : 'all-declared-pages-present' };
}

export function auditMeasurements({ expectedPages, requestedGrain, pages }) {
  requireFixture(token(requestedGrain));
  const coverage = auditPages(expectedPages, pages);
  const fields = [];
  const grainMismatchPages = [];
  for (const { page, grain, collectionDate, rows } of pages) {
    requireFixture(token(grain) && date(collectionDate));
    if (grain !== requestedGrain) grainMismatchPages.push(page);
    for (const [rowIndex, row] of rows.entries()) {
      requireFixture(date(row?.observationDate) && row.observationDate <= collectionDate && list(row.fields, 32));
      const names = new Set();
      for (const field of row.fields) {
        requireFixture(token(field?.id) && !names.has(field.id) && number(field.value) &&
          (field.kind === 'fact' || (field.kind === 'estimate' && token(field.method))));
        names.add(field.id);
        const { id, value, kind } = field;
        fields.push({ page, rowIndex, grain, id, value, kind, observationDate: row.observationDate, collectionDate,
          ...(kind === 'estimate' ? { method: field.method } : {}) });
      }
    }
  }
  return { ...coverage, grainMismatchPages, comparison: coverage.missingPages.length || grainMismatchPages.length
    ? 'withheld' : 'coverage-and-grain-checks-passed', fields };
}

export function auditVariations({ expectedPages, market, pages }) {
  requireFixture(token(market));
  const coverage = auditPages(expectedPages, pages);
  const parents = new Map();
  const seen = new Set();
  const children = [];
  const findings = [];
  for (const { page, rows } of pages) {
    for (const row of rows) {
      requireFixture(token(row?.id) && token(row.market) &&
        (row.kind === 'parent' || (row.kind === 'child' && token(row.parentId))));
      const key = `${row.market}|${row.id}`;
      requireFixture(!seen.has(key));
      seen.add(key);
      if (row.market !== market) findings.push({ page, id: row.id, reason: 'wrong-market' });
      else if (row.kind === 'parent') parents.set(row.id, { id: row.id, page, children: [] });
      else children.push({ id: row.id, parentId: row.parentId, page });
    }
  }
  for (const { id, parentId, page } of children) {
    if (parents.has(parentId)) parents.get(parentId).children.push({ id, page });
    else findings.push({ page, id, reason: 'parent-not-captured' });
  }
  const observedValidChildren = children.length - findings.filter(f => f.reason === 'parent-not-captured').length;
  return { ...coverage, market, parents: [...parents.values()], findings, observedValidChildren,
    declaredCaptureChildTotal: coverage.missingPages.length || findings.length ? null : observedValidChildren };
}

function centroidGap(rows, key, classes) {
  const means = classes.map(label => {
    const members = rows.filter(row => row.label === label);
    return members.reduce((sum, row) => sum + row[key], 0) / members.length;
  });
  return Math.abs(means[0] - means[1]);
}

export function auditMatrix({ layerKind, columns, referenceColumns, referenceCategories, query, observations }) {
  requireFixture(token(layerKind) && uniqueTokens(columns) && uniqueTokens(referenceColumns) &&
    uniqueTokens(referenceCategories) && list(query, 32) && query.length > 0 && list(observations, 32));
  for (const row of query) {
    requireFixture(token(row?.category) && list(row.values, 32) && row.values.length === columns.length &&
      Array.from(row.values).every(number));
  }
  const mappingIssues = [];
  if (layerKind !== 'counts' || query.some(row => !row.values.every(count))) mappingIssues.push('not-a-counts-layer');
  if (columns.length !== referenceColumns.length || referenceColumns.some((column, i) => column !== columns[i])) {
    mappingIssues.push('feature-order-or-set-mismatch');
  }
  const unseenCategories = [...new Set(query.map(row => row.category).filter(category => !referenceCategories.includes(category)))];
  if (unseenCategories.length) mappingIssues.push('unseen-category');

  const train = new Set();
  const holdout = new Set();
  const labels = new Set();
  for (const row of observations) {
    requireFixture(token(row?.group) && token(row.label) && ['train', 'holdout'].includes(row.split) &&
      number(row.before) && number(row.after));
    (row.split === 'train' ? train : holdout).add(row.group);
    labels.add(row.label);
  }
  requireFixture(labels.size === 2);
  const reusedGroups = [...train].filter(group => holdout.has(group));
  const before = centroidGap(observations, 'before', [...labels]);
  const after = centroidGap(observations, 'after', [...labels]);
  const separation = { before, after, status: after < before ? 'weaker' : 'not-weaker' };
  return { mapping: mappingIssues.length ? 'blocked' : 'input-checks-passed', mappingIssues, unseenCategories,
    reusedGroups, separation, batchCorrection: 'not-established' };
}

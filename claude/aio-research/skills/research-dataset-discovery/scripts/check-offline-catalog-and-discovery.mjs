// Metadata-only receipt builders for bounded, fictional discovery records.
const present = value => typeof value === 'string' && value.trim().length > 0;
const same = (left, right) => Array.isArray(left) && Array.isArray(right) &&
  left.length === right.length && left.every((value, i) => value === right[i]);
const bounds = range => Array.isArray(range) && range.length === 2 &&
  range.every(Number.isFinite) && range[0] <= range[1];
const issuesFor = checks => Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);

export function catalogReceipt(cards, requests) {
  return requests.map(request => {
    const { kind, id, revision } = request;
    const pinned = present(kind) && present(id) && present(revision);
    const matches = pinned ? cards.filter(card => card.kind === kind && card.id === id &&
      card.revision === revision) : [];
    if (matches.length !== 1) return { request, resolvedRevision: null, status: !pinned ? 'unpinned' :
      matches.length ? 'ambiguous-revision' : 'missing-revision' };
    const card = matches[0];
    const identity = { request, resolvedRevision: card.revision, access: card.access };
    if (kind !== 'dataset') return { ...identity, status: 'non-dataset' };
    return {
      ...identity, status: card.access === 'gated' ? 'gated' : 'dataset-metadata-only',
      configurations: card.configurations.map(({ id, splits }) => ({ id, splits: [...splits] })),
      preview: card.preview ? { visibleRows: card.preview.visibleRows, truncated: card.preview.truncated } : null,
      totalRows: Number.isSafeInteger(card.declaredTotalRows) && card.declaredTotalRows >= 0 ? card.declaredTotalRows : null,
    };
  });
}

export function estimateComparison(left, right) {
  const aligned = key => present(left[key]) && left[key] === right[key];
  const issues = issuesFor({ source: aligned('source'), geographyType: aligned('geographyType'),
    geographyId: aligned('geographyId'), vintage: aligned('vintage'), measure: aligned('measure'),
    uncertainty: [left, right].every(row => bounds(row.interval) && Number.isFinite(row.estimate) &&
      row.estimate >= row.interval[0] && row.estimate <= row.interval[1]) });
  return { estimates: [left, right], issues, change: issues.length ? 'withheld' : 'eligible-for-method-review' };
}

export function componentTrend(releases, component, field) {
  const matrix = releases.map(({ year, codebook, components, codes }) => {
    const rawCode = codes[field] ?? null;
    const entries = codebook.fields[field];
    const meaning = rawCode !== null && entries && Object.hasOwn(entries, rawCode) ? entries[rawCode] : null;
    return { year, codebook: codebook.id, component, available: components.includes(component), field, rawCode, meaning };
  });
  const issues = issuesFor({
    releases: matrix.length >= 2 && new Set(matrix.map(row => row.year)).size === matrix.length,
    componentCoverage: matrix.every(row => row.available),
    codebookCoverage: matrix.every(row => present(row.codebook) && present(row.meaning)),
    definitionConsistency: !matrix.some((row, i) => matrix.slice(0, i).some(prior =>
      row.rawCode === prior.rawCode && row.meaning !== prior.meaning)),
  });
  return { matrix, issues, trend: issues.length ? 'withheld' : 'eligible-for-definition-review' };
}

export function schoolYearContext(modeled, proxy) {
  const issues = issuesFor({
    schoolId: present(modeled.schoolId) && modeled.schoolId === proxy.schoolId,
    schoolYear: present(modeled.schoolYear) && modeled.schoolYear === proxy.schoolYear,
    measureTypes: modeled.measure === 'modeled-estimate' && proxy.measure === 'meal-program-proxy',
  });
  return { measures: { modeled, proxy }, issues, join: issues.length ? 'withheld' : 'aligned-context-only' };
}

export function asOfShortlist(request, records) {
  const { asOf, clock, unit, window } = request;
  if (!present(asOf) || !present(clock) || !present(unit) || !bounds(window)) {
    throw new TypeError('A supplied as-of anchor, clock, unit and ordered window are required');
  }
  const assessments = records.map(record => {
    const [lo, hi] = bounds(record.interval) ? record.interval : [Infinity, -Infinity];
    const status = record.anchor !== asOf || record.clock !== clock || record.unit !== unit ? 'clock-not-aligned' :
      !bounds(record.interval) || record.coverage !== 'covered' ? 'coverage-unconfirmed' :
      hi < window[0] || lo > window[1] ? 'outside' :
      lo < window[0] || hi > window[1] ? 'straddling' : 'eligible';
    return { record, status };
  });
  return { request, rule: 'covered interval wholly within inclusive window at supplied anchor', assessments,
    shortlist: assessments.filter(row => row.status === 'eligible').map(row => row.record.id) };
}

export function subsetConformance(request, observed) {
  return { request, observed, issues: issuesFor({
    region: same(request.region, observed.region), coverage: same(request.coverage, observed.coverage),
    calendar: present(request.calendar) && request.calendar === observed.calendar,
    variables: Array.isArray(request.variables) && Array.isArray(observed.variables) &&
      same([...request.variables].sort(), [...observed.variables].sort()),
  }) };
}

export function anomalyComparison(left, right) {
  const issues = issuesFor({
    calendar: present(left.calendar) && left.calendar === right.calendar,
    referencePeriod: bounds(left.referencePeriod) && same(left.referencePeriod, right.referencePeriod),
    ensembles: [left, right].every(row => Number.isSafeInteger(row.count) && row.count > 0 &&
      Number.isFinite(row.spread) && row.spread >= 0 && present(row.spreadMeasure) && present(row.unit)),
    spreadBasis: left.spreadMeasure === right.spreadMeasure && left.unit === right.unit,
  });
  return { scenarios: [left, right], unequalCounts: left.count !== right.count, issues,
    comparison: issues.length ? 'withheld' : 'eligible-for-spatial-method-review' };
}

export function reconcileCounty(scope, expected, rows) {
  const keys = ['county', 'election', 'contest', 'measure'];
  const inScope = keys.every(key => present(scope[key])) &&
    rows.every(row => keys.slice(0, 3).every(key => row[key] === scope[key]));
  const treatments = rows.map(row => ({ id: row.id, votes: row.votes, treatment:
    row.measure === scope.measure && row.kind === 'total' ? 'summary' :
    row.measure === scope.measure && row.kind === 'mode' ? 'cross-check-only' :
    row.measure === 'non-candidate' && row.kind === 'non-candidate' && row.measure !== scope.measure ?
      'outside-measure' : 'unclassified' }));
  const totals = treatments.filter(row => row.treatment === 'summary');
  const modes = rows.filter((_, i) => treatments[i].treatment === 'cross-check-only');
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const modeSum = modes.reduce((sum, row) => sum + row.votes, 0);
  const issues = issuesFor({
    scope: inScope, rowClassification: !treatments.some(row => row.treatment === 'unclassified'),
    independentTotal: present(expected.reference) && count(expected.votes),
    summary: totals.length === 1 && count(totals[0].votes) && totals[0].votes === expected.votes,
    modeReconciliation: modes.length > 0 && modes.every(row => present(row.mode) && count(row.votes)) &&
      new Set(modes.map(row => row.mode)).size === modes.length && count(modeSum) && modeSum === expected.votes,
  });
  return { scope, expected, treatments, modeSum, issues, status: issues.length ? 'held' : 'reconciled',
    reportedVotes: issues.length ? null : totals[0].votes };
}

export function notebookEvidence(notebook, datasets, claim) {
  const { dataset } = notebook;
  const matches = datasets.filter(row => row.provider === dataset.provider && row.id === dataset.id &&
    row.revision === dataset.revision);
  const pinned = present(notebook.id) && present(notebook.revision) &&
    [dataset.provider, dataset.id, dataset.revision].every(present) && matches.length === 1;
  const splits = pinned ? matches[0].splits : [];
  const evidence = splits.filter(split => split.id === claim.evidenceSplit);
  const issues = issuesFor({ notebookBinding: pinned, splitEvidence: evidence.length === 1 &&
    evidence[0].visibility === 'public-preview' && evidence[0].allowedUses.includes(claim.use) &&
    claim.outcomeSplit === evidence[0].id });
  return { notebook, resolvedDataset: pinned ? dataset : null, splits, claim, issues,
    attribution: issues.length ? 'withheld' : 'preview-scope-only' };
}

export function compareCards(cards, intendedUse) {
  return cards.map(card => {
    const exactIdentity = [card.provider, card.id, card.revision].every(present);
    const issues = issuesFor({
      identity: exactIdentity && cards.filter(row => row.provider === card.provider && row.id === card.id &&
        row.revision === card.revision).length === 1,
      terms: [card.license, card.termsReference, card.accessNotes].every(present) && card.access === 'public',
      use: present(intendedUse) && Array.isArray(card.allowedUses) && card.allowedUses.includes(intendedUse),
      bias: present(card.biasNotes), splitProvenance: present(card.splitProvenance),
    });
    return { card, intendedUse, issues, selection: issues.length ? 'withheld' : 'eligible-before-transfer' };
  });
}

const validExtent = box => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) &&
  box[0] >= -180 && box[0] <= box[2] && box[2] <= 180 && box[1] >= -90 && box[1] <= box[3] && box[3] <= 90;
const overlap = (a, b) => a[0] <= b[1] && b[0] <= a[1];

export function coverageReceipt(query, records) {
  if (!present(query.id) || !validExtent(query.extent) || !bounds(query.years)) {
    throw new TypeError('Expected a local query with ordered lon/lat extent and years');
  }
  const observations = records.map(record => {
    const original = record.extent;
    const [a, b, c, d] = original.bounds;
    const normalized = original.order === 'south-west-north-east' ? [b, a, d, c] :
      original.order === 'west-south-east-north' ? [a, b, c, d] : null;
    const spatial = validExtent(normalized) &&
      overlap([normalized[0], normalized[2]], [query.extent[0], query.extent[2]]) &&
      overlap([normalized[1], normalized[3]], [query.extent[1], query.extent[3]]);
    const temporal = bounds(record.years) && overlap(record.years, query.years);
    return { doi: record.doi, source: record.source, queryId: query.id, years: record.years,
      originalExtent: original, normalizedExtent: validExtent(normalized) ? normalized : null, spatial, temporal };
  });
  return { executedLocalFilters: query, observations,
    matches: observations.filter(row => present(row.doi) && present(row.source) && row.spatial && row.temporal)
      .map(row => row.doi) };
}

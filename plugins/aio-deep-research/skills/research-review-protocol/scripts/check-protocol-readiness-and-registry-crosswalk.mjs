import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const text = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const picos = ['population', 'intervention', 'comparator', 'outcome', 'design'];
const registryKeys = [...picos, 'contact', 'plannedStart', 'plannedEnd'];

export function draftRegistryCrosswalk(protocolBytes, fieldListBytes, dateDeclarations = {}) {
  const protocol = decode(protocolBytes);
  const list = decode(fieldListBytes);
  if (!record(protocol?.picos) || !date(list?.datedOn) || !text(list?.declaredOwner) ||
      !Array.isArray(list?.fields) || !list.fields.length || new Set(list.fields).size !== list.fields.length ||
      list.fields.some(key => !registryKeys.includes(key))) throw new Error('Expected a frozen PICOS and dated field list.');
  const protocolSha256 = hash(protocolBytes);
  const fields = list.fields.map(key => {
    if (key === 'plannedStart' || key === 'plannedEnd') {
      const supplied = dateDeclarations[key];
      if (supplied == null) return { key, state: 'missing', value: null };
      if (!date(supplied.value) || !text(supplied.sourceRef) || !['proposed', 'owner-confirmed'].includes(supplied.disposition)) {
        throw new Error('Expected a valid date and separate declaration source.');
      }
      const confirmed = supplied.disposition === 'owner-confirmed' && supplied.declaredOwner === list.declaredOwner;
      return { key, state: confirmed ? 'declared-confirmed' : 'unresolved', value: supplied.value,
        sourceRef: supplied.sourceRef, disposition: supplied.disposition };
    }
    const value = key === 'contact' ? protocol.contact : protocol.picos[key];
    return { key, state: text(value) ? 'mapped' : key === 'contact' ? 'missing' : 'unknown',
      value: text(value) ? value : null, sourceRef: protocolSha256 };
  });
  const openFields = fields.filter(row => !['mapped', 'declared-confirmed'].includes(row.state)).map(row => row.key);
  return { status: openFields.length ? 'draft-incomplete' : 'draft-for-review', fields, openFields,
    protocolSha256, fieldListSha256: hash(fieldListBytes), datedOn: list.datedOn, submitted: false };
}

export function provisionalOutline(topic, studies = []) {
  const slots = ['setting', 'findings', 'limitations'];
  if (!text(topic) || !Array.isArray(studies) || new Set(studies.map(row => row?.id)).size !== studies.length ||
      studies.some(row => !text(row?.id) || !text(row?.title) ||
        !Array.isArray(row.supports) || !row.supports.every(slot => slots.includes(slot)))) {
    throw new Error('Expected a topic and distinct supplied study records with declared coverage.');
  }
  const sections = slots.map(slot => ({ slot, studyIds: studies.filter(row => row.supports.includes(slot)).map(row => row.id) }));
  return { status: 'provisional', topic, sections, references: studies.map(({ id, title }) => ({ id, title })),
    evidenceHoles: sections.filter(row => !row.studyIds.length).map(row => row.slot), searchPerformed: false };
}

// Two caller-supplied logs. Comparability keys encode a declared full tuple, not an inference from titles.
export function synthesisFeasibility(logs, targetKey) {
  if (!text(targetKey) || !Array.isArray(logs) || logs.length !== 2 ||
      !['trial', 'review'].every(kind => logs.some(log => log?.kind === kind))) throw new Error('Expected trial and review logs.');
  const reports = new Map();
  const coverage = logs.flatMap(({ kind, searches }) => {
    if (!Array.isArray(searches) || !searches.length) throw new Error('Expected a record of index attempts for each route.');
    return searches.map(search => {
      const { index, query, datedOn, status, reports: entries } = search;
      if (!text(index) || !text(query) || !date(datedOn) || !['searched', 'inaccessible'].includes(status) ||
          !Array.isArray(entries) || (status === 'inaccessible' && entries.length)) throw new Error('Invalid index log.');
      for (const row of entries) {
        if (!text(row?.reportId) || !text(row.studyId) || (row.comparisonKey !== null && !text(row.comparisonKey))) {
          throw new Error('Expected linked primary-report rows with an explicit comparison key or null.');
        }
        const prior = reports.get(row.reportId);
        if (prior && (prior.studyId !== row.studyId || prior.comparisonKey !== row.comparisonKey)) throw new Error('Conflicting duplicate report.');
        reports.set(row.reportId, row);
      }
      return { kind, index, query, datedOn, status, reportIds: entries.map(row => row.reportId) };
    });
  });
  const studies = new Map();
  for (const row of reports.values()) {
    if (!studies.has(row.studyId)) studies.set(row.studyId, new Set());
    studies.get(row.studyId).add(row.comparisonKey);
  }
  const comparableStudyIds = [...studies].filter(([, keys]) => keys.size === 1 && keys.has(targetKey)).map(([id]) => id);
  return { coverage, coverageIncomplete: coverage.some(log => log.status === 'inaccessible'),
    reportCount: reports.size, studyCount: studies.size, comparableStudyIds,
    pooling: comparableStudyIds.length < 2 ? 'unsupported' : 'requires-methods-review', evidenceAbsenceInferred: false };
}

const age = value => Number.isInteger(value) && value >= 0;
const clauseTypes = ['min-age', 'max-age', 'comparator'];

export function inspectProtocolReadiness(protocolBytes, signoff) {
  const protocol = decode(protocolBytes);
  const clauses = protocol?.eligibility;
  if (!Array.isArray(clauses) || new Set(clauses.map(c => c?.id)).size !== clauses.length ||
      clauses.some(c => !text(c?.id) || !clauseTypes.includes(c.type) ||
        !(c.type === 'comparator' ? text(c.value) : age(c.value)))) throw new Error('Invalid eligibility clauses.');
  const byType = type => clauses.filter(c => c.type === type);
  const issues = [];
  for (const type of clauseTypes) {
    const rows = byType(type);
    if (!rows.length) issues.push({ code: 'missing-clause', type });
    const byValue = new Map();
    for (const row of rows) {
      if (!byValue.has(row.value)) byValue.set(row.value, []);
      byValue.get(row.value).push(row.id);
    }
    for (const ids of byValue.values()) if (ids.length > 1) issues.push({ code: 'duplicate-clause', ids });
    if (byValue.size > 1) issues.push({ code: 'competing-clauses', ids: rows.map(c => c.id) });
  }
  for (const min of byType('min-age')) for (const max of byType('max-age')) {
    if (min.value > max.value) issues.push({ code: 'contradictory-age-bounds', ids: [min.id, max.id] });
  }
  if (!text(protocol.extraction?.id) || protocol.extraction.required !== true || !text(protocol.extraction.instruction)) {
    issues.push({ code: 'missing-required-extraction-definition' });
  }
  if (!text(protocol.bias?.id) || !text(protocol.bias.appraisalRule)) issues.push({ code: 'missing-bias-appraisal-rule' });
  const protocolSha256 = hash(protocolBytes);
  const declaredSha256 = signoff?.protocolSha256 ?? null;
  return { issues, protocolSha256, signoff: { declaredSha256, state: declaredSha256 === null ? 'missing' :
    declaredSha256 === protocolSha256 ? 'matching-declaration-only' : 'stale' }, screeningAuthorized: false };
}

export function pilotEligibility(protocolBytes, cases) {
  const inspection = inspectProtocolReadiness(protocolBytes);
  if (inspection.issues.length) throw new Error('Resolve protocol issues before the toy pilot.');
  const clauses = decode(protocolBytes).eligibility;
  if (!Array.isArray(cases) || cases.some(row => !text(row?.id)) || new Set(cases.map(row => row.id)).size !== cases.length) {
    throw new Error('Expected distinct toy case IDs.');
  }
  return cases.map(row => {
    const unknown = clauses.filter(c => c.type === 'comparator' ? !text(row.comparator) : !age(row.age));
    const failed = clauses.filter(c => !unknown.includes(c) && (c.type === 'comparator' ? row.comparator !== c.value :
      c.type === 'min-age' ? row.age < c.value : row.age > c.value));
    return { id: row.id, decision: failed.length ? 'exclude' : unknown.length ? 'unknown' : 'include',
      failedIds: failed.map(c => c.id), unknownIds: unknown.map(c => c.id) };
  });
}

// Narrow literal grammar for this exercise; unrecognized titles get no inferred fields.
export function titleScopeSketch(title) {
  if (!text(title)) throw new Error('Expected a title.');
  const groups = /^(?<intervention>[^\n]+?) for (?<condition>[^\n]+?) in (?<population>[^\n]+)$/du.exec(title)?.indices.groups;
  const fields = Object.fromEntries([...picos, 'condition'].map(key => {
    const span = groups?.[key];
    return [key, span ? { value: title.slice(...span), span } : null];
  }));
  return { status: 'title-only-draft', title, fields, screeningAuthorized: false };
}
